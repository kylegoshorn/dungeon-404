// Reads the evidence for rules.ts from the existing tables. Read-only: nothing here writes. One round of queries for a whole
// class, never one per badge.
import type { Queryable, Row } from '../db.ts'
import { DEFAULT_OWNED } from '../game/engine.ts'
import { punctualitySql } from '../bell-work/punctuality.ts'
import { classSchedule } from '../bell-work/school-day.ts'
import { SCHOOL_ZONE, schoolDate, type Calendar } from '../season/calendar.ts'
import { addDays, CLOSURE_KINDS } from '../calendar/academic-model.ts'
import { CANCELLED_CHECKS } from '../cfu/cancel.ts'
import { adventureWeeks, mondayOf } from './weeks.ts'
import { REASONS, type Evidence, type Grade, type Mark, type Quarter, type Typing } from './rules.ts'

const has = async (q: Queryable, table: string) => !!(await q.query<{ ok: boolean }>('select to_regclass($1) is not null as ok', [`public.${table}`]))[0]?.ok
/** School date of a timestamp column. The column names are fixed text in this file, never input. */
const day = (column: string) => `(${column} at time zone '${SCHOOL_ZONE}')::date::text`

/** Spaces, line breaks and characters nobody can see. An answer made only of these is no answer. */
const INVISIBLE = '[\\s\\u0085\\u00a0\\u00ad\\u034f\\u061c\\u115f\\u1160\\u1680\\u17b4\\u17b5\\u180b-\\u180f\\u2000-\\u200f\\u2028-\\u202f\\u205f-\\u206f\\u2800\\u3000\\u3164\\ufe00-\\ufe0f\\ufeff\\uffa0]'
/** The same rule for text that is already in the application. */
export const isBlankAnswer = (text: string) => text.replace(new RegExp(INVISIBLE, 'gu'), '') === ''

export type Room = { id: string; name: string; grade: Grade; period: string | null; teacher: string; active: boolean }
export async function readRoom(q: Queryable, classroomId: string): Promise<Room | null> {
  const [c] = await q.query<Room>('select id, name, campaign_grade as grade, period::text as period, teacher_id as teacher, active from classrooms where id = $1', [classroomId])
  return c ?? null
}
export type SeasonInfo = { id: string; name: string; startsOn: string | null; endsOn: string | null; createdAt: string; active: boolean }
export async function readSeasons(q: Queryable, limit = 200): Promise<SeasonInfo[]> {
  return (await q.query(`select id, name, starts_on::text as starts, ends_on::text as ends, created_at, status = 'active' as active from seasons order by created_at desc, id limit $1`, [limit]))
    .map(s => ({ id: s.id, name: s.name, startsOn: s.starts, endsOn: s.ends, createdAt: new Date(s.created_at).toISOString(), active: s.active }))
}

/** After the last class day the teacher has two weeks to confirm typing, excuse and correct. Then the quarter is settled. */
export const WRAP_UP_DAYS = 14
export const settledFrom = (endsOn: string) => addDays(endsOn, WRAP_UP_DAYS + 1)

/**
 * Class days of the quarter for one class, without holidays, closures and days set to "No school". One week = one calendar week
 * with class. `through` is the last day that is completely over; `today` is the school date the question is asked on.
 */
export async function readQuarter(q: Queryable, season: SeasonInfo, r: Room, through: string, today = through, past = false): Promise<Quarter> {
  if (!season.startsOn || !season.endsOn || season.startsOn > season.endsOn) return { id: season.id, days: [], through, today }
  const closed = new Set<string>(), add = (list: unknown) => { if (Array.isArray(list)) for (const d of list) if (typeof d === 'string') closed.add(d) }
  if (await has(q, 'season_calendars')) add((await q.query<{ config: Calendar }>('select config from season_calendars where season_id = $1 and grade = $2', [season.id, r.grade]))[0]?.config.holidays)
  if (await has(q, 'academic_calendar_exceptions')) add((await q.query('select day::text as day from academic_calendar_exceptions where owner_id = $1 and removed_at is null and kind = any($2::text[])', [r.teacher, [...CLOSURE_KINDS]])).map(x => x.day))
  if (await has(q, 'pacing_plans')) add((await q.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id = p.quarter_id where p.classroom_id = $1', [r.id]))[0]?.days_off)
  // The plan of the class has moved on to the running quarter. The days off of an earlier one are still in its curriculum quarter.
  if (past && await has(q, 'curriculum_quarters')) for (const x of await q.query('select days_off from curriculum_quarters where owner_id = $1 and starts_on <= $3::date and ends_on >= $2::date', [r.teacher, season.startsOn, season.endsOn])) add(x.days_off)
  if (await has(q, 'classroom_schedules')) {
    const s = await classSchedule(q, { id: r.id, name: r.name, campaign_grade: r.grade, period: r.period })
    add(s?.holidays); add(Object.entries(s?.overrides ?? {}).filter(([, type]) => type === null).map(([d]) => d))
  }
  const valid = [...closed].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)))
  return {
    id: season.id, days: adventureWeeks({ start: season.startsOn, end: season.endsOn, closed: valid }).flatMap(w => w.days.map(date => ({ date, week: w.number }))), through, today,
    ...(today >= settledFrom(season.endsOn) ? { final: true } : {}),
  }
}

/** Weekly typing the teacher confirmed (typing.ts). Kept in the audit history: it never touches XP, objectives, floors or bosses. */
export const TYPING_CONFIRM = 'typing.confirm'
type Confirmed = { season: string; monday: string; status: 'complete' | 'missed' | 'excused'; on: string }
async function typingRecords(q: Queryable, ids: string[], until: string): Promise<Map<string, Confirmed[]>> {
  const out = new Map<string, Confirmed[]>(), latest = new Map<string, Confirmed & { student: string }>()
  for (const x of await q.query(`select s.key as student, s.value as status, a.metadata->>'season' as season, a.metadata->>'week' as monday, ${day('a.created_at')} as "on"
      from audit_log a cross join lateral jsonb_each_text(a.metadata->'students') s where a.action = $2 and s.key = any($1::text[]) order by a.id`, [ids, TYPING_CONFIRM]))
    if (x.on <= until) latest.set(`${x.student} ${x.season} ${x.monday}`, x as never) // a later confirmation of the same week replaces the earlier one
  for (const x of latest.values()) out.set(x.student, [...(out.get(x.student) ?? []), x])
  return out
}

type Goal = { student_id: string; season: string; grade?: string; floor: number; due: string | null; status: 'complete' | 'excused' | null; verified: string | null; held: boolean }
/** Which class week an objective belongs to: the week of its due date, or of its floor when it has none. A due date in a week without class belongs to the week before. */
function weekFinder(days: Quarter['days']) {
  const mondays = new Map(days.map(d => [mondayOf(d.date), d.week])), first = [...mondays.keys()][0], names = new Map([...mondays].map(([monday, week]) => [week, monday]))
  return {
    weekOf: (due: string | null, floor: number) => { if (!due || !first) return floor; const m = mondayOf(due); return mondays.get(m) ?? (m < first ? 1 : [...mondays].filter(([k]) => k < m).at(-1)?.[1] ?? floor) },
    /** The Monday names a week for good. A floor beyond the last class week keeps its own number. */ identity: (week: number) => names.get(week) ?? `floor ${week}`,
    has: (week: number) => names.has(week), weekAt: (monday: string) => mondays.get(monday) ?? null,
  }
}
/** Class weeks of the other quarters in which students of this class finished typing objectives. Read once for a run, not for every student. */
export async function pastTyping(q: Queryable, r: Room, quarter: { id: string }): Promise<NonNullable<Quarter['past']>> {
  const rows = await q.query<{ season: string; grade: Grade }>(`select distinct o.season_id as season, o.grade from objective_progress p join objectives o on o.id = p.objective_id join students s on s.user_id = p.student_id
    where s.classroom_id = $1 and o.category = 'Typing practice' and not o.optional and p.status = 'complete' and p.verified_by is not null and o.season_id <> $2 order by 1, 2`, [r.id, quarter.id])
  if (!rows.length) return []
  const seasons = new Map((await readSeasons(q)).map(s => [s.id, s])), out: NonNullable<Quarter['past']> = []
  for (const x of rows) { const s = seasons.get(x.season); if (s) out.push({ season: s.id, grade: x.grade, days: (await readQuarter(q, s, { ...r, grade: x.grade }, s.endsOn ?? '', undefined, true)).days }) }
  return out
}

/** Evidence of the given students (all active students of the class when none are named). */
export async function readEvidence(q: Queryable, quarter: Quarter, r: Room, only?: string[]): Promise<Map<string, Evidence>> {
  const people = await q.query(`select s.user_id as id, ${day('s.created_at')} as joined, s.prefs->>'onboarding' as onboarding
    from students s join app_users u on u.id = s.user_id where s.classroom_id = $1 and u.active and ($2::uuid[] is null or s.user_id = any($2::uuid[])) order by s.user_id`, [r.id, only ?? null])
  const ids = people.map(p => p.id as string), out = new Map<string, Evidence>(), today = quarter.today ?? quarter.through
  if (!ids.length) return out
  for (const p of people) out.set(p.id, { grade: r.grade, joined: p.joined, onboarding: p.onboarding, reasons: [], marks: {}, seen: [], bell: [], checks: [], challenges: [], typing: [], lifetime: { bellAnswers: 0, bellOnTime: 0, typing: 0 }, finds: 0, xp: 0 })
  const each = (rows: Row[], put: (e: Evidence, x: Row) => void) => { for (const x of rows) { const e = out.get(x.student_id); if (e) put(e, x) } }
  // Two records of one day: excused wins, then absent. Both leave the day out, which never costs a student anything.
  const mark = (e: Evidence, date: string, m: Mark) => { if (e.marks[date] !== 'excused' && !(m === 'present' && e.marks[date] === 'absent')) e.marks[date] = m }

  // Quick XP: only awards given by a member of staff, for the three approved reasons, that nobody has undone.
  each(await q.query(`select distinct x.student_id, x.reason, ${day('x.created_at')} as date from xp_events x join app_users a on a.id = x.actor_id and a.role in ('teacher','admin')
    where x.student_id = any($1::uuid[]) and x.reason = any($2::text[]) and x.delta > 0 and x.undone_at is null and x.reverses_id is null`, [ids, [...REASONS]]), (e, x) => e.reasons.push({ reason: x.reason, date: x.date }))

  each(await q.query(`select ro.student_id, se.season_id, se.instructional_date::text as date, ro.disposition, ro.technical_problem as technical, ro.makeup_id is not null as makeup,
      case when r.id is null or regexp_replace(r.response, $3, '', 'g') = '' then null else ${punctualitySql('r')} end as answer, a.status as attendance, c.student_id is not null as checked_in,
      exists (select 1 from bell_review_flags f where f.session_id = ro.session_id and f.student_id = ro.student_id and f.resolved_at is null) as flagged,
      exists (select 1 from bell_evaluations v where v.session_id = ro.session_id and v.student_id = ro.student_id and v.points = 0) as zero
    from bell_roster ro join bell_sessions se on se.id = ro.session_id left join bell_responses r on r.session_id = ro.session_id and r.student_id = ro.student_id
      left join bell_attendance a on a.session_id = ro.session_id and a.student_id = ro.student_id left join bell_checkins c on c.session_id = ro.session_id and c.student_id = ro.student_id
    where ro.student_id = any($1::uuid[]) and se.instructional_date <= $2::date`, [ids, quarter.through, INVISIBLE]), (e, x) => {
    if (x.answer && !x.flagged && !x.zero && x.disposition === 'required') { e.lifetime.bellAnswers++; if (x.answer === 'on time') e.lifetime.bellOnTime++ }
    if (x.season_id !== quarter.id) return
    e.bell.push({ date: x.date, required: x.disposition === 'required', answer: x.answer, flagged: x.flagged, zero: x.zero, technical: x.technical, makeup: x.makeup })
    if (x.checked_in) e.seen.push(x.date)
    if (x.disposition === 'excused') mark(e, x.date, 'excused')
    else if (x.attendance === 'absent') mark(e, x.date, 'absent')
    else if (x.attendance === 'present' || x.attendance === 'late arrival') mark(e, x.date, 'present')
  })
  if (await has(q, 'classroom_non_bell_attendance'))
    each(await q.query(`select student_id, instructional_date::text as date, status from classroom_non_bell_attendance where student_id = any($1::uuid[]) and status <> 'unconfirmed'`, [ids]),
      (e, x) => mark(e, x.date, x.status === 'absent' ? 'absent' : 'present'))

  // A lesson check is one question set, or one single question. It counts once it is closed, however many students answered. Only a
  // teacher can take it out, by cancelling it (cfu/cancel.ts). Students who were absent or excused never owe it (rules.ts).
  each(await q.query(`with sets as (
      select coalesce(l.objective_set_id, l.id) as set_id, min(l.created_at) as held_at, count(*)::int as questions, array_agg(l.id) as members
      from live_questions l where l.mode = 'check' and l.correct_choice is not null and l.season_id = $2
        and exists (select 1 from live_roster x where x.question_id = l.id and x.student_id = any($1::uuid[]))
      group by 1 having bool_and(l.status in ('closed','archived')) and coalesce(l.objective_set_id, l.id)::text not in (${CANCELLED_CHECKS}))
    select ro.student_id, ${day('s.held_at')} as date, max(s.questions)::int as questions, count(a.correct)::int as answers, (count(*) filter (where a.correct))::int as correct
    from sets s join live_roster ro on ro.question_id = any(s.members) and ro.student_id = any($1::uuid[]) join live_questions l on l.id = ro.question_id
      left join lateral (select x.correct from live_responses x where x.question_id = l.id and x.student_id = ro.student_id and x.round = l.round order by x.attempt desc limit 1) a on true
    group by ro.student_id, s.set_id, s.held_at order by s.held_at`, [ids, quarter.id]), (e, x) => {
    if (x.date <= quarter.through) e.checks.push({ date: x.date, answered: x.answers > 0, correct: x.correct, questions: x.questions })
  })

  const here = weekFinder(quarter.days), typed = await typingRecords(q, ids, today), goals: Goal[] = []
  each(await q.query(`select u.id as student_id, o.floor_number as floor, o.due_on::text as due, o.category, case when p.verified_by is null then null else p.status end as status, case when p.verified_by is null then null else ${day('p.verified_at')} end as verified,
      exists (select 1 from objective_progress x join students sx on sx.user_id = x.student_id where x.objective_id = o.id and sx.classroom_id = $4 and x.verified_by is not null and (x.verified_at at time zone '${SCHOOL_ZONE}')::date <= $5::date) as held
    from unnest($1::uuid[]) as u(id) cross join objectives o left join objective_progress p on p.objective_id = o.id and p.student_id = u.id
    where o.season_id = $2 and o.grade = $3 and not o.optional and o.category in ('Mini-challenge','Typing practice') order by o.floor_number, o.id`, [ids, quarter.id, r.grade, r.id, today]), (e, x) => {
    if (x.category === 'Mini-challenge') e.challenges.push({ week: here.weekOf(x.due, x.floor), status: x.verified && x.verified > today ? null : x.status, held: x.held })
    else goals.push({ ...x, season: quarter.id } as unknown as Goal)
  })
  // Typing objectives of all other quarters. They were held for the classmates of that time, not for today's class.
  const past = new Map((quarter.past ?? await pastTyping(q, r, quarter)).map(p => [`${p.season} ${p.grade}`, weekFinder(p.days)])), seasons = [...new Set([...past.keys()].map(k => k.split(' ')[0]))]
  if (seasons.length) goals.push(...await q.query<Goal>(`with span as (select s.id, s.created_at as "from", coalesce((select min(n.created_at) from seasons n where n.created_at > s.created_at), 'infinity') as "to" from seasons s where s.id = any($2::uuid[])),
      listed as (select distinct h.student_id, h.classroom_id, x.id as season_id from enrollment_history h join span x on h.started_at < x."to" and coalesce(h.ended_at, 'infinity') > x."from"),
      member as (select * from listed union select s.user_id, s.classroom_id, x.id from students s cross join span x where not exists (select 1 from listed l where l.student_id = s.user_id and l.season_id = x.id)),
      done as (select p.objective_id, p.student_id, p.status, ${day('p.verified_at')} as verified, o.season_id, o.grade from objective_progress p join objectives o on o.id = p.objective_id and o.season_id = any($2::uuid[]) and o.category = 'Typing practice' and not o.optional
        where p.verified_by is not null and (p.verified_at at time zone '${SCHOOL_ZONE}')::date <= $3::date),
      held as (select distinct x.objective_id, m.classroom_id from done x join member m on m.student_id = x.student_id and m.season_id = x.season_id)
    select u.id as student_id, o.season_id as season, o.grade, o.floor_number as floor, o.due_on::text as due, d.status, d.verified,
      d.status is not null or exists (select 1 from held h join member m on m.classroom_id = h.classroom_id where h.objective_id = o.id and m.student_id = u.id and m.season_id = o.season_id) as held
    from unnest($1::uuid[]) as u(id) join objectives o on o.season_id = any($2::uuid[]) and o.category = 'Typing practice' and not o.optional left join done d on d.objective_id = o.id and d.student_id = u.id
    where exists (select 1 from done x where x.student_id = u.id and x.status = 'complete' and x.season_id = o.season_id and x.grade = o.grade) order by o.floor_number, o.id`, [ids, seasons, today]))
  for (const [id, e] of out) {
    // One entry for each quarter and class week. Every quarter is read the same way, so a week means the same before and after the
    // next quarter begins, and the same week recorded in both places is one week.
    const byWeek = new Map<string, { season: string; week: number | null; status: Typing['status']; confirmedOn: string }>(), list = new Map<string, Goal[]>()
    for (const g of goals) if (g.student_id === id && g.held) {
      const f = g.season === quarter.id ? here : past.get(`${g.season} ${g.grade}`), week = f?.weekOf(g.due, g.floor) ?? g.floor, key = `${g.season} ${f?.identity(week) ?? `floor ${week}`}`
      list.set(key, [...(list.get(key) ?? []), g]); byWeek.set(key, { season: g.season, week: f?.has(week) ? week : null, status: 'missed', confirmedOn: today })
    }
    for (const [key, all] of list) {
      const mine = all.filter(g => g.status !== 'excused')
      Object.assign(byWeek.get(key)!, { status: !mine.length ? 'excused' : mine.every(g => g.status === 'complete') ? 'complete' : 'missed', confirmedOn: all.map(g => g.verified ?? '').sort().at(-1) || today })
    }
    // The weekly confirmation is the newer and clearer record, also when it corrects a week to missed or excused.
    for (const t of typed.get(id) ?? []) byWeek.set(`${t.season} ${t.monday}`, { season: t.season, week: t.season === quarter.id ? here.weekAt(t.monday) : null, status: t.status, confirmedOn: t.on })
    const all = [...byWeek.values()]
    e.typing = all.flatMap(t => (t.season === quarter.id && t.week ? [{ week: t.week, status: t.status, confirmedOn: t.confirmedOn }] : [])).sort((a, b) => a.week - b.week)
    e.lifetime.typing = all.filter(t => t.status === 'complete').length
  }

  // XP and new finds belong to a quarter from the moment it was started until the next one was started.
  const span = `select s.created_at as "from", coalesce((select min(n.created_at) from seasons n where n.created_at > s.created_at), 'infinity') as "to" from seasons s where s.id = $2`
  each(await q.query(`with span as (${span}) select x.student_id, sum(x.delta)::int as n from xp_events x, span where x.student_id = any($1::uuid[]) and x.created_at >= span."from" and x.created_at < span."to" group by 1`, [ids, quarter.id]), (e, x) => { e.xp = Math.max(0, x.n) })
  each(await q.query(`with span as (${span}) select i.student_id, count(*)::int as n from inventory i, span where i.student_id = any($1::uuid[]) and i.first_acquired_at >= span."from" and i.first_acquired_at < span."to"
      and i.source not like 'achievement:%' and i.content_id <> all($3::text[]) group by 1`, [ids, quarter.id, [...DEFAULT_OWNED]]), (e, x) => { e.finds = x.n })
  // Any answer in a lesson check or any XP from the teacher shows that the student was there.
  each(await q.query(`with span as (${span}) select distinct x.student_id, ${day('x.created_at')} as date from xp_events x join app_users a on a.id = x.actor_id and a.role in ('teacher','admin'), span
    where x.student_id = any($1::uuid[]) and x.delta > 0 and x.undone_at is null and x.created_at >= span."from" and x.created_at < span."to" and x.category <> all('{weekly_import,seed}'::text[])`, [ids, quarter.id]), (e, x) => e.seen.push(x.date))
  return out
}
export { schoolDate }
