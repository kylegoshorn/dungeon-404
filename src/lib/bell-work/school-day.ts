// School-day controls (one date, every authorized class at once): Automatic · Normal · Wednesday late start ·
// Two-hour delay · No school. Stored as the existing per-class schedule override for that date
// (classroom_schedules.config.overrides), so no migration and no new table. Automatic removes the override:
// Wednesdays then use the late-start bell and other weekdays the standard bell, with no manual step.
// Bell Work that was prepared but has not opened yet moves to the new bell times (a delay is often announced after the
// day was confirmed). Once it has opened, or anyone has answered, it keeps the times it was opened with. When the day becomes
// "No school", unopened Bell Work is taken back and kept (day-closure.ts); it returns if the day opens again.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit, GameError } from '../game/engine.ts'
import { defaultSchedule, sameSchedule, SCHEDULE_CONFLICT, sessionWindow, type Schedule } from './schedule.ts'
import { lockClassRoster, lockClassRosters } from './roster.ts'
import { approvedTimes, closePreparedDays, reopenPreparedDays, type DayWork, type Reopened } from './day-closure.ts'
import { validDate } from '../season/calendar.ts'
import { DAY_KINDS, withDayKind, type DayKind } from './school-day-model.ts'
export * from './school-day-model.ts'
export { approvedTimes } from './day-closure.ts'

type Cls = { id: string; name: string; campaign_grade: string; period: string | number | null }
export async function classSchedule(q: Queryable, cls: Cls) {
  const [saved] = await q.query('select config from classroom_schedules where classroom_id=$1', [cls.id])
  return (saved?.config ?? defaultSchedule(cls.campaign_grade, cls.period ?? '')) as Schedule | null
}

/** Every lock a schedule change needs, taken before anything is decided and in one fixed order: classes, their
 *  displays and rosters, then their prepared sessions, then the student rows. Otherwise a class already moved would stay locked, past its own opening,
 *  while the change waits for another class. Returns each session's times as they were. */
export async function holdPreparedDays(q: Queryable, classroomIds: string[], days: string[]) {
  const ids = [...new Set(classroomIds)].sort()
  for (const id of ids) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [id])
  for (const id of ids) await q.query("select pg_advisory_xact_lock(hashtextextended('lesson-display:'||$1,0))", [id])
  await lockClassRosters(q, ids)
  const held = await q.query<{ id: string; opens: string; times: string }>('select id, opens_at::text as opens, (opens_at, deadline, closes_at)::text as times from bell_sessions where classroom_id=any($1::uuid[]) and instructional_date=any($2::date[]) order by classroom_id, instructional_date for update', [ids, days])
  if (held.length) await q.query('select 1 from bell_roster where session_id=any($1::uuid[]) order by session_id, student_id for update', [held.map(s => s.id)])
  return held
}

/** Last step before saving. Work on many classes takes a moment; if a session with any changed time (opening,
 *  deadline or closing), or one that was taken back from a day that is Off now, reached its old opening meanwhile, nothing is saved. */
export async function confirmUnopened(q: Queryable, held: { id: string; opens: string; times: string }[]) {
  const late = await q.query('select 1 from unnest($1::uuid[], $2::text[], $3::text[]) h(id, opens, times) left join bell_sessions s on s.id=h.id where (s.id is null or (s.opens_at, s.deadline, s.closes_at)::text <> h.times) and h.opens::timestamptz <= clock_timestamp()', [held.map(s => s.id), held.map(s => s.opens), held.map(s => s.times)])
  if (late.length) throw new GameError('Bell Work opened while saving. Nothing changed. Save the schedule again; Bell Work that is open keeps its times.')
}

/** Same condition as correcting a question: not opened, nothing submitted. A student with their own approved times keeps them. */
export async function moveUnopenedSession(q: Queryable, user: SessionUser, classroomId: string, config: unknown, day: string) {
  let w; try { w = sessionWindow(config, day) } catch { return false } // no school that day: unopened work was taken back before; opened work keeps its times
  await lockClassRoster(q, classroomId)
  const [s] = await q.query(`select id, opens_at, deadline, closes_at from bell_sessions where classroom_id=$1 and instructional_date=$2 for update`, [classroomId, day])
  if (!s || new Date(s.opens_at).getTime() === w.opensAt.getTime() && new Date(s.deadline).getTime() === w.deadline.getTime() && new Date(s.closes_at).getTime() === w.closesAt.getTime()) return false
  // Hold the rows first (same order as attendanceAction), then decide in new statements: whatever was being saved at this moment is seen.
  await q.query('select 1 from bell_roster where session_id=$1 order by student_id for update', [s.id])
  // Either lock may have been waited for, so the clock and the answers are read only now that both are held.
  const [unopened] = await q.query('select 1 from bell_sessions s where s.id=$1 and s.opens_at > clock_timestamp() and not exists(select 1 from bell_responses r where r.session_id=s.id)', [s.id])
  if (!unopened) return false
  const own = await approvedTimes(q, s.id)
  // Comparing times only ever holds a row back: one that differs without a recorded approval is of unknown origin and is left alone.
  await q.query('update bell_roster r set deadline=$2, closes_at=$3 from bell_sessions s where s.id=$1 and r.session_id=s.id and r.student_id <> all($4::uuid[]) and r.deadline=s.deadline and r.closes_at=s.closes_at', [s.id, w.deadline, w.closesAt, own])
  await q.query('update bell_sessions set opens_at=$2, deadline=$3, closes_at=$4 where id=$1', [s.id, w.opensAt, w.deadline, w.closesAt])
  await audit(q, user.id, 'bell.reschedule', 'bell-session', s.id, { day, from: s.deadline, to: w.deadline, ownTimesKept: own.length })
  return true
}

/** Approved times whose on-time deadline passes before Bell Work now opens, so the teacher can set a new one. `closed` counts those whose
 *  submission window is over as well; the others can still submit. A schedule change never alters an approval itself. */
export async function approvedTooEarly(q: Queryable, sessionId: string): Promise<{ tooEarly: number; closed: number }> {
  const own = await approvedTimes(q, sessionId); if (!own.length) return { tooEarly: 0, closed: 0 }
  const [r] = await q.query<{ tooEarly: number; closed: number }>(`select count(*)::int as "tooEarly", (count(*) filter (where r.closes_at <= s.opens_at))::int as closed from bell_roster r join bell_sessions s on s.id=r.session_id where s.id=$1 and r.student_id = any($2::uuid[]) and r.disposition='required' and r.deadline <= s.opens_at`, [sessionId, own])
  return r
}

/** One date, many classes, one transaction. Classes without bell times (6th grade) are reported, never invented. */
export async function setSchoolDay(q: Queryable, user: SessionUser, classroomIds: string[], day: string, kind: DayKind, expected?: {id:string;config:unknown}[]) {
  if (!['teacher', 'admin'].includes(user.role)) throw Error('Staff authorization required')
  if (!(DAY_KINDS as readonly string[]).includes(kind)) throw Error('Choose a school-day type')
  if (!validDate(day)) throw Error('Invalid date')
  if (!Array.isArray(classroomIds) || !classroomIds.length || classroomIds.length > 40) throw Error('Choose at least one class')
  const results: { classroomId: string; name: string; applied: boolean; note: string; existingSession: boolean; moved: boolean; tooEarly: number; closed: number; /** Off: prepared Bell Work that was taken back unopened. */ takenBack: DayWork | null; /** Open again: what came back, or why not. */ reopened: Reopened | null }[] = []
  const ids=[...new Set(classroomIds)]
  if(expected&&(!Array.isArray(expected)||expected.length!==ids.length||ids.some(id=>expected.filter(x=>x.id===id).length!==1)))throw Error('Refresh the schedule before saving.')
  for(const id of [...ids].sort())await assertClassroom(q,user,id)
  const held=await holdPreparedDays(q,ids,[day])
  for (const id of ids) {
    const cls = await assertClassroom(q, user, id) as unknown as Cls
    const config = await classSchedule(q, { ...cls, id })
    if(expected&&!sameSchedule(config,expected.find(x=>x.id===id)!.config))throw Error(SCHEDULE_CONFLICT)
    if (!config) { results.push({ classroomId: id, name: cls.name, applied: false, note: 'No bell times (6th grade opens with Typing.com)', existingSession: false, moved: false, tooEarly: 0, closed: 0, takenBack: null, reopened: null }); continue }
    const next = withDayKind(config, day, kind)
    await q.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3) on conflict(classroom_id) do update set config=excluded.config,updated_by=excluded.updated_by,updated_at=now()', [id, JSON.stringify(next), user.id])
    const own = { id, name: cls.name, campaign_grade: cls.campaign_grade, period: cls.period }
    const [takenBack] = kind === 'none' ? await closePreparedDays(q, user, [own], [day]) : [], [reopened] = kind === 'none' ? [] : await reopenPreparedDays(q, user, [own], [day])
    const [s] = await q.query('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [id, day])
    const moved = Boolean(s) && await moveUnopenedSession(q, user, id, next, day)
    results.push({ classroomId: id, name: cls.name, applied: true, note: '', existingSession: Boolean(s), moved, takenBack: takenBack ?? null, reopened: reopened ?? null, ...(s && kind !== 'none' ? await approvedTooEarly(q, s.id) : { tooEarly: 0, closed: 0 }) })
    await audit(q, user.id, 'bell.school-day', 'classroom', id, { day, kind, existingSession: Boolean(s) })
  }
  await confirmUnopened(q, held)
  return results
}
