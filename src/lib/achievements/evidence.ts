// Reads the evidence for rules.ts from the existing tables. Read-only: nothing here writes. One round of queries for a whole
// class, never one per badge.
import type { Queryable, Row } from '../db.ts'
import { DEFAULT_OWNED } from '../game/engine.ts'
import { punctualitySql } from '../bell-work/punctuality.ts'
import { classSchedule } from '../bell-work/school-day.ts'
import { SCHOOL_ZONE, schoolDate, type Calendar } from '../season/calendar.ts'
import { addDays, CLOSURE_KINDS } from '../calendar/academic-model.ts'
import { adventureWeeks, mondayOf } from './weeks.ts'
import { REASONS, type Evidence, type Grade, type Mark, type Quarter } from './rules.ts'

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
export async function readQuarter(q: Queryable, season: SeasonInfo, r: Room, through: string, today = through): Promise<Quarter> {
  if (!season.startsOn || !season.endsOn || season.startsOn > season.endsOn) return { id: season.id, days: [], through, today }
  const closed = new Set<string>(), add = (list: unknown) => { if (Array.isArray(list)) for (const d of list) if (typeof d === 'string') closed.add(d) }
  if (await has(q, 'season_calendars')) add((await q.query<{ config: Calendar }>('select config from season_calendars where season_id = $1 and grade = $2', [season.id, r.grade]))[0]?.config.holidays)
  if (await has(q, 'academic_calendar_exceptions')) add((await q.query('select day::text as day from academic_calendar_exceptions where owner_id = $1 and removed_at is null and kind = any($2::text[])', [r.teacher, [...CLOSURE_KINDS]])).map(x => x.day))
  if (await has(q, 'pacing_plans')) add((await q.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id = p.quarter_id where p.classroom_id = $1', [r.id]))[0]?.days_off)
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

  // A lesson check is one question set, or one single question. It counts once it is closed. A check that fewer than a third of
  // the class answered was a mistake or was cancelled, so it is not held against anyone.
  each(await q.query(`with sets as (
      select coalesce(l.objective_set_id, l.id) as set_id, l.season_id, min(l.created_at) as held_at, count(*)::int as questions, array_agg(l.id) as members
      from live_questions l where l.mode = 'check' and l.correct_choice is not null and l.season_id = $2
        and exists (select 1 from live_roster x where x.question_id = l.id and x.student_id = any($1::uuid[]))
      group by 1, 2 having bool_and(l.status in ('closed','archived'))),
    real as (select s.*, (select count(distinct ro.student_id) from live_roster ro where ro.question_id = any(s.members)) as roster,
        (select count(distinct a.student_id) from live_responses a where a.question_id = any(s.members)) as answered from sets s)
    select ro.student_id, ${day('s.held_at')} as date, max(s.questions)::int as questions, count(a.correct)::int as answers, (count(*) filter (where a.correct))::int as correct
    from real s join live_roster ro on ro.question_id = any(s.members) and ro.student_id = any($1::uuid[]) join live_questions l on l.id = ro.question_id
      left join lateral (select x.correct from live_responses x where x.question_id = l.id and x.student_id = ro.student_id and x.round = l.round order by x.attempt desc limit 1) a on true
    where s.answered * 3 >= s.roster group by ro.student_id, s.set_id, s.held_at order by s.held_at`, [ids, quarter.id]), (e, x) => {
    if (x.date <= quarter.through) e.checks.push({ date: x.date, answered: x.answers > 0, correct: x.correct, questions: x.questions })
  })

  // Objectives belong to the week of their due date, or to the week of their floor when they have none.
  const mondays = new Map(quarter.days.map(d => [mondayOf(d.date), d.week])), last = Math.max(0, ...quarter.days.map(d => d.week))
  const weekOf = (due: string | null, floor: number) => { if (!due) return floor; const m = mondayOf(due); return mondays.get(m) ?? (last && m < [...mondays.keys()][0] ? 1 : [...mondays].filter(([k]) => k < m).at(-1)?.[1] ?? floor) }
  const typed = await typingRecords(q, ids, today)
  for (const [id, list] of typed) for (const t of list) { const week = mondays.get(t.monday); if (t.season === quarter.id && week) out.get(id)!.typing.push({ week, status: t.status, confirmedOn: t.on }) }
  const goals = new Map<string, Map<number, Row[]>>() // typing objectives a teacher verified on the Objectives page
  each(await q.query(`select u.id as student_id, o.floor_number as floor, o.due_on::text as due, o.category, case when p.verified_by is null then null else p.status end as status, case when p.verified_by is null then null else ${day('p.verified_at')} end as verified,
      exists (select 1 from objective_progress x join students sx on sx.user_id = x.student_id where x.objective_id = o.id and sx.classroom_id = $4 and x.verified_by is not null and (x.verified_at at time zone '${SCHOOL_ZONE}')::date <= $5::date) as held
    from unnest($1::uuid[]) as u(id) cross join objectives o left join objective_progress p on p.objective_id = o.id and p.student_id = u.id
    where o.season_id = $2 and o.grade = $3 and not o.optional and o.category in ('Mini-challenge','Typing practice') order by o.floor_number, o.id`, [ids, quarter.id, r.grade, r.id, today]), (e, x) => {
    const week = weekOf(x.due, x.floor), status = x.verified && x.verified > today ? null : x.status
    if (x.category === 'Mini-challenge') e.challenges.push({ week, status, held: x.held })
    else if (x.held && week <= last) { const mine = goals.get(x.student_id) ?? new Map<number, Row[]>(); goals.set(x.student_id, mine.set(week, [...(mine.get(week) ?? []), { ...x, status }])) }
  })
  for (const [id, byWeek] of goals) for (const [week, list] of byWeek) {
    const e = out.get(id)!, mine = list.filter(x => x.status !== 'excused')
    if (e.typing.some(t => t.week === week)) continue // the weekly confirmation is the newer and clearer record
    e.typing.push({ week, status: !mine.length ? 'excused' : mine.every(x => x.status === 'complete') ? 'complete' : 'missed', confirmedOn: list.map(x => x.verified ?? '').sort().at(-1) || today })
  }
  // All quarters: weeks of finished typing, each counted once, whichever way the teacher recorded it.
  const earlier = await q.query(`select p.student_id, o.season_id, count(distinct o.floor_number)::int as n from objective_progress p join objectives o on o.id = p.objective_id
    where p.student_id = any($1::uuid[]) and o.category = 'Typing practice' and p.status = 'complete' and p.verified_by is not null and o.season_id <> $2 and (p.verified_at at time zone '${SCHOOL_ZONE}')::date <= $3::date group by 1, 2`, [ids, quarter.id, today])
  for (const [id, e] of out) {
    const bySeason = new Map<string, number>()
    for (const t of typed.get(id) ?? []) if (t.season !== quarter.id && t.status === 'complete') bySeason.set(t.season, (bySeason.get(t.season) ?? 0) + 1)
    for (const x of earlier) if (x.student_id === id) bySeason.set(x.season_id, Math.max(bySeason.get(x.season_id) ?? 0, x.n))
    e.lifetime.typing = e.typing.filter(t => t.status === 'complete').length + [...bySeason.values()].reduce((a, n) => a + n, 0)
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
