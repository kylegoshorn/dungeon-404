// A day that becomes Off after its lesson was prepared.
//  • Not opened and nothing submitted: the prepared session leaves the Bell Work tables (migration 105 keeps it, row by row), the
//    lesson goes back into the class plan as not taught, and the class display is free again. Every page, grade book and export
//    reads only the Bell Work tables, so nobody can be missing work for that day, whenever they were approved.
//  • Opened, answered or graded: teaching history. It is never taken back.
//  • The day opens again: the same session returns with the same ids, the same approved student times and the new bell times, and
//    students approved in between are added. If another lesson is planned there now, it is not forced back: the teacher prepares
//    that lesson, and individually approved times of that day are carried over to it.
// Callers hold the classes, displays, rosters and sessions first (holdPreparedDays), in that order.
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { audit } from '../game/engine.ts'
import { calendarReady } from '../season/server.ts'
import { schoolDate } from '../season/calendar.ts'
import { closedClasses } from '../calendar/day-settings.ts'
import { dayLessons, makeupsReady } from '../curriculum/day-plan.ts'
import { defaultSchedule, sessionWindow } from './schedule.ts'

export type ClosureClass = { id: string; name: string; campaign_grade: string; period: string | number | null; teacher_id?: string }
export type DayWork = {
  classroomId: string; name: string; day: string; sessionId: string | null; lesson: string; students: number; approved: number
  /** Why this work is history and the day cannot be taken back; null when it can. */
  kept: 'opened' | 'answered' | 'taught' | null
  /** The class plan's lessons recorded as prepared by exactly this work, and the class makeup it was. `ahead`: the class had already
   *  been taught this lesson on an earlier day. That stays its history; it does not make this day teaching history. */
  entries: PreparedEntry[]; makeupId: string | null
}
type PreparedEntry = { id: string; published_at: string; ahead?: true }
/** Only the record of this preparation. An earlier record of the same lesson (another day's Bell Work) is not touched. */
async function recordedBy(q: Queryable, classroomId: string, day: string, sessionId: string | null) {
  const [ready] = await q.query("select to_regclass('public.pacing_entries') is not null as ok")
  if (!ready?.ok) return { entries: [], makeupId: null }
  const lesson = sessionId ? undefined : (await dayLessons(q, [classroomId], day))[0]
  const [makeup] = await makeupsReady(q) ? await q.query<{ id: string; entry_id: string; prepared_at: string }>(`select id::text, entry_id::text, prepared_at::text from pacing_class_makeups where classroom_id = $1 and prepared_at is not null and removed_at is null
    and (bell_session_id = $2 or $2::uuid is null and bell_session_id is null and id = $3::uuid)`, [classroomId, sessionId, lesson?.makeupId ?? null]) : []
  const entries = await q.query<PreparedEntry>(`select id::text, published_at::text from pacing_entries where classroom_id = $1 and status = 'planned' and published_at is not null
    and case when $2::uuid is not null then bell_session_id = $2 else bell_session_id is null and (planned_date = $3 and $4::uuid is null or id = $4::uuid and published_at = $5::timestamptz) end order by position`, [classroomId, sessionId, day, makeup?.entry_id ?? null, makeup?.prepared_at ?? null])
  const ahead = await q.query<{ id: string; published_at: string }>(`select id::text, published_at::text from pacing_entries where classroom_id = $1 and status = 'completed' and completed_on < $3::date and published_at is not null
    and case when $2::uuid is not null then bell_session_id = $2 else planned_date = $3::date end order by position`, [classroomId, sessionId, day])
  return { entries: [...entries, ...ahead.map(e => ({ ...e, ahead: true as const }))], makeupId: makeup?.id ?? null }
}
export async function closuresReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.bell_day_closures') is not null and to_regclass('public.bell_sessions') is not null as ok`)
  return Boolean(r?.ok)
}
const config = async (q: Queryable, c: ClosureClass) => { const [s] = await q.query('select config from classroom_schedules where classroom_id=$1', [c.id]); return s?.config ?? defaultSchedule(c.campaign_grade, c.period ?? '') }

/** Students whose times on this session a teacher approved individually. The approval itself is the evidence: every timing
 *  exception and makeup writes its audit entry in the same transaction as the times (attendance.ts), and entries are never
 *  deleted. Times that happen to equal the class times, and the free-text note, decide nothing. */
export async function approvedTimes(q: Queryable, sessionId: string): Promise<string[]> {
  return (await q.query<{ id: string }>(`select r.student_id as id from bell_roster r where r.session_id = $1 and (to_jsonb(r)->>'makeup_id' is not null
    or r.student_id::text in (select a.metadata->>'studentId' from audit_log a where a.entity_type = 'bell-session' and a.entity_id = $1::text and a.action in ('bell.timing', 'bell.makeup')))`, [sessionId])).map(r => r.id)
}

/** What is prepared for these classes on these days, and whether it is still untouched. Reads only. */
export async function preparedWork(q: Queryable, classes: ClosureClass[], days: string[]): Promise<DayWork[]> {
  if (!classes.length || !days.length) return []
  const ids = classes.map(c => c.id), out: DayWork[] = [], today = schoolDate(new Date())
  const has = async (t: string) => Boolean((await q.query(`select to_regclass('public.${t}') is not null as ok`))[0]?.ok)
  const pacing = await has('pacing_entries')
  const traces: string[] = []; for (const t of ['bell_responses', 'bell_evaluations', 'bell_review_flags', 'bell_suggestions', 'bell_checkins']) if (await has(t)) traces.push(`exists (select 1 from ${t} x where x.session_id = s.id)`)
  const sessions = await q.query<Row>(`select s.id::text, s.classroom_id::text as c, s.instructional_date::text as day, s.snapshot->>'title' as title, s.opens_at <= clock_timestamp() as opened, (${traces.join(' or ')} or to_jsonb(s)->>'recap_finalized_at' is not null) as answered,
      (select count(*)::int from bell_roster r where r.session_id = s.id) as students${pacing ? ", exists (select 1 from pacing_entries e where e.bell_session_id = s.id and e.status = 'completed' and (e.completed_on is null or e.completed_on >= s.instructional_date))" : ', false'} as taught
    from bell_sessions s where s.classroom_id = any($1::uuid[]) and s.instructional_date = any($2::date[]) order by s.instructional_date, s.classroom_id`, [ids, days])
  for (const s of sessions) out.push({ classroomId: s.c, name: classes.find(c => c.id === s.c)!.name, day: s.day, sessionId: s.id, lesson: s.title ?? '', students: s.students, approved: (await approvedTimes(q, s.id)).length, kept: s.answered ? 'answered' : s.opened ? 'opened' : s.taught ? 'taught' : null, ...await recordedBy(q, s.c, s.day, s.id) })
  // Prepared without written Bell Work (Typing.com and other openings): the display is locked for the day or the plan says published.
  const nonBell = await has('classroom_non_bell_attendance'), lessons = await has('classroom_lessons')
  for (const day of days) for (const c of classes) {
    if (sessions.some(s => s.c === c.id && s.day === day)) continue
    const [display] = lessons ? await q.query("select published_source->>'title' as title from classroom_lessons where classroom_id = $1 and published_source->'body'->>'dailyLockDate' = $2", [c.id, day]) : []
    const entry = pacing ? (await dayLessons(q, [c.id], day))[0] : undefined
    const [published] = entry ? await q.query(entry.makeupId ? 'select prepared_at is not null as ok from pacing_class_makeups where id = $1' : 'select published_at is not null and bell_session_id is null as ok from pacing_entries where id = $1', [entry.makeupId ?? entry.entryId]) : []
    if (!display && !published?.ok) continue
    const [attendance] = nonBell ? await q.query("select 1 from classroom_non_bell_attendance where classroom_id = $1 and instructional_date = $2 and status <> 'unconfirmed' limit 1", [c.id, day]) : []
    const [taught] = entry?.status === 'completed' ? await q.query('select completed_on is null or completed_on >= $2::date as ok from pacing_entries where id = $1', [entry.entryId, day]) : []
    const kept = taught?.ok ? 'taught' as const : attendance ? 'answered' as const : day === today && await classStarted(q, c, day) ? 'opened' as const : null
    out.push({ classroomId: c.id, name: c.name, day, sessionId: null, lesson: display?.title ?? entry?.label ?? '', students: 0, approved: 0, kept, ...await recordedBy(q, c.id, day, null) })
  }
  return out
}
/** Has this class's time begun today? A class without bell times (6th grade) counts from the teacher's first class of the day; when
 *  no class has bell times nobody can tell, so today's prepared lesson then stays. */
async function classStarted(q: Queryable, c: ClosureClass, day: string) {
  const [{ now }] = await q.query<{ now: string }>('select clock_timestamp()::text as now'), start = (raw: unknown) => { try { return sessionWindow(raw, day).opensAt.getTime() } catch { return null } }
  const own = await config(q, c); if (own) { const s = start(own); return s === null || s <= Date.parse(now) }
  const others = await q.query<ClosureClass>("select id::text, name, campaign_grade, period from classrooms where active and teacher_id = (select teacher_id from classrooms where id = $1)", [c.id]), times: number[] = []
  for (const o of others) { const cfg = await config(q, o), s = cfg ? start(cfg) : null; if (s !== null) times.push(s) }
  return !times.length || Math.min(...times) <= Date.parse(now)
}

/** Takes unopened work back from days that are Off now. Work that is history (`kept`) is left exactly as it is. Returns what was taken back. */
export async function closePreparedDays(q: Queryable, user: SessionUser, classes: ClosureClass[], days: string[]): Promise<DayWork[]> {
  if (!await closuresReady(q)) return []
  const work = (await preparedWork(q, classes, days)).filter(w => !w.kept)
  for (const w of work) {
    const [s] = w.sessionId ? await q.query('select to_jsonb(x) as row from bell_sessions x where id = $1', [w.sessionId]) : []
    const own = w.entries.filter(e => !e.ahead).map(e => e.id), ahead = w.entries.filter(e => e.ahead).map(e => e.id)
    if (own.length) await q.query('update pacing_entries set published_at = null, bell_session_id = null, updated_at = now() where id = any($1::uuid[])', [own])
    if (ahead.length && w.sessionId) await q.query('update pacing_entries set bell_session_id = null, updated_at = now() where id = any($1::uuid[]) and bell_session_id = $2', [ahead, w.sessionId])
    if (w.makeupId) await q.query('update pacing_class_makeups set prepared_at = null, bell_session_id = null where id = $1', [w.makeupId])
    // The day's display is free again: Morning Setup can prepare the day anew, and no screen presents this lesson as today's.
    const [d] = await q.query<{ row: Row; v: number }>(`select jsonb_build_object('version', version, 'draft', draft, 'published', published, 'published_source', published_source, 'published_at', published_at) as row, version + 1 as v from classroom_lessons
      where classroom_id = $1 and published_at is not null and (published_source->'body'->>'dailyLockDate' = $2 or (published_at at time zone 'America/Indiana/Indianapolis')::date = $2::date) for update`, [w.classroomId, w.day])
    if (d) await q.query(`update classroom_lessons set published_at = null, version = $2, draft = draft #- '{body,dailyLockDate}', published_source = published_source #- '{body,dailyLockDate}' where classroom_id = $1`, [w.classroomId, d.v])
    await q.query('update bell_day_closures set superseded_at = now() where classroom_id = $1 and day = $2 and reopened_at is null and superseded_at is null', [w.classroomId, w.day])
    const [closure] = await q.query<{ id: string }>(`insert into bell_day_closures(classroom_id, day, session_id, session, display, display_version, entries, makeup_id, students, approved_times, closed_by) values ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7::jsonb,$8,$9,$10,$11) returning id::text`,
      [w.classroomId, w.day, w.sessionId, s ? JSON.stringify(s.row) : null, d ? JSON.stringify(d.row) : null, d?.v ?? null, JSON.stringify(w.entries), w.makeupId, w.students, w.approved, user.id])
    if (w.sessionId) {
      for (const t of ['bell_roster', 'bell_attendance', 'bell_makeups']) await q.query(`insert into bell_day_closure_rows(closure_id, source, student_id, data) select $1, '${t}', x.student_id, to_jsonb(x) from ${t} x where x.session_id = $2 order by x.student_id`, [closure.id, w.sessionId])
      await q.query(`insert into bell_day_closure_rows(closure_id, source, data) select $1, 'bell_guidance_revisions', to_jsonb(x) from bell_guidance_revisions x where x.session_id = $2 order by x.id`, [closure.id, w.sessionId])
      await q.query('update bell_roster set makeup_id = null where session_id = $1 and makeup_id is not null', [w.sessionId])
      for (const t of ['bell_guidance_revisions', 'bell_makeups', 'bell_attendance', 'bell_roster']) await q.query(`delete from ${t} where session_id = $1`, [w.sessionId])
      await q.query('delete from bell_sessions where id = $1', [w.sessionId])
    }
    await audit(q, user.id, 'bell.day-closed', w.sessionId ? 'bell-session' : 'classroom', w.sessionId ?? w.classroomId, { day: w.day, classroomId: w.classroomId, closure: closure.id, students: w.students, approvedTimes: w.approved })
  }
  return work
}

export type Reopened = { classroomId: string; name: string; day: string; lesson: string; approved: number; restored: boolean; reason: string }
/** Puts closed, prepared days back where the class meets again and the same lesson is still planned there. Called after the day and the
 *  plan were changed. `kept` days say why nothing was put back. */
export async function reopenPreparedDays(q: Queryable, user: SessionUser, classes: ClosureClass[], days: string[]): Promise<Reopened[]> {
  if (!classes.length || !days.length || !await closuresReady(q)) return []
  const today = schoolDate(new Date()), out: Reopened[] = []
  const live = await q.query<Row>(`select id::text, classroom_id::text as c, day::text, session_id::text, session, display, display_version, entries, makeup_id::text, approved_times from bell_day_closures
    where classroom_id = any($1::uuid[]) and day = any($2::date[]) and day >= $3 and reopened_at is null and superseded_at is null order by classroom_id, day`, [classes.map(c => c.id), days, today])
  for (const x of live) {
    const c = classes.find(k => k.id === x.c)!, window = await openWindow(q, c, x.day)
    if (!window) { // still Off for another reason: the work stays kept
      out.push({ classroomId: x.c, name: c.name, day: x.day, lesson: x.session?.snapshot?.title ?? '', approved: x.approved_times, restored: false, reason: 'The day is still Off for this class. Open it on the Academic Calendar.' })
      continue
    }
    const [{ now }] = await q.query<{ now: string }>('select clock_timestamp()::text as now')
    const lesson = (await dayLessons(q, [x.c], x.day))[0], entries = x.entries as PreparedEntry[]
    const [other] = await q.query("select 1 from bell_sessions where classroom_id = $1 and instructional_date = $2 union all select 1 from classroom_lessons where classroom_id = $1 and published_source->'body'->>'dailyLockDate' = $2::text", [x.c, x.day])
    const wanted = x.makeup_id ? lesson?.makeupId === x.makeup_id : entries.length ? lesson && !lesson.makeupId && entries.some(e => e.id === lesson.entryId) : !lesson?.makeupId
    const reason = other ? 'The day has been prepared again since.' : !wanted ? 'Another lesson is planned for that day now.' : lesson?.status === 'completed' && entries.some(e => e.id === lesson.entryId && !e.ahead) ? 'That lesson was already taught.'
      : window !== 'no bell times' && window.deadline.getTime() <= Date.parse(now) ? 'The on-time period of that day is over.' : ''
    out.push({ classroomId: x.c, name: c.name, day: x.day, lesson: x.session?.snapshot?.title ?? lesson?.label ?? '', approved: x.approved_times, restored: !reason, reason })
    if (reason) continue
    if (x.session_id) {
      await q.query('insert into bell_sessions select r.* from bell_day_closures c, jsonb_populate_record(null::bell_sessions, c.session) r where c.id = $1', [x.id])
      // Students who moved to another class meanwhile stay out; everyone who joined this class meanwhile is added below.
      const here = `x.closure_id = $1 and exists (select 1 from students st where st.user_id = x.student_id and st.classroom_id = $2)`
      await q.query(`insert into bell_roster select r.* from bell_day_closure_rows x, jsonb_populate_record(null::bell_roster, x.data || '{"makeup_id":null}'::jsonb) r where x.source = 'bell_roster' and ${here}`, [x.id, x.c])
      for (const t of ['bell_makeups', 'bell_attendance']) await q.query(`insert into ${t} select r.* from bell_day_closure_rows x, jsonb_populate_record(null::${t}, x.data) r where x.source = '${t}' and ${here}`, [x.id, x.c])
      await q.query(`update bell_roster b set makeup_id = (x.data->>'makeup_id')::uuid from bell_day_closure_rows x where x.source = 'bell_roster' and ${here} and x.data->>'makeup_id' is not null and b.session_id = $3 and b.student_id = x.student_id`, [x.id, x.c, x.session_id])
      await q.query(`insert into bell_guidance_revisions overriding system value select r.* from bell_day_closure_rows x, jsonb_populate_record(null::bell_guidance_revisions, x.data) r where x.source = 'bell_guidance_revisions' and x.closure_id = $1`, [x.id])
      await q.query(`insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at, disposition, exception_note)
        select s.id, st.user_id, s.classroom_id, s.deadline, s.closes_at, case when o.optional then 'not required' else 'required' end, case when o.optional then 'Optional Bell Work' else '' end
          from bell_sessions s cross join lateral (select s.snapshot->'body'->>'openingMode' = 'written-optional' is true as optional) o join students st on st.classroom_id = s.classroom_id join app_users u on u.id = st.user_id and u.active
         where s.id = $1 on conflict (session_id, student_id) do nothing`, [x.session_id])
      await q.query(`delete from bell_day_closure_rows x where x.source = 'bell_guidance_revisions' and x.closure_id = $1 or ${here}`, [x.id, x.c])
    }
    for (const e of entries) if (!e.ahead) await q.query("update pacing_entries set published_at = $2::timestamptz, bell_session_id = $3, updated_at = now() where id = $1 and status = 'planned' and published_at is null", [e.id, e.published_at, x.session_id])
    else if (x.session_id) await q.query("update pacing_entries set bell_session_id = $2, updated_at = now() where id = $1 and status = 'completed' and bell_session_id is null", [e.id, x.session_id])
    if (x.makeup_id) await q.query('update pacing_class_makeups set prepared_at = now(), bell_session_id = $2 where id = $1', [x.makeup_id, x.session_id])
    if (x.display) await q.query(`update classroom_lessons l set draft = c.display->'draft', published = c.display->'published', published_source = c.display->'published_source', published_at = (c.display->>'published_at')::timestamptz, version = l.version + 1
      from bell_day_closures c where c.id = $1 and l.classroom_id = c.classroom_id and l.version = c.display_version`, [x.id])
    await q.query('update bell_day_closures set reopened_at = now(), session = case when session_id is null then null else jsonb_build_object(\'id\', session_id) end, display = null where id = $1', [x.id])
    await audit(q, user.id, 'bell.day-reopened', x.session_id ? 'bell-session' : 'classroom', x.session_id ?? x.c, { day: x.day, classroomId: x.c, closure: x.id })
  }
  return out
}

/** Work kept for these days that would come back if the day opens. `plannedFor` gives a plan lesson's date after the change. Reads only. */
export async function keptWork(q: Queryable, classes: ClosureClass[], days: string[], plannedFor: (entryId: string) => string | null | undefined) {
  if (!classes.length || !days.length || !await closuresReady(q)) return []
  const rows = await q.query<Row>(`select x.id::text, x.classroom_id::text as c, x.day::text, x.session_id, x.session->'snapshot'->>'title' as title, x.entries, x.approved_times, m.planned_for::text as makeup, x.makeup_id
    from bell_day_closures x left join pacing_class_makeups m on m.id = x.makeup_id and m.removed_at is null where x.classroom_id = any($1::uuid[]) and x.day = any($2::date[]) and x.reopened_at is null and x.superseded_at is null order by x.day, x.classroom_id`, [classes.map(c => c.id), days])
  const out = []
  for (const x of rows) {
    const entries = x.entries as { id: string }[], dates = await Promise.all(entries.map(async e => plannedFor(e.id) ?? (await q.query('select planned_date::text as d from pacing_entries where id = $1', [e.id]))[0]?.d ?? null))
    out.push({ classroomId: x.c as string, name: classes.find(c => c.id === x.c)!.name, day: x.day as string, lesson: (x.title ?? '') as string, approved: Number(x.approved_times), same: x.makeup_id ? x.makeup === x.day : !entries.length || dates.includes(x.day) })
  }
  return out
}

/** The class's Bell Work window on this day, "no bell times" (6th grade), or null when the class does not meet for any reason. */
async function openWindow(q: Queryable, c: ClosureClass, day: string) {
  const [t] = await q.query<{ id: string; campaign_grade: string; teacher_id: string }>('select id::text, campaign_grade, teacher_id::text from classrooms where id = $1', [c.id])
  if ((await closedClasses(q, [t], day)).size) return null
  const [cal] = await calendarReady(q) ? await q.query("select sc.config from season_calendars sc join seasons s on s.id = sc.season_id and s.status = 'active' where sc.grade = $1", [c.campaign_grade]) : []
  const [pacing] = await q.query("select to_regclass('public.pacing_plans') is not null as ok")
  const [quarter] = pacing?.ok ? await q.query('select cq.days_off, p.extra_days_off from pacing_plans p join curriculum_quarters cq on cq.id = p.quarter_id where p.classroom_id = $1', [c.id]) : []
  const off = [...(cal?.config?.holidays ?? []), ...(quarter?.days_off ?? []), ...(quarter?.extra_days_off ?? [])] as string[]
  const cfg = await config(q, c)
  if (!cfg) return off.includes(day) ? null : 'no bell times' as const
  try { return sessionWindow(cfg, day, off) } catch { return null }
}

/** A closed day that was prepared anew (openBell): the earlier preparation is over, but a time the teacher approved for one student on
 *  that day still counts. Returns how many were carried over. */
export async function carryApprovedTimes(q: Queryable, user: SessionUser, classroomId: string, day: string, sessionId: string) {
  if (!await closuresReady(q)) return 0
  const [x] = await q.query<{ id: string; session_id: string | null }>('update bell_day_closures set superseded_at = now() where classroom_id = $1 and day = $2 and reopened_at is null and superseded_at is null returning id::text, session_id::text', [classroomId, day])
  if (!x?.session_id) return 0
  const rows = await q.query<Row>(`select x.student_id::text as id, x.data->>'deadline' as deadline, x.data->>'closes_at' as closes, x.data->>'exception_note' as note from bell_day_closure_rows x join bell_roster r on r.session_id = $2 and r.student_id = x.student_id
    where x.closure_id = $1 and x.source = 'bell_roster' and (x.data->>'makeup_id' is not null or exists (select 1 from audit_log a where a.entity_type = 'bell-session' and a.entity_id = $3 and a.action in ('bell.timing', 'bell.makeup') and a.metadata->>'studentId' = x.student_id::text)) order by x.student_id`, [x.id, sessionId, x.session_id])
  for (const r of rows) {
    await q.query('update bell_roster set deadline = $3::timestamptz, closes_at = $4::timestamptz, exception_note = $5 where session_id = $1 and student_id = $2', [sessionId, r.id, r.deadline, r.closes, r.note])
    await audit(q, user.id, 'bell.timing', 'bell-session', sessionId, { studentId: r.id, carriedFrom: x.session_id, day })
  }
  return rows.length
}
