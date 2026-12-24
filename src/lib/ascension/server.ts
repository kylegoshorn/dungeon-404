import type { Queryable } from '../db.ts'
import { j } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertStudents } from '../access.ts'
import { allocateAttributes, emptyAllocation, reconcileAttributeLevel, unspentPoints, type Attributes } from './attributes.ts'
import { EVOLUTION_STAGES, type EvolutionStage } from './evolution.ts'
import { canonical } from './request-keys.ts'

type Progress = { student_id: string; highest_level: number; allocated: Attributes; version: number; selected_stage: EvolutionStage | null }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Rollout safety: the XP engine and season rollover call into Ascension, so the code can be deployed before
 * migrations 080/081 (ascension tables). Until both tables exist the hooks below are no-ops and XP behaves
 * exactly as before; the migration's backfill then records each student's current level. Uncached on purpose
 * (same convention as bellReady/timer readiness): a migration applied later takes effect without a restart.
 */
export async function ascensionReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>("select to_regclass('public.ascension_progress') is not null and to_regclass('public.ascension_events') is not null as ok")
  return !!r?.ok
}
export const NOT_READY = 'Ascension is not available yet. Your teacher has not enabled it.'
async function requireReady(q: Queryable) { if (!(await ascensionReady(q))) throw new Error(NOT_READY) }

/** Always call inside the caller's transaction; student row lock is the global lock order. */
async function lockProgress(q: Queryable, studentId: string): Promise<Progress> {
  const [student] = await q.query<{ level: number }>('select level from students where user_id=$1 for update', [studentId])
  if (!student) throw new Error('Student not found')
  await q.query('insert into ascension_progress(student_id,highest_level) values($1,$2) on conflict(student_id) do nothing', [studentId, Math.max(1, student.level)])
  const [progress] = await q.query<Progress>('select * from ascension_progress where student_id=$1 for update', [studentId])
  return progress
}

/** Internal XP hook. The level is calculated by the existing engine, never accepted from a browser. */
export async function syncLifetimeLevel(q: Queryable, studentId: string, observedLevel: number) {
  if (!(await ascensionReady(q))) return
  const p = await lockProgress(q, studentId)
  const next = reconcileAttributeLevel({ highestLevel: p.highest_level, allocated: p.allocated }, observedLevel)
  if (next.highestLevel > p.highest_level) {
    await q.query('update ascension_progress set highest_level=$2,version=version+1,updated_at=now() where student_id=$1', [studentId, next.highestLevel])
    await q.query("insert into ascension_events(student_id,kind,payload) values($1,'level',$2::jsonb)", [studentId, j({from:p.highest_level,to:next.highestLevel})])
  }
}

/** Before a bulk season reset, capture current levels even for students without a progress row. */
export async function preserveLevelsBeforeReset(q: Queryable) {
  if (!(await ascensionReady(q))) return
  await q.query('select user_id from students order by user_id for update')
  await q.query(`insert into ascension_progress(student_id,highest_level) select user_id,greatest(1,level) from students
    on conflict(student_id) do update set highest_level=greatest(ascension_progress.highest_level,excluded.highest_level),
      version=ascension_progress.version + case when excluded.highest_level>ascension_progress.highest_level then 1 else 0 end,
      updated_at=case when excluded.highest_level>ascension_progress.highest_level then now() else ascension_progress.updated_at end`)
}

/** Read-only view for navigation badges, the dashboard and the teacher's student page: no row lock, no insert. */
export async function peekProgress(q: Queryable, studentId: string, level: number) {
  if (!(await ascensionReady(q))) return null
  const [p] = await q.query<Progress>('select highest_level, allocated from ascension_progress where student_id=$1', [studentId])
  const state = reconcileAttributeLevel({ highestLevel: p?.highest_level ?? 1, allocated: p?.allocated ?? emptyAllocation() }, Math.max(1, level))
  return { highestLevel: state.highestLevel, allocated: state.allocated, unspent: unspentPoints(state) }
}

export async function ownProgress(q: Queryable, user: SessionUser) {
  if (user.role !== 'student') throw new Error('Student authorization required')
  await requireReady(q)
  const p = await lockProgress(q, user.id)
  return { highestLevel:p.highest_level, allocated:p.allocated, unspent:unspentPoints({highestLevel:p.highest_level,allocated:p.allocated}), version:p.version, selectedStage:p.selected_stage }
}

function keyCheck(requestId: string) { if (!UUID.test(requestId)) throw new Error('Invalid request ID') }
async function replay(q: Queryable, requestId: string, studentId: string, kind: string, input: unknown) {
  const [prior] = await q.query<{ student_id:string; kind:string; payload:{ input:unknown } }>('select student_id,kind,payload from ascension_events where request_id=$1', [requestId])
  if (!prior) return false
  if (prior.student_id !== studentId || prior.kind !== kind || canonical(prior.payload.input) !== canonical(input)) throw new Error('Request ID already used for a different action')
  return true
}

export async function allocateOwn(q: Queryable, user: SessionUser, additions: Attributes, expectedVersion: number, requestId: string) {
  if (user.role !== 'student') throw new Error('Student authorization required')
  keyCheck(requestId)
  await requireReady(q)
  const p = await lockProgress(q, user.id)
  // Reconstruct in canonical order, and validate even when replaying.
  const input = { str:additions?.str, dex:additions?.dex, con:additions?.con, int:additions?.int, wis:additions?.wis, cha:additions?.cha }
  if (!additions || Object.keys(additions).length !== 6) throw new Error('Invalid attributes')
  const prior = await replay(q, requestId, user.id, 'allocate', input)
  if (prior) return ownProgress(q, user)
  if (!Number.isSafeInteger(expectedVersion) || p.version !== expectedVersion) throw new Error('Progress changed. Reload before allocating.')
  const next = allocateAttributes({highestLevel:p.highest_level,allocated:p.allocated}, input)
  await q.query('update ascension_progress set allocated=$2::jsonb,version=version+1,updated_at=now() where student_id=$1', [user.id,j(next.allocated)])
  await q.query("insert into ascension_events(student_id,actor_id,kind,request_id,payload) values($1,$1,'allocate',$2,$3::jsonb)", [user.id,requestId,j({input,before:p.allocated,after:next.allocated})])
  return ownProgress(q, user)
}

export async function resetForStudent(q: Queryable, user: SessionUser, studentId: string, reason: string, requestId: string) {
  if (user.role !== 'teacher' && user.role !== 'admin') throw new Error('Teacher authorization required')
  await assertStudents(q,user,[studentId])
  if (typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 300) throw new Error('Provide a correction reason')
  keyCheck(requestId)
  await requireReady(q)
  const p = await lockProgress(q, studentId)
  const input = { reason:reason.trim() }
  if (await replay(q,requestId,studentId,'reset',input)) return { duplicate:true }
  await q.query('update ascension_progress set allocated=$2::jsonb,version=version+1,updated_at=now() where student_id=$1', [studentId,j(emptyAllocation())])
  await q.query("insert into ascension_events(student_id,actor_id,kind,request_id,payload) values($1,$2,'reset',$3,$4::jsonb)", [studentId,user.id,requestId,j({input,before:p.allocated,after:emptyAllocation()})])
  return { duplicate:false }
}

export async function selectOwnStage(q: Queryable, user: SessionUser, stage: EvolutionStage, expectedVersion: number, requestId: string) {
  if (user.role !== 'student') throw new Error('Student authorization required')
  keyCheck(requestId)
  await requireReady(q)
  const p = await lockProgress(q,user.id)
  const found = EVOLUTION_STAGES.find(s => s.id === stage)
  if (!found || found.minLevel > p.highest_level) throw new Error('That evolution is not unlocked')
  const input = { stage }
  if (await replay(q,requestId,user.id,'appearance',input)) return ownProgress(q,user)
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion !== p.version) throw new Error('Progress changed. Reload before choosing an appearance.')
  await q.query('update ascension_progress set selected_stage=$2,version=version+1,updated_at=now() where student_id=$1',[user.id,stage])
  await q.query("insert into ascension_events(student_id,actor_id,kind,request_id,payload) values($1,$1,'appearance',$2,$3::jsonb)",[user.id,requestId,j({input,previous:p.selected_stage})])
  return ownProgress(q,user)
}
