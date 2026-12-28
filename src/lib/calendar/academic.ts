// Classroom experience Phase C · academic calendar (server). One teacher-owned record of calendar exceptions that drives the
// existing systems through their existing services, after a preview:
//   - closures   → curriculum quarter days off via editQuarterCalendar (remaining lessons move to the next instructional
//                  day; published/completed lessons, past days and days with Bell Work are protected) and the class bell
//                  schedule's "No school";
//   - modified   → bell schedule only (Wednesday, two-hour delay, a custom bell type). Lessons stay on that day.
// Past dates are history and never change. Today comes from the school timezone (America/Indiana/Indianapolis).
import { createHash } from 'node:crypto'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { audit, GameError } from '../game/engine.ts'
import { schoolDate } from '../season/calendar.ts'
import { editQuarterCalendar } from '../curriculum/quarter-calendar.ts'
import { approvedTooEarly, classSchedule, confirmUnopened, holdPreparedDays, moveUnopenedSession, setSchoolDay, withDayKind } from '../bell-work/school-day.ts'
import { scheduleInput } from '../bell-work/schedule.ts'
import {
  KIND_LABEL, applyChanges, bellKindFor, instructionalDays, isClosure, nextDaysOff, sameException, validDay, validateChanges,
  type CalendarException, type ExceptionChange,
} from './academic-model.ts'

type Semester = { id: string; name: string; start: string; end: string }
type SemesterChange = { id?: string | null; name: string; start: string; end: string; remove?: boolean }
type QuarterDates = { id: string; start: string; end: string }
export type CalendarInput = { changes?: unknown; semesters?: unknown; quarters?: unknown }

const staff = (u: SessionUser) => { if (u.role !== 'teacher' && u.role !== 'admin') throw new GameError('Staff only', 403) }

export async function academicCalendarReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.academic_calendar_exceptions') is not null as ok`)
  return Boolean(r?.ok)
}

async function liveExceptions(q: Queryable, ownerId: string): Promise<CalendarException[]> {
  const rows = await q.query<{ day: string; kind: string; label: string; custom_type: string | null }>(
    `select day::text, kind, label, custom_type from academic_calendar_exceptions where owner_id = $1 and removed_at is null order by day`, [ownerId])
  return rows.map(r => ({ day: r.day, kind: r.kind as CalendarException['kind'], label: r.label, customType: r.custom_type }))
}

async function ownClasses(q: Queryable, user: SessionUser) {
  return q.query<{ id: string; name: string; campaign_grade: string; period: string | null }>(
    `select id::text, name, campaign_grade, period from classrooms where active and teacher_id = $1 order by campaign_grade desc, period`, [user.id])
}

/** Everything the calendar page shows. */
export async function academicCalendar(q: Queryable, user: SessionUser) {
  staff(user)
  if (!(await academicCalendarReady(q))) return null
  const exceptions = await liveExceptions(q, user.id)
  const history = await q.query<{ day: string; kind: string; label: string; removed_at: string; created_at: string }>(
    `select day::text, kind, label, removed_at::text, created_at::text from academic_calendar_exceptions
      where owner_id = $1 and removed_at is not null order by removed_at desc limit 40`, [user.id])
  const semesters = await q.query<Semester>(`select id::text, name, starts_on::text as start, ends_on::text as end from academic_semesters where owner_id = $1 order by starts_on`, [user.id])
  const quarters = await q.query<{ id: string; name: string; start: string; end: string; days_off: string[]; plans: number }>(
    `select cq.id::text, cq.name, cq.starts_on::text as start, cq.ends_on::text as end, cq.days_off,
       (select count(*)::int from pacing_plans p where p.quarter_id = cq.id) as plans
     from curriculum_quarters cq where cq.owner_id = $1 order by cq.starts_on`, [user.id])
  const classes = await ownClasses(q, user)
  const bellTypes: Record<string, string[]> = {}
  for (const c of classes) { const s = await classSchedule(q, c); bellTypes[c.id] = s ? Object.keys(scheduleInput.parse(s).types) : [] }
  return { today: schoolDate(new Date()), exceptions, history, semesters, quarters: quarters.map(x => ({ ...x, daysOff: x.days_off ?? [] })), classes, bellTypes }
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
  if (apply) await q.query(`select pg_advisory_xact_lock(hashtextextended('academic-calendar:' || $1, 0))`, [user.id])

  const before = await liveExceptions(q, user.id)
  const after = applyChanges(before, changes)
  const byBefore = new Map(before.map(e => [e.day, e])), byAfter = new Map(after.map(e => [e.day, e]))
  const changedDays = [...new Set(changes.map(c => c.day))].filter(d => !sameException(byBefore.get(d), byAfter.get(d))).sort()

  // Pacing: every owned quarter that is not archived and whose days off or dates change.
  const quarters = await q.query<{ id: string; name: string; start: string; end: string; days_off: string[]; plans: number }>(
    `select cq.id::text, cq.name, cq.starts_on::text as start, cq.ends_on::text as end, cq.days_off,
       (select count(*)::int from pacing_plans p where p.quarter_id = cq.id) as plans
     from curriculum_quarters cq where cq.owner_id = $1 and cq.ends_on >= $2::date order by cq.starts_on`, [user.id, today])
  for (const d of quarterDates) if (!quarters.some(x => x.id === d.id)) throw new GameError('Quarter not found, or it is archived.')
  const pacing: { quarterId: string; name: string; start: string; end: string; daysBefore: number; daysAfter: number; token: string | null; daysOff: string[]; plans: number;
    classes: { name: string; grade: string; overflow: number; changes: { label: string; before: string | null; after: string | null }[] }[] }[] = []
  for (const qr of quarters) {
    const dates = quarterDates.find(d => d.id === qr.id) ?? { id: qr.id, start: qr.start, end: qr.end }
    const oldOff = (qr.days_off ?? []) as string[]
    const daysOff = nextDaysOff(oldOff, before, after, dates.start, dates.end)
    if (dates.start === qr.start && dates.end === qr.end && JSON.stringify(daysOff) === JSON.stringify([...oldOff].sort())) continue
    const row = { quarterId: qr.id, name: qr.name, start: dates.start, end: dates.end, daysOff, plans: qr.plans,
      daysBefore: instructionalDays(qr.start, qr.end, [], oldOff).length, daysAfter: instructionalDays(dates.start, dates.end, [], daysOff).length, token: null as string | null, classes: [] as typeof pacing[number]['classes'] }
    if (qr.plans > 0) {
      const p = await editQuarterCalendar(q, user, { id: qr.id, start: dates.start, end: dates.end, daysOff, apply: false })
      row.token = p.token
      row.classes = p.results.map(r => ({ name: r.name, grade: r.grade, overflow: r.overflow, changes: r.changes.map(c => ({ label: c.label, before: c.before, after: c.after })) }))
    } else {
      if (dates.start !== qr.start && qr.start < today) throw new GameError('The start date cannot be moved into or out of teaching history.')
    }
    pacing.push(row)
  }

  // Bell schedules: each own class, each changed day.
  const classes = await ownClasses(q, user)
  const [bt] = await q.query<{ ok: boolean }>(`select to_regclass('public.bell_sessions') is not null as ok`)
  const hasBell = Boolean(bt?.ok)
  const bell: { day: string; kind: string; classes: { id: string; name: string; effect: string; warning: string | null; apply: boolean; custom: string | null; bellKind: string | null }[] }[] = []
  for (const day of changedDays) {
    const e = byAfter.get(day), wanted = bellKindFor(e)
    const rows = []
    for (const c of classes) {
      const cfg = await classSchedule(q, c)
      if (e && isClosure(e.kind)) {
        const [s] = hasBell ? await q.query(`select 1 from bell_sessions where classroom_id = $1 and instructional_date = $2 limit 1`, [c.id, day]) : []
        if (s) throw new GameError(`${c.name} already has Bell Work on ${day}. That day is teaching history and cannot be closed.`)
      }
      if (!cfg) { rows.push({ id: c.id, name: c.name, effect: 'No bell times (6th grade)', warning: null, apply: false, custom: null, bellKind: null }); continue }
      if ('custom' in wanted) {
        const ok = Boolean(scheduleInput.parse(cfg).types[wanted.custom])
        rows.push({ id: c.id, name: c.name, effect: ok ? `Bell times: ${wanted.custom}` : 'Normal bell times', warning: ok ? null : `${c.name} has no “${wanted.custom}” bell times. It keeps its normal schedule.`, apply: ok, custom: ok ? wanted.custom : null, bellKind: null })
        continue
      }
      try {
        withDayKind(cfg, day, wanted.kind)
        rows.push({ id: c.id, name: c.name, effect: wanted.kind === 'none' ? 'No school' : wanted.kind === 'automatic' ? 'Automatic schedule' : wanted.kind === 'delay' ? 'Two-hour delay bell times' : 'Wednesday bell times', warning: null, apply: true, custom: null, bellKind: wanted.kind })
      } catch (err) {
        rows.push({ id: c.id, name: c.name, effect: 'Normal bell times', warning: `${c.name}: ${(err as Error).message}. It keeps its normal schedule.`, apply: false, custom: null, bellKind: null })
      }
    }
    bell.push({ day, kind: e ? KIND_LABEL[e.kind] : 'Exception removed', classes: rows })
  }

  // Semesters.
  const ownedSemesters = await q.query<Semester>(`select id::text, name, starts_on::text as start, ends_on::text as end from academic_semesters where owner_id = $1`, [user.id])
  for (const s of semesterChanges) if (s.id && !ownedSemesters.some(o => o.id === s.id)) throw new GameError('Semester not found')

  const summary = {
    added: changedDays.filter(d => !byBefore.has(d) && byAfter.has(d)).length,
    changed: changedDays.filter(d => byBefore.has(d) && byAfter.has(d)).length,
    removed: changedDays.filter(d => byBefore.has(d) && !byAfter.has(d)).length,
    warnings: bell.flatMap(b => b.classes.map(c => c.warning).filter(Boolean)) as string[],
  }
  const digest = createHash('sha256').update(JSON.stringify([user.id, today, before, after, semesterChanges, ownedSemesters, pacing.map(p => [p.quarterId, p.start, p.end, p.daysOff, p.token]), bell])).digest('hex')

  const tooEarly: { name: string; tooEarly: number; closed: number }[] = [] // approved student times that no longer fit the new opening
  if (apply) {
    if (token !== digest) throw new GameError('The calendar or lesson plans changed since your preview. Preview again before saving.')
    for (const day of changedDays) {
      await q.query(`update academic_calendar_exceptions set removed_at = now(), updated_at = now() where owner_id = $1 and day = $2 and removed_at is null`, [user.id, day])
      const e = byAfter.get(day)
      if (e) await q.query(`insert into academic_calendar_exceptions(owner_id, day, kind, label, custom_type, created_by) values ($1,$2,$3,$4,$5,$1)`, [user.id, day, e.kind, e.label, e.customType])
    }
    for (const p of pacing) {
      if (p.plans > 0) await editQuarterCalendar(q, user, { id: p.quarterId, start: p.start, end: p.end, daysOff: p.daysOff, apply: true, token: p.token! })
      else await q.query(`update curriculum_quarters set starts_on = $2, ends_on = $3, days_off = $4::jsonb, updated_at = now() where id = $1 and owner_id = $5`, [p.quarterId, p.start, p.end, JSON.stringify(p.daysOff), user.id])
    }
    // All days and classes are held before the first one moves (school-day.ts), and checked again as the last step.
    const held = bell.length && hasBell ? await holdPreparedDays(q, bell.flatMap(b => b.classes.filter(c => c.apply).map(c => c.id)), changedDays) : []
    // The preview looked for Bell Work on a closed day before these locks. Bell Work prepared while this save waited counts too.
    const closed = changedDays.filter(d => { const e = byAfter.get(d); return e && isClosure(e.kind) })
    const [taught] = held.length && closed.length ? await q.query(`select c.name, s.instructional_date::text as day from bell_sessions s join classrooms c on c.id = s.classroom_id where s.id = any($1::uuid[]) and s.instructional_date = any($2::date[]) limit 1`, [held.map(s => s.id), closed]) : []
    if (taught) throw new GameError(`${taught.name} already has Bell Work on ${taught.day}. That day is teaching history and cannot be closed.`)
    for (const b of bell) {
      const kinds = new Map<string, string[]>()
      for (const c of b.classes.filter(c => c.apply && c.bellKind)) kinds.set(c.bellKind!, [...(kinds.get(c.bellKind!) ?? []), c.id])
      for (const [kind, ids] of kinds) tooEarly.push(...(await setSchoolDay(q, user, ids, b.day, kind as 'none')).filter(r => r.tooEarly))
      for (const c of b.classes.filter(c => c.apply && c.custom)) {
        const cfg = scheduleInput.parse(await classSchedule(q, { id: c.id, name: c.name, campaign_grade: '', period: null }))
        const next = scheduleInput.parse({ ...cfg, overrides: { ...cfg.overrides, [b.day]: c.custom } })
        await q.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3) on conflict(classroom_id) do update set config=excluded.config,updated_by=excluded.updated_by,updated_at=now()', [c.id, JSON.stringify(next), user.id])
        await moveUnopenedSession(q, user, c.id, next, b.day)
        const [session] = await q.query('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [c.id, b.day]), n = session ? await approvedTooEarly(q, session.id) : null
        if (n?.tooEarly) tooEarly.push({ name: c.name, ...n })
        await audit(q, user.id, 'bell.school-day', 'classroom', c.id, { day: b.day, kind: 'custom', type: c.custom })
      }
    }
    for (const s of semesterChanges) {
      if (s.remove) await q.query(`delete from academic_semesters where id = $1 and owner_id = $2`, [s.id, user.id])
      else if (s.id) await q.query(`update academic_semesters set name = $3, starts_on = $4, ends_on = $5, updated_at = now() where id = $1 and owner_id = $2`, [s.id, user.id, s.name, s.start, s.end])
      else await q.query(`insert into academic_semesters(owner_id, name, starts_on, ends_on) values ($1,$2,$3,$4)`, [user.id, s.name, s.start, s.end])
    }
    await audit(q, user.id, 'calendar.exceptions', 'app_user', user.id, { ...summary, days: changedDays, quarters: pacing.map(p => p.quarterId), semesters: semesterChanges.length })
    await confirmUnopened(q, held)
  }
  return { token: digest, today, summary, pacing, bell, semesters: semesterChanges.length, tooEarly }
}
