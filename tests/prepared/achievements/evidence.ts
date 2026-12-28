// SPRINT 1 PREPARATION · reads the evidence for rules.ts from the existing tables. Read-only. NOT part of the application.
// One round of queries for a whole class, never one per badge. No migration: every table and column already exists.
import type { Queryable, Row } from '../../../src/lib/db.ts'
import { getConfig } from '../../../src/lib/game/engine.ts'
import { punctualitySql } from '../../../src/lib/bell-work/punctuality.ts'
import { SCHOOL_ZONE, type Calendar } from '../../../src/lib/season/calendar.ts'
import { CLOSURE_KINDS } from '../../../src/lib/calendar/academic-model.ts'
import { adventureWeeks } from '../progression/weeks.ts'
import { victoryKey } from '../progression/boss.ts'
import { DEFAULT_OWNED } from '../../../src/lib/game/engine.ts'
import { REASONS, type Evidence, type Grade, type Mark, type Plan, type Quarter } from './rules.ts'

const has = async (q: Queryable, table: string) => !!(await q.query<{ ok: boolean }>('select to_regclass($1) is not null as ok', [`public.${table}`]))[0]?.ok
/** School date of a timestamp column. The column names are fixed text in this file, never input. */
const day = (column: string) => `(${column} at time zone '${SCHOOL_ZONE}')::date::text`

export type Room = { id: string; grade: Grade; teacher: string }
export async function room(q: Queryable, classroomId: string): Promise<Room> {
  const [c] = await q.query('select id, campaign_grade as grade, teacher_id as teacher from classrooms where id = $1', [classroomId])
  if (!c) throw Error('Class not found')
  return c as Room
}

/** Class days of the quarter from its first to its last day, without holidays and closures. One week = one calendar week with class. */
export async function readQuarter(q: Queryable, seasonId: string, r: Room, through: string): Promise<Quarter> {
  const [s] = await q.query('select starts_on::text as start, ends_on::text as end from seasons where id = $1', [seasonId])
  if (!s?.start || !s.end) return { id: seasonId, days: [], through }
  const [cal] = (await has(q, 'season_calendars')) ? await q.query<{ config: Calendar }>('select config from season_calendars where season_id = $1 and grade = $2', [seasonId, r.grade]) : []
  const closed = new Set(cal?.config.holidays ?? [])
  if (await has(q, 'academic_calendar_exceptions'))
    for (const x of await q.query('select day::text from academic_calendar_exceptions where owner_id = $1 and removed_at is null and kind = any($2)', [r.teacher, [...CLOSURE_KINDS]])) closed.add(x.day)
  return { id: seasonId, days: adventureWeeks({ start: s.start, end: s.end, closed: [...closed] }).flatMap(w => w.days.map(date => ({ date, week: w.number }))), through }
}

export async function readPlan(q: Queryable): Promise<Plan> { return { levels: (await getConfig(q)).levelThresholds } }

/** Evidence of the given students (all active students of the class when none are named). */
export async function readEvidence(q: Queryable, quarter: Quarter, r: Room, only?: string[]): Promise<Map<string, Evidence>> {
  const people = await q.query(`select s.user_id as id, ${day('s.created_at')} as joined, s.prefs->>'onboarding' as onboarding
    from students s join app_users u on u.id = s.user_id where s.classroom_id = $1 and u.active and ($2::uuid[] is null or s.user_id = any($2::uuid[])) order by s.user_id`, [r.id, only ?? null])
  const ids = people.map(p => p.id as string), out = new Map<string, Evidence>()
  if (!ids.length) return out
  for (const p of people) out.set(p.id, { grade: r.grade, joined: p.joined, onboarding: p.onboarding, reasons: [], marks: {}, bell: [], checks: [], objectives: [],
    lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: [] })
  const each = (rows: Row[], put: (e: Evidence, x: Row) => void) => { for (const x of rows) put(out.get(x.student_id)!, x) }
  const mark = (e: Evidence, date: string, m: Mark) => { if (e.marks[date] !== 'excused' && !(m === 'present' && e.marks[date] === 'absent')) e.marks[date] = m }

  // Quick XP: only awards given by a member of staff, for the three approved reasons, that nobody has undone.
  each(await q.query(`select distinct x.student_id, x.reason, ${day('x.created_at')} as date from xp_events x join app_users a on a.id = x.actor_id and a.role in ('teacher','admin')
    where x.student_id = any($1::uuid[]) and x.reason = any($2) and x.delta > 0 and x.undone_at is null and x.reverses_id is null`, [ids, [...REASONS]]), (e, x) => e.reasons.push({ reason: x.reason, date: x.date }))

  const bell = await q.query(`select ro.student_id, se.season_id, se.instructional_date::text as date, ro.disposition, ro.technical_problem as technical, ro.makeup_id is not null as makeup,
      case when r.id is null or btrim(r.response) = '' then null else ${punctualitySql('r')} end as answer, a.status as attendance,
      (exists (select 1 from bell_review_flags f where f.session_id = ro.session_id and f.student_id = ro.student_id and f.resolved_at is null)
        or exists (select 1 from bell_evaluations v where v.session_id = ro.session_id and v.student_id = ro.student_id and v.points = 0)) as held
    from bell_roster ro join bell_sessions se on se.id = ro.session_id left join bell_responses r on r.session_id = ro.session_id and r.student_id = ro.student_id
      left join bell_attendance a on a.session_id = ro.session_id and a.student_id = ro.student_id
    where ro.student_id = any($1::uuid[]) and se.instructional_date <= $2::date`, [ids, quarter.through])
  each(bell, (e, x) => {
    if (x.answer && !x.held && x.disposition === 'required') { e.lifetime.bellAnswers++; if (x.answer === 'on time') e.lifetime.bellOnTime++ }
    if (x.season_id !== quarter.id) return
    e.bell.push({ date: x.date, required: x.disposition === 'required', answer: x.answer, held: x.held, technical: x.technical, makeup: x.makeup })
    if (x.disposition === 'excused') mark(e, x.date, 'excused')
    else if (x.attendance === 'absent') mark(e, x.date, 'absent')
    else if (x.attendance === 'present' || x.attendance === 'late arrival') mark(e, x.date, 'present')
  })
  if (await has(q, 'classroom_non_bell_attendance'))
    each(await q.query(`select student_id, instructional_date::text as date, status from classroom_non_bell_attendance where student_id = any($1::uuid[]) and status <> 'unconfirmed'`, [ids]),
      (e, x) => mark(e, x.date, x.status === 'absent' ? 'absent' : 'present'))

  // A lesson check is one question set, or one single question. It counts once it is closed. A check that fewer than a third of
  // the class answered was a mistake or was cancelled, so it is not held against anyone.
  const sets = `with sets as (
      select coalesce(l.objective_set_id, l.id) as set_id, l.season_id, min(l.created_at) as held_at, count(*)::int as questions, array_agg(l.id) as members
      from live_questions l where l.mode = 'check' and l.correct_choice is not null
        and exists (select 1 from live_roster x where x.question_id = l.id and x.student_id = any($1::uuid[]))
      group by 1, 2 having bool_and(l.status in ('closed','archived'))),
    real as (select s.*, (select count(distinct ro.student_id) from live_roster ro where ro.question_id = any(s.members)) as roster,
        (select count(distinct a.student_id) from live_responses a where a.question_id = any(s.members)) as answered from sets s)`
  each(await q.query(`${sets}
    select ro.student_id, s.season_id, ${day('s.held_at')} as date, max(s.questions)::int as questions, count(a.correct)::int as answers, (count(*) filter (where a.correct))::int as correct
    from real s join live_roster ro on ro.question_id = any(s.members) and ro.student_id = any($1::uuid[]) join live_questions l on l.id = ro.question_id
      left join lateral (select x.correct from live_responses x where x.question_id = l.id and x.student_id = ro.student_id and x.round = l.round order by x.attempt desc limit 1) a on true
    where s.answered * 3 >= s.roster group by ro.student_id, s.set_id, s.season_id, s.held_at order by s.held_at`, [ids]), (e, x) => {
    if (x.date > quarter.through) return
    if (x.answers > 0) e.lifetime.checks++
    if (x.season_id === quarter.id) e.checks.push({ date: x.date, answered: x.answers > 0, correct: x.correct, questions: x.questions })
  })

  each(await q.query(`select u.id as student_id, o.floor_number as week, o.category, o.optional, case when p.verified_by is null then null else p.status end as status, ${day('p.verified_at')} as verified
    from unnest($1::uuid[]) as u(id) cross join objectives o left join objective_progress p on p.objective_id = o.id and p.student_id = u.id
    where o.season_id = $2 and o.grade = $3`, [ids, quarter.id, r.grade]), (e, x) => {
    const later = x.verified && x.verified > quarter.through
    e.objectives.push({ week: x.week, category: x.category, optional: x.optional, status: later ? null : x.status, verifiedOn: later ? null : x.verified })
  })
  each(await q.query(`select p.student_id, count(*)::int as n from objective_progress p join objectives o on o.id = p.objective_id
    where p.student_id = any($1::uuid[]) and o.category = 'Typing practice' and p.status = 'complete' and p.verified_by is not null and (p.verified_at at time zone '${SCHOOL_ZONE}')::date <= $2::date group by 1`, [ids, quarter.through]), (e, x) => { e.lifetime.typing = x.n })

  // XP and new finds belong to a quarter from the moment it was started until the next one was started.
  const span = `select s.created_at as "from", coalesce((select min(n.created_at) from seasons n where n.created_at > s.created_at), 'infinity') as "to" from seasons s where s.id = $2`
  each(await q.query(`with span as (${span}) select x.student_id, sum(x.delta)::int as n from xp_events x, span where x.student_id = any($1::uuid[]) and x.created_at >= span."from" and x.created_at < span."to" group by 1`, [ids, quarter.id]), (e, x) => { e.xp = Math.max(0, x.n) })
  each(await q.query(`with span as (${span}) select i.student_id, count(*)::int as n from inventory i, span where i.student_id = any($1::uuid[]) and i.first_acquired_at >= span."from" and i.first_acquired_at < span."to"
      and i.source not like 'achievement:%' and i.content_id <> all($3) group by 1`, [ids, quarter.id, [...DEFAULT_OWNED]]), (e, x) => { e.finds = x.n })

  // A class's own victories, recorded once per class and boss. Until a class has any, the grade's boss days of today's application count.
  const own = new Map((await has(q, 'season_deliveries') ? await q.query(`select event_key, ${day('delivered_at')} as defeated from season_deliveries where season_id = $1 and grade = $2`, [quarter.id, r.grade]) : []).map(x => [x.event_key, x.defeated as string]))
  const grade = await q.query(`select floor_number as week, ${day('boss_defeated_at')} as defeated from floor_states where season_id = $1 and grade = $2 and floor_number in (3,6,9) and boss_id is not null order by 1`, [quarter.id, r.grade])
  const bosses = ([1, 2, 3] as const).map(module => ({ module, defeatedOn: own.get(victoryKey(r.id, module)) ?? (grade.find(b => b.week === 3 * module)?.defeated as string | undefined) ?? null, exists: grade.some(b => b.week === 3 * module) || own.has(victoryKey(r.id, module)) }))
  for (const e of out.values()) e.bosses = bosses.filter(b => b.exists).map(({ module, defeatedOn }) => ({ module, defeatedOn }))
  return out
}
