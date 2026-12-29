// Classroom experience Phase C · academic calendar (server). One teacher-owned record of calendar exceptions that drives the
// existing systems through their existing services, after a preview:
//   - closures   → curriculum quarter days off via editQuarterCalendar (remaining lessons move to the next instructional
//                  day; published/completed lessons, past days and days with Bell Work are protected) and the class bell
//                  schedule's "No school". Bell Work prepared for that day is taken back when it has not opened and nobody
//                  has answered, and returns if the day opens again (bell-work/day-closure.ts);
//   - modified   → bell schedule only (Wednesday, two-hour delay, normal, a custom bell type). Lessons stay on that day.
// A setting is for everyone, one grade or one class (migration 103). A closed grade's lesson dates move in its class plans; one
// closed class keeps the grade's shared dates and is reported as still needing the lesson. Automatic removes the setting and
// whatever else changed the day (Bell Work page, quarter days off), so the weekly schedule applies again.
// Past dates are history and never change. Today comes from the school timezone (America/Indiana/Indianapolis).
import { makeupsReady } from '../curriculum/day-plan.ts'
import { createHash } from 'node:crypto'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { audit, GameError } from '../game/engine.ts'
import { schoolDate } from '../season/calendar.ts'
import { editQuarterCalendar } from '../curriculum/quarter-calendar.ts'
import { approvedTooEarly, classSchedule, confirmUnopened, holdPreparedDays, moveUnopenedSession, setSchoolDay, withDayKind } from '../bell-work/school-day.ts'
import { scheduleInput } from '../bell-work/schedule.ts'
import { closePreparedDays, closuresReady, keptWork, preparedWork, reopenPreparedDays, type Reopened } from '../bell-work/day-closure.ts'
import {
  KIND_LABEL, applyChanges, bellKindFor, exceptionFor, instructionalDays, isClosure, lessonClosures, nextDaysOff, sameException, scopeKey, validDay, validateChanges,
  type CalendarException, type ClassDays, type DayScope, type ExceptionChange,
} from './academic-model.ts'
import { dayKindOf } from '../bell-work/school-day-model.ts'
import { planSchoolYear, saveSchoolYear, schoolYears, schoolYearsReady } from './school-years.ts'
import { liveExceptions, scopesReady } from './day-settings.ts'

type Semester = { id: string; name: string; start: string; end: string }
type SemesterChange = { id?: string | null; name: string; start: string; end: string; remove?: boolean }
type QuarterDates = { id: string; start: string; end: string }
export type CalendarInput = { changes?: unknown; semesters?: unknown; quarters?: unknown; schoolYear?: unknown }

const keptWhy = { opened: 'already opened', answered: 'already has student work', taught: 'is marked taught' } as const
const taughtMessage = (name: string, day: string, kept: keyof typeof keptWhy) => `The lesson for ${name} on ${day} ${keptWhy[kept]}. That day is teaching history and cannot be closed. If the class did not meet, excuse its Bell Work on the Bell Work page. Other classes can still be set Off one by one.`
const staff = (u: SessionUser) => { if (u.role !== 'teacher' && u.role !== 'admin') throw new GameError('Staff only', 403) }

export type CalendarPlan = Awaited<ReturnType<typeof planAcademicCalendar>>
export type CalendarData = NonNullable<Awaited<ReturnType<typeof academicCalendar>>>

export async function academicCalendarReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.academic_calendar_exceptions') is not null as ok`)
  return Boolean(r?.ok)
}

async function ownClasses(q: Queryable, user: SessionUser) {
  return q.query<{ id: string; name: string; campaign_grade: string; period: string | null }>(
    `select id::text, name, campaign_grade, period from classrooms where active and teacher_id = $1 order by campaign_grade desc, period`, [user.id])
}

/** Everything the calendar page shows. */
export async function academicCalendar(q: Queryable, user: SessionUser) {
  staff(user)
  if (!(await academicCalendarReady(q))) return null
  const exceptions = await liveExceptions(q, user.id), scopes = await scopesReady(q)
  const old = (table: string, scope: string) => `select day::text, kind, label, removed_at::text, created_at::text, ${scope} from ${table} where owner_id = $1 and removed_at is not null`
  const history = await q.query<{ day: string; kind: string; label: string; removed_at: string; created_at: string; grade: string | null; classroom_id: string | null }>(
    `select * from (${old('academic_calendar_exceptions', 'null::text as grade, null::text as classroom_id')}${scopes ? ` union all ${old('academic_day_overrides', 'grade, classroom_id::text')}` : ''}) h order by removed_at desc limit 40`, [user.id])
  const semesters = await q.query<Semester>(`select id::text, name, starts_on::text as start, ends_on::text as end from academic_semesters where owner_id = $1 order by starts_on`, [user.id])
  const quarters = await q.query<{ id: string; name: string; start: string; end: string; days_off: string[]; plans: number }>(
    `select cq.id::text, cq.name, cq.starts_on::text as start, cq.ends_on::text as end, cq.days_off,
       (select count(*)::int from pacing_plans p where p.quarter_id = cq.id) as plans
     from curriculum_quarters cq where cq.owner_id = $1 order by cq.starts_on`, [user.id])
  const classes = await ownClasses(q, user)
  const bellTypes: Record<string, string[]> = {}, classDays: ClassDays[] = []
  const [sc] = await q.query<{ ok: boolean }>(`select to_regclass('public.season_calendars') is not null as ok`)
  for (const c of classes) {
    const raw = await classSchedule(q, c), s = raw ? scheduleInput.parse(raw) : null
    bellTypes[c.id] = s ? Object.keys(s.types) : []
    // The real state of each day, from the systems that decide it.
    const [plan] = await q.query<{ extra: string[]; days: string[] }>(`select p.extra_days_off as extra, cq.days_off as days from pacing_plans p join curriculum_quarters cq on cq.id = p.quarter_id where p.classroom_id = $1`, [c.id])
    const [season] = sc?.ok ? await q.query<{ off: string[] }>(`select coalesce(sc.config->'holidays', '[]'::jsonb) as off from season_calendars sc join seasons s on s.id = sc.season_id and s.status = 'active' where sc.grade = $1`, [c.campaign_grade]) : []
    const bell = s ? Object.fromEntries(Object.keys(s.overrides).map(d => { const k = dayKindOf(s, d), type = s.overrides[d]; return [d, k === 'none' ? 'off' : k === 'delay' || k === 'wednesday' ? k : type === s.defaultType ? 'normal' : 'custom'] })) : null
    classDays.push({ id: c.id, name: c.name, grade: c.campaign_grade, bell, quarterOff: plan?.days ?? [], extraOff: plan?.extra ?? [], seasonOff: [...(season?.off ?? []), ...(s?.holidays ?? [])] })
  }
  return { today: schoolDate(new Date()), exceptions, history, semesters, quarters: quarters.map(x => ({ ...x, daysOff: x.days_off ?? [] })), classes, bellTypes, classDays, scopes,
    schoolYears: await schoolYearsReady(q) ? await schoolYears(q, user.id) : null }
}

function parseSemesters(raw: unknown): SemesterChange[] {
  if (raw == null) return []
  if (!Array.isArray(raw) || raw.length > 6) throw Error('Enter at most six semesters')
  return raw.map(r => {
    const s = r as Record<string, unknown>
    if (s.remove === true) { if (typeof s.id !== 'string') throw Error('Choose a semester to remove'); return { id: s.id, name: '', start: '', end: '', remove: true } }
    const name = String(s.name ?? '').trim()
    if (!name || name.length > 60) throw Error('Name each semester (60 characters or fewer)')
    if (!validDay(s.start) || !validDay(s.end) || s.start > s.end) throw Error(`Enter valid dates for ${name}`)
    return { id: typeof s.id === 'string' ? s.id : null, name, start: s.start, end: s.end }
  })
}
function parseQuarters(raw: unknown): QuarterDates[] {
  if (raw == null) return []
  if (!Array.isArray(raw) || raw.length > 12) throw Error('Too many quarters')
  return raw.map(r => {
    const x = r as Record<string, unknown>
    if (typeof x.id !== 'string' || !validDay(x.start) || !validDay(x.end) || x.start > x.end) throw Error('Enter valid quarter dates')
    return { id: x.id, start: x.start, end: x.end }
  })
}

/** Preview (apply=false) or save (apply=true, with the preview's token). One transaction. */
export async function planAcademicCalendar(q: Queryable, user: SessionUser, input: CalendarInput, apply = false, token?: string) {
  staff(user)
  if (!(await academicCalendarReady(q))) throw new GameError('The academic calendar needs migration 101 (pending review).')
  const today = schoolDate(new Date())
  const changes: ExceptionChange[] = validateChanges(input.changes ?? [], today)
  const semesterChanges = parseSemesters(input.semesters)
  const quarterDates = parseQuarters(input.quarters)
  const classes = await ownClasses(q, user), scopes = await scopesReady(q)
  if (!scopes && changes.some(c => c.kind === 'normal' || scopeKey(c))) throw new GameError('Normal days and days for one grade or class need migration 103 (pending review).')
  for (const c of changes) if (c.classroomId ? !classes.some(k => k.id === c.classroomId) : c.grade && !classes.some(k => k.campaign_grade === c.grade)) throw new GameError('Choose one of your own classes or grades')
  // Everything this change can touch is held first, in one fixed order (this calendar, its quarters, its classes), and only then
  // read. A second save, a lesson move or a Bell Work preparation waits here and then sees what the first one saved.
  if (apply) {
    await q.query(`select pg_advisory_xact_lock(hashtextextended('academic-calendar:' || $1, 0))`, [user.id])
    await q.query('select 1 from curriculum_quarters where owner_id = $1 and ends_on >= $2::date order by id for no key update', [user.id, today])
    for (const c of [...classes].sort((a, b) => a.id.localeCompare(b.id))) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [c.id])
  }

  const quarters = await q.query<{ id: string; name: string; start: string; end: string; days_off: string[]; plans: number }>(
    `select cq.id::text, cq.name, cq.starts_on::text as start, cq.ends_on::text as end, cq.days_off,
       (select count(*)::int from pacing_plans p where p.quarter_id = cq.id) as plans
     from curriculum_quarters cq where cq.owner_id = $1 order by cq.starts_on`, [user.id])
  const active = quarters.filter(x => x.end >= today)
  const year = await planSchoolYear(q, user, input.schoolYear, today, quarters)
  quarterDates.push(...(year?.quarterDates ?? []).filter(d => !quarterDates.some(x => x.id === d.id)))
  for (const d of quarterDates) if (!active.some(x => x.id === d.id)) throw new GameError('Quarter not found, or it is archived.')

  const before = await liveExceptions(q, user.id), gradeOf = (id: string) => classes.find(c => c.id === id)?.campaign_grade
  // Opening one grade or class on a day the imported quarter closes for everyone: that closure becomes a visible setting first.
  const recorded: CalendarException[] = [...new Set(changes.filter(c => scopeKey(c) && c.kind && !isClosure(c.kind)).map(c => c.day))]
    .filter(d => active.some(x => (x.days_off ?? []).includes(d)) && !before.some(e => e.day === d && !scopeKey(e)) && !changes.some(c => c.day === d && !scopeKey(c)))
    .map(day => ({ day, kind: 'non-instructional' as const, label: 'From the quarter calendar', customType: null }))
  const after = applyChanges([...before, ...recorded], changes, gradeOf)
  let held: Awaited<ReturnType<typeof holdPreparedDays>> = []
  const at = (list: CalendarException[], day: string, scope: DayScope = {}) => list.find(e => e.day === day && scopeKey(e) === scopeKey(scope))
  const touched = [...new Set(changes.map(c => c.day))].sort()
  const everyone = new Set([...changes.filter(c => !scopeKey(c)).map(c => c.day), ...recorded.map(e => e.day)])
  const inScope = (day: string, c: { id: string; campaign_grade: string }) => everyone.has(day) || changes.some(x => x.day === day && (x.classroomId === c.id || x.grade === c.campaign_grade))

  // A prepared day can still become Off while nothing opened and nobody answered: the same save takes that work back. Anything that
  // opened, was answered or was taught is history and refuses.
  const [bt] = await q.query<{ ok: boolean; season: boolean }>(`select to_regclass('public.bell_sessions') is not null as ok, to_regclass('public.season_calendars') is not null as season`)
  const hasBell = Boolean(bt?.ok), effective = (c: { id: string; campaign_grade: string }, day: string) => exceptionFor(after, day, c.campaign_grade, c.id)
  const closes = (c: { id: string; campaign_grade: string }, day: string) => { const e = effective(c, day); return inScope(day, c) && Boolean(e && isClosure(e.kind)) }
  if (apply && hasBell && touched.length) held = await holdPreparedDays(q, classes.filter(c => touched.some(d => inScope(d, c))).map(c => c.id), touched)
  const work = hasBell && touched.length ? (await preparedWork(q, classes, touched)).filter(w => closes(classes.find(c => c.id === w.classroomId)!, w.day)) : []
  for (const w of work) if (w.kept || !await closuresReady(q)) throw new GameError(taughtMessage(w.name, w.day, w.kept ?? 'answered'))
  const released = { entries: work.flatMap(w => w.entries.map(e => e.id)), sessions: work.flatMap(w => w.sessionId ? [w.sessionId] : []) }

  // Pacing: every owned quarter that is not archived and whose days off or dates change.
  const was = lessonClosures(before), now = lessonClosures(after), asClosures = (days: Iterable<string>) => [...days].filter(d => d >= today).map(day => ({ day, kind: 'non-instructional' as const, label: '', customType: null }))
  const pacing: { quarterId: string; name: string; start: string; end: string; daysBefore: number; daysAfter: number; token: string | null; daysOff: string[]; classDaysOff: Record<string, string[]>; plans: number;
    classes: { name: string; grade: string; overflow: number; changes: { label: string; before: string | null; after: string | null }[] }[] }[] = []
  const newDate = new Map<string, string | null>(), lessonDays = new Set<string>(), differing = new Set<string>()
  for (const qr of active) {
    const dates = quarterDates.find(d => d.id === qr.id) ?? { id: qr.id, start: qr.start, end: qr.end }
    const oldOff = (qr.days_off ?? []) as string[]
    const daysOff = nextDaysOff(oldOff, asClosures([...was.quarter, ...everyone]), asClosures(now.quarter), dates.start, dates.end)
    const plans = await q.query<{ id: string; extra: string[] }>('select classroom_id::text as id, extra_days_off as extra from pacing_plans where quarter_id = $1 order by classroom_id', [qr.id])
    const classDaysOff: Record<string, string[]> = {}
    for (const p of plans) {
      const g = gradeOf(p.id) ?? '', closed = now.byGrade[g] ?? new Set<string>(), old = p.extra ?? []
      const lifted = (d: string) => d >= today && !closed.has(d) && (everyone.has(d) || Boolean(was.byGrade[g]?.has(d)) || changes.some(c => c.day === d && (c.grade === g || (c.classroomId === p.id && c.kind === null))))
      const next = [...new Set([...old.filter(d => !lifted(d)), ...[...closed].filter(d => d >= today && d >= dates.start && d <= dates.end)])].sort()
      if (JSON.stringify(next) !== JSON.stringify([...old].sort())) { classDaysOff[p.id] = next; for (const d of touched) if (next.includes(d) !== old.includes(d)) lessonDays.add(d) }
    }
    if (dates.start === qr.start && dates.end === qr.end && JSON.stringify(daysOff) === JSON.stringify([...oldOff].sort()) && !Object.keys(classDaysOff).length) continue
    for (const d of touched) if (daysOff.includes(d) !== oldOff.includes(d)) lessonDays.add(d)
    const row = { quarterId: qr.id, name: qr.name, start: dates.start, end: dates.end, daysOff, classDaysOff, plans: qr.plans,
      daysBefore: instructionalDays(qr.start, qr.end, [], oldOff).length, daysAfter: instructionalDays(dates.start, dates.end, [], daysOff).length, token: null as string | null, classes: [] as typeof pacing[number]['classes'] }
    if (qr.plans > 0) {
      const p = await editQuarterCalendar(q, user, { id: qr.id, start: dates.start, end: dates.end, daysOff, classDaysOff, separately: true, released, apply: false })
      row.token = p.token
      for (const g of p.differing) differing.add(g)
      for (const r of p.results) for (const c of r.changes) newDate.set(c.id, c.after)
      row.classes = p.results.map(r => ({ name: r.name, grade: r.grade, overflow: r.overflow, changes: r.changes.map(c => ({ label: c.label, before: c.before, after: c.after })) }))
    } else {
      if (dates.start !== qr.start && qr.start < today) throw new GameError('The start date cannot be moved into or out of teaching history.')
    }
    pacing.push(row)
  }

  // Bell schedules: each class in scope, each day whose setting or real state changes.
  const configs = new Map<string, unknown>()
  for (const c of classes) configs.set(c.id, await classSchedule(q, c))
  const setAlready = (cfg: unknown, day: string, wanted: ReturnType<typeof bellKindFor>) => {
    const o = scheduleInput.parse(cfg).overrides, have = Object.hasOwn(o, day) ? o[day] : undefined
    if ('custom' in wanted) return have === wanted.custom
    try { const n = withDayKind(cfg, day, wanted.kind).overrides; return have === (Object.hasOwn(n, day) ? n[day] : undefined) } catch { return true }
  }
  const settingsDiffer = (day: string) => { const key = (l: CalendarException[]) => JSON.stringify(l.filter(e => e.day === day)); return key(before) !== key(after) }
  const changedDays = touched.filter(d => settingsDiffer(d) || lessonDays.has(d) || classes.some(c => inScope(d, c) && configs.get(c.id) && !setAlready(configs.get(c.id), d, bellKindFor(effective(c, d)))))
  const season = bt?.season ? await q.query<{ grade: string; off: string[] }>(`select sc.grade, coalesce(sc.config->'holidays', '[]'::jsonb) as off from season_calendars sc join seasons s on s.id = sc.season_id and s.status = 'active'`) : []
  const warnings: string[] = [], needs: { name: string; day: string; label: string }[] = []
  const bell: { day: string; kind: string; classes: { id: string; name: string; grade: string; effect: string; warning: string | null; apply: boolean; custom: string | null; bellKind: string | null }[] }[] = []
  for (const day of changedDays) {
    const rows = []
    for (const c of classes.filter(c => inScope(day, c))) {
      const cfg = configs.get(c.id), e = effective(c, day), wanted = bellKindFor(e), base = { id: c.id, name: c.name, grade: c.campaign_grade }
      if (e && isClosure(e.kind)) {
        if (e.classroomId) for (const l of await q.query<{ label: string }>(`select label from pacing_entries where classroom_id = $1 and planned_date = $2 and status = 'planned' order by position`, [c.id, day])) needs.push({ name: c.name, day, label: l.label })
      } else if (season.some(x => x.grade === c.campaign_grade && x.off.includes(day))) warnings.push(`${c.name}: ${day} is a holiday in Season Control. It stays closed until that holiday is removed there.`)
      if (!cfg) { rows.push({ ...base, effect: 'No bell times (6th grade)', warning: null, apply: false, custom: null, bellKind: null }); continue }
      if ('custom' in wanted) {
        const ok = Boolean(scheduleInput.parse(cfg).types[wanted.custom])
        rows.push({ ...base, effect: ok ? `Bell times: ${wanted.custom}` : 'Normal bell times', warning: ok ? null : `${c.name} has no “${wanted.custom}” bell times. It keeps its normal schedule.`, apply: ok, custom: ok ? wanted.custom : null, bellKind: null })
        continue
      }
      try {
        withDayKind(cfg, day, wanted.kind)
        rows.push({ ...base, effect: wanted.kind === 'none' ? 'No school' : wanted.kind === 'automatic' ? 'Automatic schedule' : wanted.kind === 'delay' ? 'Two-hour delay bell times' : wanted.kind === 'normal' ? 'Normal bell times' : 'Wednesday bell times', warning: null, apply: true, custom: null, bellKind: wanted.kind })
      } catch (err) {
        rows.push({ ...base, effect: 'Normal bell times', warning: `${c.name}: ${(err as Error).message}. It keeps its normal schedule.`, apply: false, custom: null, bellKind: null })
      }
    }
    const main = at(after, day) ?? after.find(e => e.day === day)
    bell.push({ day, kind: main ? KIND_LABEL[main.kind] : 'Exception removed', classes: rows })
  }
  // Bell Work that is prepared for a changed day: what moves with the bell times and what keeps the times it opened with.
  const prepared = hasBell && changedDays.length ? await q.query<{ id: string; day: string; name: string; opened: boolean }>(`select c.id::text, s.instructional_date::text as day, c.name,
      (s.opens_at <= clock_timestamp() or exists (select 1 from bell_responses r where r.session_id = s.id)) as opened
     from bell_sessions s join classrooms c on c.id = s.classroom_id where s.classroom_id = any($1::uuid[]) and s.instructional_date = any($2::date[]) order by s.instructional_date, c.name`,
    [classes.map(c => c.id), changedDays]) : []
  const bellWork = prepared.filter(p => !closes(classes.find(c => c.id === p.id)!, p.day) && bell.some(b => b.day === p.day && b.classes.some(c => c.id === p.id && c.apply))).map(p => ({ day: p.day, name: p.name, opened: p.opened }))
  // A makeup of one class that was planned for a day that becomes Off: it stays on the list of what the class needs and gets a new day there.
  if (await makeupsReady(q)) for (const m of await q.query<{ c: string; name: string; day: string; label: string }>(`select c.id::text as c, c.name, m.planned_for::text as day, e.label from pacing_class_makeups m join classrooms c on c.id = m.classroom_id join pacing_entries e on e.id = m.entry_id
      where m.classroom_id = any($1::uuid[]) and m.planned_for = any($2::date[]) and m.removed_at is null and e.status = 'planned' order by m.planned_for, c.name`, [classes.map(c => c.id), changedDays]))
    if (closes(classes.find(c => c.id === m.c)!, m.day)) warnings.push(`${m.name}: its makeup of “${m.label}” on ${m.day} loses its day. Choose a new day on the Curriculum Pacing Calendar.`)
  const takenBack = work.map(w => ({ day: w.day, name: w.name, lesson: w.lesson, approved: w.approved, sessionId: w.sessionId }))
  // Work kept from an earlier closure of a day that opens again: it returns when the same lesson is planned there.
  const returning = (await keptWork(q, classes, touched, id => newDate.get(id))).filter(k => { const c = classes.find(c => c.id === k.classroomId)!; return inScope(k.day, c) && !closes(c, k.day) })
  for (const g of [...differing].sort()) warnings.push(`The ${g} grade classes do not have the same lesson plan. The lessons of each class move separately.`)

  // Semesters.
  const ownedSemesters = await q.query<Semester>(`select id::text, name, starts_on::text as start, ends_on::text as end from academic_semesters where owner_id = $1`, [user.id])
  for (const s of semesterChanges) if (s.id && !ownedSemesters.some(o => o.id === s.id)) throw new GameError('Semester not found')

  const byDay = (l: CalendarException[], d: string) => l.some(e => e.day === d)
  const summary = {
    added: changedDays.filter(d => !byDay(before, d) && byDay(after, d)).length,
    changed: changedDays.filter(d => byDay(before, d) && byDay(after, d)).length,
    removed: changedDays.filter(d => !byDay(after, d)).length,
    warnings: [...warnings, ...bell.flatMap(b => b.classes.map(c => c.warning).filter(Boolean)) as string[]],
  }
  const digest = createHash('sha256').update(JSON.stringify([user.id, today, before, after, semesterChanges, ownedSemesters, pacing.map(p => [p.quarterId, p.start, p.end, p.daysOff, p.classDaysOff, p.token]), bell, year, takenBack, returning])).digest('hex')

  const tooEarly: { name: string; tooEarly: number; closed: number }[] = [] // approved student times that no longer fit the new opening
  const reopened: Reopened[] = []
  if (apply) {
    if (token !== digest) throw new GameError('The calendar or lesson plans changed since your preview. Preview again before saving.')
    // Settings: only the ones that differ are written; the earlier version stays as history.
    const live = (list: CalendarException[], e: CalendarException) => sameException(at(list, e.day, e), e)
    const table = (e: CalendarException) => (scopeKey(e) || e.kind === 'normal' ? 'academic_day_overrides' : 'academic_calendar_exceptions')
    for (const e of before.filter(e => !live(after, e))) await q.query(`update ${table(e)} set removed_at = now(), updated_at = now() where owner_id = $1 and day = $2 and removed_at is null${table(e) === 'academic_day_overrides' ? " and coalesce(grade, '') = $3 and coalesce(classroom_id::text, '') = $4" : ''}`, [user.id, e.day, ...(table(e) === 'academic_day_overrides' ? [e.grade ?? '', e.classroomId ?? ''] : [])])
    for (const e of after.filter(e => !live(before, e))) {
      if (table(e) === 'academic_day_overrides') await q.query(`insert into academic_day_overrides(owner_id, day, kind, label, custom_type, created_by, grade, classroom_id) values ($1,$2,$3,$4,$5,$1,$6,$7)`, [user.id, e.day, e.kind, e.label, e.customType, e.grade ?? null, e.classroomId ?? null])
      else await q.query(`insert into academic_calendar_exceptions(owner_id, day, kind, label, custom_type, created_by) values ($1,$2,$3,$4,$5,$1)`, [user.id, e.day, e.kind, e.label, e.customType])
    }
    // Taken back before the lessons move, so they move like lessons that were never prepared.
    for (const c of classes) await closePreparedDays(q, user, [c], work.filter(w => w.classroomId === c.id).map(w => w.day))
    for (const p of pacing) {
      if (p.plans > 0) await editQuarterCalendar(q, user, { id: p.quarterId, start: p.start, end: p.end, daysOff: p.daysOff, classDaysOff: p.classDaysOff, separately: true, released, apply: true, token: p.token! })
      else await q.query(`update curriculum_quarters set starts_on = $2, ends_on = $3, days_off = $4::jsonb, updated_at = now() where id = $1 and owner_id = $5`, [p.quarterId, p.start, p.end, JSON.stringify(p.daysOff), user.id])
    }
    for (const b of bell) {
      const kinds = new Map<string, string[]>()
      for (const c of b.classes.filter(c => c.apply && c.bellKind)) kinds.set(c.bellKind!, [...(kinds.get(c.bellKind!) ?? []), c.id])
      for (const [kind, ids] of kinds) {
        const saved = await setSchoolDay(q, user, ids, b.day, kind as 'none')
        tooEarly.push(...saved.filter(r => r.tooEarly)); reopened.push(...saved.flatMap(r => r.reopened ? [r.reopened] : []))
      }
      for (const c of b.classes.filter(c => c.apply && c.custom)) {
        const cfg = scheduleInput.parse(await classSchedule(q, { id: c.id, name: c.name, campaign_grade: '', period: null }))
        const next = scheduleInput.parse({ ...cfg, overrides: { ...cfg.overrides, [b.day]: c.custom } })
        await q.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3) on conflict(classroom_id) do update set config=excluded.config,updated_by=excluded.updated_by,updated_at=now()', [c.id, JSON.stringify(next), user.id])
        reopened.push(...await reopenPreparedDays(q, user, classes.filter(k => k.id === c.id), [b.day]))
        await moveUnopenedSession(q, user, c.id, next, b.day)
        const [session] = await q.query('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [c.id, b.day]), n = session ? await approvedTooEarly(q, session.id) : null
        if (n?.tooEarly) tooEarly.push({ name: c.name, ...n })
        await audit(q, user.id, 'bell.school-day', 'classroom', c.id, { day: b.day, kind: 'custom', type: c.custom })
      }
    }
    // Classes without bell times (6th grade), and days whose bell setting did not need a change.
    for (const day of touched) reopened.push(...await reopenPreparedDays(q, user, classes.filter(c => inScope(day, c) && !closes(c, day) && !reopened.some(r => r.classroomId === c.id && r.day === day)), [day]))
    for (const s of semesterChanges) {
      if (s.remove) await q.query(`delete from academic_semesters where id = $1 and owner_id = $2`, [s.id, user.id])
      else if (s.id) await q.query(`update academic_semesters set name = $3, starts_on = $4, ends_on = $5, updated_at = now() where id = $1 and owner_id = $2`, [s.id, user.id, s.name, s.start, s.end])
      else await q.query(`insert into academic_semesters(owner_id, name, starts_on, ends_on) values ($1,$2,$3,$4)`, [user.id, s.name, s.start, s.end])
    }
    if (year?.changes.length) await saveSchoolYear(q, user, year)
    await audit(q, user.id, 'calendar.exceptions', 'app_user', user.id, { ...summary, days: changedDays, quarters: pacing.map(p => p.quarterId), semesters: semesterChanges.length, ...(year?.changes.length ? { schoolYear: year.name, schoolYearChanges: year.changes } : {}) })
    await confirmUnopened(q, held)
  }
  return { token: digest, today, summary, pacing, bell, semesters: semesterChanges.length, tooEarly, needs, bellWork, takenBack, returning, reopened, schoolYear: year ? { name: year.name, changes: year.changes } : null }
}
