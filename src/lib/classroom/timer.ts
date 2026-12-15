// Sprint 18 · Mission Timer (server). Staff-only, per classroom, optimistic version check, audited.
// Independent of Bell Work: it never reads or writes bell_* tables and never changes a Bell Work deadline.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit } from '../game/engine.ts'
import { applyTimer, IDLE, viewTimer, type TimerOp, type TimerRow } from './timer-model.ts'

export async function timerReady(q: Queryable) {
  const [r] = await q.query("select to_regclass('public.mission_timers') is not null as ok")
  return Boolean(r.ok)
}
const staff = (u: SessionUser) => { if (!['teacher', 'admin'].includes(u.role)) throw new Error('Staff authorization required') }
async function row(q: Queryable, classroomId: string, lock = false): Promise<TimerRow> {
  const [r] = await q.query(`select state,duration_ms,ends_at,remaining_ms,label,sound,version from mission_timers where classroom_id=$1${lock ? ' for update' : ''}`, [classroomId])
  return (r as TimerRow | undefined) ?? IDLE
}
export async function loadTimer(q: Queryable, user: SessionUser, classroomId: string, now = new Date()) {
  staff(user); await assertClassroom(q, user, classroomId)
  return { ...viewTimer(await row(q, classroomId), now), serverNow: now.toISOString() }
}
export async function timerOp(q: Queryable, user: SessionUser, classroomId: string, op: TimerOp, version?: number, now = new Date()) {
  staff(user); await assertClassroom(q, user, classroomId)
  if (!(await timerReady(q))) throw new Error('Mission Timer needs migration 012_mission_timer.sql (pending approval).')
  const cur = await row(q, classroomId, true)
  if (typeof version === 'number' && version !== cur.version) throw new Error('The timer was changed on another screen. It has been refreshed; try again.')
  const next = applyTimer(cur, op, now)
  await q.query(`insert into mission_timers(classroom_id,state,duration_ms,ends_at,remaining_ms,label,sound,version,updated_by,updated_at)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
    on conflict(classroom_id) do update set state=excluded.state,duration_ms=excluded.duration_ms,ends_at=excluded.ends_at,remaining_ms=excluded.remaining_ms,
      label=excluded.label,sound=excluded.sound,version=excluded.version,updated_by=excluded.updated_by,updated_at=now()`,
    [classroomId, next.state, next.duration_ms, next.ends_at, next.remaining_ms, next.label, next.sound, next.version, user.id])
  await audit(q, user.id, 'timer.' + op.op, 'classroom', classroomId, { durationMs: next.duration_ms, state: next.state })
  return { ...viewTimer(next, now), serverNow: now.toISOString() }
}
