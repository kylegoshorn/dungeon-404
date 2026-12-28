'use server'
// Teacher/admin actions. Every action: (1) requires a staff session, (2) checks that each classroom,
// student, objective or event belongs to that staff member, (3) runs in one transaction, (4) writes audit.
import { createHash, randomInt } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { getDb, j, LOCKS, type Queryable, type Row } from '@/lib/db'
import { assertRole, rateLimited, demoModeEnabled, type SessionUser } from '@/lib/auth'
import {
  awardXp, undoXp, xpRevision, type XpRevision, setKeycard, awardAchievement, revokeAchievement, setObjectiveStatus, setFloorReleased, setBossDefeated,
  contributeToEvent, completeEvent, audit, announce, getConfig, activeSeasonId, GameError, contentById, correctRace, DEFAULT_OWNED,
} from '@/lib/game/engine'
import { isAvailable } from '@/lib/collections/seasonal'
import { recordCompletions } from '@/lib/collections/progress'
import { recordHelp, undoHelp, setHelpExempt, setHelpOverride } from '@/lib/game/help'
import { normalizeConfig } from '@/lib/game/config'
import { assertClassroom, assertStudents, assertGrade, assertObjective, assertEvent, SEAT_LAYOUT } from '@/lib/teacher-data'
import { wipeAll, seedAll } from '@/lib/seed'
import { prepareStudentPin, type PreparedPin } from '@/lib/security/pin-policy'
import { createStudent } from '@/lib/intake/create-student'
import { prepareStudentCode, setStudentCode } from '@/lib/security/accounts'
import { FLOORS } from '@/lib/content/world'
import { startSeason } from '@/lib/season/rollover'
import { transferStudent, setStudentActive } from '@/lib/intake/enrollment'

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function run<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>, opts: { admin?: boolean } = {}): Promise<Result<T>> {
  try {
    const user = opts.admin ? await assertRole('admin') : await assertRole('teacher', 'admin')
    if (await rateLimited(`staff-act:${user.id}`, 600, 1)) return { ok: false, error: 'Too many actions in one minute. Take a breath.' }
    const db = await getDb()
    const data = await db.tx(q => fn(q, user))
    revalidatePath('/', 'layout')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[teacher action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

const subId = (requestId: string, sid: string) => {
  const h = createHash('sha256').update(`${requestId}:${sid}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

// ------------------------------------------------------------------ XP
/** Who, when, how much and which class are always recorded; without a chosen reason the ledger says so plainly. */
const xpReason = (reason: unknown, delta: number) => (typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 200) : delta > 0 ? 'Classroom award' : 'Classroom correction')

export async function awardXpAction(input: { studentIds: string[]; delta: number; reason?: string; requestId: string }) {
  return run(async (q, user) => {
    if (!UUID.test(input.requestId)) throw new GameError('Invalid request')
    const delta = Number(input.delta)
    if (!Number.isInteger(delta) || !delta || Math.abs(delta) > 100) throw new GameError('XP must be between -100 and 100 and not zero.')
    const reason = xpReason(input.reason, delta)
    const ids = (await assertStudents(q, user, input.studentIds)).sort()
    const results: { studentId: string; xp: number; level: number; levelsGained: number; duplicate: boolean; revision:XpRevision }[] = []
    for (const sid of ids) {
      const r = await awardXp(q, { studentId: sid, delta, reason, actorId: user.id, requestId: ids.length === 1 ? input.requestId : subId(input.requestId, sid) })
      results.push({ studentId: sid, ...r,revision:await xpRevision(q,sid) })
    }
    if (ids.length > 1) await audit(q, user.id, 'xp.bulk', 'students', String(ids.length), { delta, reason })
    return results
  })
}

/** Teach Live awards keep the classroom limit. A reason is optional; the ledger always records one (xpReason). */
export async function awardLiveXpAction(input: { studentIds: string[]; delta: number; reason?: string; requestId: string }) {
  if (!Number.isInteger(input.delta) || !input.delta || Math.abs(input.delta)>100) return {ok:false as const,error:'XP must be between -100 and 100 and not zero.'}
  return awardXpAction(input)
}

export async function undoXpAction(eventId: string, expected:XpRevision) {
  return run(async (q, user) => {
    if (!/^\d{1,18}$/.test(eventId)) throw new GameError('Invalid entry')
    const [ev] = await q.query<{ student_id: string }>('select student_id from xp_events where id = $1::bigint', [eventId])
    if (!ev) throw new GameError('Entry not found', 404)
    await assertStudents(q, user, [ev.student_id])
    if(!expected)throw new GameError('Refresh before correcting XP.')
    return undoXp(q, eventId, user.id,expected)
  })
}

/** Undo every non-undone award created by one bulk/quick request (by its request id). */
export async function undoRequestAction(requestId: string, studentIds: string[], expected:Record<string,XpRevision>) {
  return run(async (q, user) => {
    if (!UUID.test(requestId)) throw new GameError('Invalid request')
    const ids = await assertStudents(q, user, studentIds)
    const reqs = ids.length === 1 ? [requestId] : ids.map(sid => subId(requestId, sid))
    const rows = await q.query<{ id: string;student_id:string }>(`select id::text,student_id from xp_events where request_id = any(array(select jsonb_array_elements_text($1::jsonb))::uuid[]) and undone_at is null order by student_id`, [j(reqs)])
    if(!expected||rows.length!==ids.length||rows.some(r=>!expected[r.student_id]))throw new GameError('XP changed in another tab. Refresh before correcting it.')
    for (const r of rows) await undoXp(q, r.id, user.id,expected[r.student_id])
    const revisions: Record<string, XpRevision> = {}
    for (const r of rows) revisions[r.student_id] = await xpRevision(q, r.student_id)
    return { undone: rows.length, revisions }
  })
}

export async function keycardAction(studentId: string, key: 'copper' | 'jade' | 'crystal', value: boolean) {
  return run(async (q, user) => { await assertStudents(q, user, [studentId]); return setKeycard(q, studentId, key, value, user.id) })
}

// ------------------------------------------------------------------ achievements & identity
export async function achievementAction(studentIds: string[], achievementId: string, award: boolean, note = '') {
  return run(async (q, user) => {
    const ids = await assertStudents(q, user, studentIds)
    const a = await contentById(q, achievementId)
    if (!a || a.kind !== 'achievement') throw new GameError('Unknown achievement')
    let changed = 0
    for (const sid of ids) {
      if (award) { if ((await awardAchievement(q, sid, achievementId, user.id, note.slice(0, 200))).awarded) changed++ }
      else { await revokeAchievement(q, sid, achievementId, user.id); changed++ }
    }
    return { changed }
  })
}

/** Class only. A race is corrected with correctRaceAction, which records who changed it and why. */
export async function resetIdentityAction(studentId: string, which: 'class' | 'cooldown') {
  return run(async (q, user) => {
    if (which !== 'class' && which !== 'cooldown') throw new GameError('Unknown change')
    await assertStudents(q, user, [studentId])
    await q.query(`update students set class_id = case when $2 = 'class' then null else class_id end, identity_changed_at = null, updated_at = now() where user_id = $1`, [studentId, which])
    await audit(q, user.id, 'identity.reset', 'student', studentId, { which })
  })
}

/** Accidental race choice: set the right race (and lock it), or with raceId null let the student choose once more. */
export async function correctRaceAction(studentId: string, raceId: string | null, reason: string) {
  return run(async (q, user) => {
    await assertStudents(q, user, [studentId])
    return correctRace(q, user.id, studentId, { raceId, reason: String(reason ?? '') })
  })
}

export async function grantItemAction(studentId: string, contentId: string) {
  return run(async (q, user) => {
    await assertStudents(q, user, [studentId])
    const c = await contentById(q, contentId)
    if (!c || c.status !== 'published' || !['item', 'companion', 'title', 'frame', 'background'].includes(c.kind)) throw new GameError('That cannot be granted')
    const cfg = await getConfig(q)
    if (!isAvailable(c, cfg)) throw new GameError('That item belongs to a collection that is not released yet')
    await q.query(`insert into inventory(student_id, content_id, source) values ($1,$2,'teacher') on conflict (student_id, content_id) do nothing`, [studentId, contentId])
    await recordCompletions(q, studentId, contentId, cfg, DEFAULT_OWNED)
    await announce(q, 'loot', { studentId, vars: { name: c.name, rarity: String(c.rarity ?? '').toUpperCase() } })
    await audit(q, user.id, 'inventory.grant', 'student', studentId, { contentId })
  })
}

export async function grantBoxAction(studentIds: string[], boxId: string, reason: string) {
  return run(async (q, user) => {
    const ids = await assertStudents(q, user, studentIds)
    const b = await contentById(q, boxId)
    if (!b || b.kind !== 'box') throw new GameError('Unknown box')
    const ref = `teacher:${Date.now()}:${randomInt(1e9)}`
    for (const sid of ids) {
      await q.query('insert into loot_boxes(student_id, box_id, source, source_ref) values ($1,$2,$3,$4)', [sid, boxId, (reason || 'Teacher reward').slice(0, 80), ref])
      await q.query(`insert into announcements(student_id, kind, headline, body, expression) values ($1,'box',$2,$3,'excited')`, [sid, `COMPENSATION RECEIVED: ${b.name}`.slice(0, 140), `Reason on file: ${(reason || 'Teacher reward').slice(0, 80)}. Visit Loot Distribution to open it.`])
    }
    await audit(q, user.id, 'box.grant', 'students', String(ids.length), { boxId, reason })
    return { granted: ids.length }
  })
}

// ------------------------------------------------------------------ roster management (fictional students only)
export async function createStudentAction(input: { classroomId: string; realName: string; crawlerName: string; code: string }) {
  // P2-H: the six-digit rule is enforced here on the server and the PIN is hashed BEFORE the transaction opens
  // (bounded by the shared hashing admission); createStudent re-checks authorization and uniqueness inside it.
  if (!(await assertRole('teacher', 'admin').catch(() => null))) return { ok: false as const, error: 'Your session expired. Please sign in again.' }
  let pin: PreparedPin
  try { pin = await prepareStudentPin(input.code) } catch (e) { return { ok: false as const, error: e instanceof GameError ? e.message : 'Invalid PIN' } }
  return run((q, user) => createStudent(q, user, input, pin, { isDemo: demoModeEnabled() }))
}

export async function resetCodeAction(studentId: string, code: string) {
  // P2-F: validated and hashed before the transaction opens; the change itself locks the account (see setStudentCode).
  if (!(await assertRole('teacher', 'admin').catch(() => null))) return { ok: false as const, error: 'Your session expired. Please sign in again.' }
  let prepared: { hash: string }
  try { prepared = await prepareStudentCode(code) } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : 'Invalid code' } }
  return run(async (q, user) => {
    await assertStudents(q, user, [studentId])
    await setStudentCode(q, studentId, prepared)
    await audit(q, user.id, 'student.reset_code', 'student', studentId)
  })
}

export async function setStudentActiveAction(studentId: string, active: boolean) {
  return run(async (q, user) => {
    await assertStudents(q, user, [studentId])
    // Deactivation keeps every record; enrollment history notes when the account was turned off or restored.
    await setStudentActive(q, user.id, studentId, active)
  })
}

export async function moveStudentAction(studentId: string, classroomId: string) {
  return run(async (q, user) => {
    await assertStudents(q, user, [studentId]); await assertClassroom(q, user, classroomId)
    await transferStudent(q, user.id, studentId, classroomId)
  })
}

// ------------------------------------------------------------------ objectives, floors, bosses
export async function objectiveStatusAction(objectiveId: string, studentIds: string[], status: 'complete' | 'excused' | 'clear') {
  return run(async (q, user) => {
    if (!['complete', 'excused', 'clear'].includes(status)) throw new GameError('Invalid status')
    await assertObjective(q, user, objectiveId)
    const ids = await assertStudents(q, user, studentIds)
    return setObjectiveStatus(q, objectiveId, ids, status, user.id)
  })
}

const CATEGORIES = ['Project', 'Mini-challenge', 'Quiz', 'Bell work', 'Typing practice', 'Participation', 'Other']
export async function saveObjectiveAction(input: { id?: string; grade: string; floor: number; title: string; category: string; gameLabel: string; description: string; dueOn: string | null; optional: boolean }) {
  return run(async (q, user) => {
    await assertGrade(q, user, input.grade)
    const season = await activeSeasonId(q)
    if (!season) throw new GameError('No active season')
    const title = input.title.trim()
    if (title.length < 2 || title.length > 120) throw new GameError('Title must be 2–120 characters')
    if (!CATEGORIES.includes(input.category)) throw new GameError('Invalid category')
    if (!Number.isInteger(input.floor) || input.floor < 1 || input.floor > 9) throw new GameError('Floor must be 1–9')
    if (input.dueOn && !/^\d{4}-\d{2}-\d{2}$/.test(input.dueOn)) throw new GameError('Invalid date')
    const [fs] = await q.query<{ boss_id: string | null }>('select boss_id from floor_states where season_id = $1 and grade = $2 and floor_number = $3', [season, input.grade, input.floor])
    const boss = input.category === 'Project' ? fs?.boss_id ?? null : null
    if (input.id) {
      await assertObjective(q, user, input.id)
      await q.query('update objectives set floor_number=$2, title=$3, category=$4, game_label=$5, description=$6, due_on=$7, optional=$8, boss_id=$9 where id=$1',
        [input.id, input.floor, title, input.category, input.gameLabel.slice(0, 80), input.description.slice(0, 600), input.dueOn || null, input.optional, boss])
      await audit(q, user.id, 'objective.update', 'objective', input.id)
      return { id: input.id }
    }
    const [o] = await q.query<{ id: string }>('insert into objectives(season_id, grade, floor_number, title, category, game_label, description, due_on, optional, boss_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id',
      [season, input.grade, input.floor, title, input.category, input.gameLabel.slice(0, 80), input.description.slice(0, 600), input.dueOn || null, input.optional, boss])
    await audit(q, user.id, 'objective.create', 'objective', o.id)
    return { id: o.id }
  })
}

export async function deleteObjectiveAction(objectiveId: string) {
  return run(async (q, user) => {
    await assertObjective(q, user, objectiveId)
    await q.query('delete from objectives where id = $1', [objectiveId])
    await audit(q, user.id, 'objective.delete', 'objective', objectiveId)
  })
}

export async function floorAction(grade: string, floor: number, kind: 'release' | 'lock' | 'defeat' | 'undefeat') {
  return run(async (q, user) => {
    await assertGrade(q, user, grade)
    const season = await activeSeasonId(q)
    if (!season) throw new GameError('No active season')
    const {calendarReady}=await import('@/lib/season/server')
    if(await calendarReady(q)){
      await q.query("select pg_advisory_xact_lock(hashtextextended('calendar:'||$1||':'||$2,0))",[season,grade])
      const [calendar]=await q.query('select config from season_calendars where season_id=$1 and grade=$2',[season,grade])
      if(calendar){
        if((kind==='defeat'||kind==='undefeat')&&![3,6,9].includes(floor))throw new GameError('Scheduled campaigns have major encounters in Weeks 3, 6 and 9.')
        const config=calendar.config
        if(kind==='release'||kind==='lock')config.floorOverrides[String(floor)]=kind==='release'
        else config.bossOverrides[String(floor)]=kind==='defeat'
        await q.query('update season_calendars set config=$3::jsonb where season_id=$1 and grade=$2',[season,grade,JSON.stringify(config)])
      }
    }
    if (kind === 'release' || kind === 'lock') await setFloorReleased(q, season, grade, floor, kind === 'release', user.id)
    else await setBossDefeated(q, season, grade, floor, kind === 'defeat', user.id)
  })
}

export async function setFloorBossAction(grade: string, floor: number, bossId: string) {
  return run(async (q, user) => {
    await assertGrade(q, user, grade)
    const season = await activeSeasonId(q)
    const b = await contentById(q, bossId)
    if (!season || !b || b.kind !== 'boss' || b.status !== 'published') throw new GameError('Unknown boss')
    await q.query('update floor_states set boss_id = $4 where season_id = $1 and grade = $2 and floor_number = $3', [season, grade, floor, bossId])
    await q.query(`update objectives set boss_id = $4 where season_id = $1 and grade = $2 and floor_number = $3 and category = 'Project'`, [season, grade, floor, bossId])
    await audit(q, user.id, 'floor.boss', 'floor', `${grade}:${floor}`, { bossId })
  })
}

// ------------------------------------------------------------------ seasons (admin)
export async function createSeasonAction(input: { name: string; theme: string; startsOn: string; endsOn: string; copyObjectives: boolean; carryXp: boolean }) {
  // Shared with the Quarterly Setup Wizard; the rules live in src/lib/season/rollover.ts (unchanged).
  // Administrator, or the only teacher with active classes (enforced in startSeason: src/lib/season/authority.ts).
  return run(async (q, user) => ({ id: (await startSeason(q, user, input)).id }))
}

// ------------------------------------------------------------------ events
export async function createEventAction(input: { templateId: string; classroomIds: string[]; name?: string; goal?: number; mode?: 'individual' | 'collective'; rewardId?: string | null; endsAt?: string | null }) {
  return run(async (q, user) => {
    const t = await contentById(q, input.templateId)
    if (!t || t.kind !== 'event' || t.status !== 'published') throw new GameError('Unknown event template')
    if (!input.classroomIds.length) throw new GameError('Choose at least one class')
    for (const id of input.classroomIds) await assertClassroom(q, user, id)
    const goal = Math.trunc(Number(input.goal ?? t.data.goal ?? 10))
    if (!(goal >= 1 && goal <= 10000)) throw new GameError('Goal must be 1–10000')
    let reward: string | null = input.rewardId ?? t.data.reward ?? null
    if (reward) { const r = await contentById(q, reward); if (!r || r.status !== 'published' || !['item', 'companion', 'title', 'frame', 'background'].includes(r.kind) || !isAvailable(r, await getConfig(q))) reward = null }
    const name = (input.name?.trim() || t.name).slice(0, 90)
    const [ev] = await q.query<{ id: string }>(`insert into classroom_events(template_id, name, announcement, art, classroom_ids, objective, mode, goal, reward_content_id, created_by, ends_at)
      values ($1,$2,$3,$4, array(select jsonb_array_elements_text($5::jsonb))::uuid[], $6,$7,$8,$9,$10,$11) returning id`,
      [t.id, name, t.description, String(t.data.glyph ?? 'event-generic').slice(0, 60), j(input.classroomIds), String(t.data.objective ?? ''), input.mode ?? t.data.mode ?? 'collective', goal, reward, user.id, input.endsAt || null])
    for (const cid of input.classroomIds) {
      await q.query(`insert into announcements(classroom_id, kind, headline, body, expression, is_public) values ($1,'event',$2,$3,'alarmed',true)`, [cid, `CLASSROOM EVENT: ${name}`.slice(0, 140), t.description])
      const studs = await q.query<{ user_id: string }>('select user_id from students where classroom_id = $1', [cid])
      for (const s of studs) await announce(q, 'event', { studentId: s.user_id, vars: { name }, payload: { eventId: ev.id } })
    }
    await audit(q, user.id, 'event.create', 'event', ev.id, { template: t.id, classes: input.classroomIds.length })
    return { id: ev.id }
  })
}

export async function contributeEventAction(eventId: string, studentIds: string[], amount: number) {
  return run(async (q, user) => { await assertEvent(q, user, eventId); const ids = await assertStudents(q, user, studentIds); return contributeToEvent(q, eventId, ids, Math.trunc(amount), user.id) })
}
export async function completeEventAction(eventId: string) {
  return run(async (q, user) => { await assertEvent(q, user, eventId); return completeEvent(q, eventId, user.id) })
}
export async function cancelEventAction(eventId: string) {
  return run(async (q, user) => {
    await assertEvent(q, user, eventId)
    await q.query(`update classroom_events set status = 'cancelled' where id = $1 and status <> 'completed'`, [eventId])
    await audit(q, user.id, 'event.cancel', 'event', eventId)
  })
}

// ------------------------------------------------------------------ project assistance (private)
export async function helpRecordAction(studentId: string, objectiveId: string, requestId: string, exempt = false, note = '') {
  return run(async (q, user) => {
    if (!UUID.test(requestId)) throw new GameError('Invalid request')
    await assertStudents(q, user, [studentId]); await assertObjective(q, user, objectiveId)
    return recordHelp(q, studentId, objectiveId, user.id, requestId, exempt, note)
  })
}
async function helpOwner(q: Queryable, user: SessionUser, helpId: string) {
  if (!UUID.test(helpId)) throw new GameError('Invalid entry')
  const [h] = await q.query<{ student_id: string }>('select student_id from project_help where id = $1', [helpId])
  if (!h) throw new GameError('Entry not found', 404)
  await assertStudents(q, user, [h.student_id])
}
export async function helpUndoAction(helpId: string) {
  return run(async (q, user) => { await helpOwner(q, user, helpId); return undoHelp(q, helpId, user.id) })
}
export async function helpExemptAction(helpId: string, exempt: boolean) {
  return run(async (q, user) => { await helpOwner(q, user, helpId); return setHelpExempt(q, helpId, exempt, user.id) })
}
export async function helpOverrideAction(studentId: string, objectiveId: string, deduction: number | null, exemptAll: boolean, note: string) {
  return run(async (q, user) => {
    await assertStudents(q, user, [studentId]); await assertObjective(q, user, objectiveId)
    return setHelpOverride(q, studentId, objectiveId, deduction, exemptAll, note, user.id)
  })
}

// ------------------------------------------------------------------ seating
export async function saveSeatingAction(classroomId: string, cells: (string | null)[], version: number) {
  return run(async (q, user) => {
    await assertClassroom(q, user, classroomId)
    const size = SEAT_LAYOUT.rows * SEAT_LAYOUT.cols
    if (!Array.isArray(cells) || cells.length !== size) throw new GameError('Invalid seating chart')
    const placed = cells.filter((c): c is string => !!c)
    if (cells.some((c, i) => c && !SEAT_LAYOUT.seats.includes(i))) throw new GameError('Students can only sit in seats')
    if (new Set(placed).size !== placed.length) throw new GameError('A student can only have one seat')
    if (placed.length) {
      const rows = await q.query<{ user_id: string }>('select user_id from students where classroom_id = $1 and user_id = any(array(select jsonb_array_elements_text($2::jsonb))::uuid[])', [classroomId, j(placed)])
      if (rows.length !== placed.length) throw new GameError('Only students in this class can be seated')
    }
    const updated = await q.query<{ version: number }>(`insert into seating_charts(classroom_id, row_count, col_count, cells) values ($1,$2,$3,$4::jsonb)
      on conflict (classroom_id) do update set cells = excluded.cells, version = seating_charts.version + 1, updated_at = now() where seating_charts.version = $5 returning version`,
    [classroomId, SEAT_LAYOUT.rows, SEAT_LAYOUT.cols, j(cells), version])
    if (!updated.length) throw new GameError('The seating chart was changed somewhere else. Reload and try again.')
    await audit(q, user.id, 'seating.save', 'classroom', classroomId)
    return { version: updated[0].version }
  })
}

// ------------------------------------------------------------------ settings
export async function classroomSettingAction(classroomId: string, field: 'rankings_enabled' | 'celebrations_enabled', value: boolean) {
  return run(async (q, user) => {
    if (!['rankings_enabled', 'celebrations_enabled'].includes(field)) throw new GameError('Invalid setting')
    await assertClassroom(q, user, classroomId)
    await q.query(`update classrooms set ${field} = $2 where id = $1`, [classroomId, !!value])
    await audit(q, user.id, 'classroom.setting', 'classroom', classroomId, { field, value })
  })
}

export async function saveConfigAction(patch: Record<string, unknown>) {
  return run(async (q, user) => {
    await q.query('select 1 from settings where id = 1 for update')
    const current = await getConfig(q)
    // The automatic achievements have their own page, checks and history (lib/achievements/control.ts). Nothing here changes them.
    const merged = normalizeConfig({ ...current, ...patch, achievements: current.achievements, ai: { ...current.ai, ...((patch.ai as object) ?? {}) }, premium: { ...current.premium, ...((patch.premium as object) ?? {}) }, collections: { ...current.collections, ...((patch.collections as object) ?? {}) } })
    const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from content where kind = 'box' and id = any(array(select jsonb_array_elements_text($1::jsonb)))`, [j([merged.levelBox, ...Object.values(merged.milestoneBoxes), ...Object.values(merged.keycards).map(k => k.box)])])
    if (n < new Set([merged.levelBox, ...Object.values(merged.milestoneBoxes), ...Object.values(merged.keycards).map(k => k.box)]).size) throw new GameError('Unknown box in settings')
    // A collection opens only when it has finished, published items; an empty release would be a broken page for students.
    for (const [key, s] of Object.entries(merged.collections)) if (s.status === 'released' && current.collections[key]?.status !== 'released') {
      const [{ n: ready }] = await q.query<{ n: number }>(`select count(*)::int as n from content where status = 'published' and data->>'collection' = $1`, [key])
      if (!ready) throw new GameError('That collection has no published items yet, so it cannot be released.')
    }
    await q.query('update settings set config = $1::jsonb, updated_at = now() where id = 1', [j(merged)])
    await audit(q, user.id, 'settings.update', 'settings', '1', { keys: Object.keys(patch) })
    return merged
  }, { admin: true })
}

// ------------------------------------------------------------------ demo controls (admin)
export async function resetDemoAction(confirm: string) {
  return run(async (q, user) => {
    if (!demoModeEnabled()) throw new GameError('Demo reset is disabled on this deployment')
    if (confirm !== 'RESET DEMO') throw new GameError('Type RESET DEMO to confirm')
    const [real] = await q.query<{ n: number }>('select count(*)::int as n from app_users where not is_demo')
    if (real.n > 0) throw new GameError('Reset refused: this database contains non-demo accounts.')
    void user
    await q.query('select pg_advisory_xact_lock($1)', [LOCKS.seed])
    await wipeAll(q)
    await seedAll(q)
    return { ok: true }
  }, { admin: true })
}


export async function createClassroomAction(input: { name: string; grade: string; period: string; teacherId: string }) {
  return run(async (q, user) => {
    const name = input.name.trim()
    if (name.length < 2 || name.length > 60) throw new GameError('Class name must be 2–60 characters')
    if (!['6th', '7th', '8th'].includes(input.grade)) throw new GameError('Invalid grade')
    if (!/^[0-9A-Za-z]{1,4}$/.test(input.period)) throw new GameError('Period must be 1–4 letters or numbers')
    const [t] = await q.query('select 1 from app_users where id = $1 and role in (\'teacher\',\'admin\') and active', [input.teacherId])
    if (!t) throw new GameError('Unknown teacher')
    const [c] = await q.query<{ id: string }>('insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ($1,$2,$3,$2,$4) returning id', [name, input.grade, input.period, input.teacherId])
    await audit(q, user.id, 'classroom.create', 'classroom', c.id)
    return { id: c.id }
  }, { admin: true })
}
