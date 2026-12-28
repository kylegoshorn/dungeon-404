// What the student page and the teacher page show. Read only. A student only ever gets their own records; a teacher only the
// classes that are theirs. Numbers and texts come from the same rules that award the badges.
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { getConfig } from '../game/engine.ts'
import { checkNotes, type CheckNote } from '../cfu/cancel.ts'
import { staffClassrooms } from '../access.ts'
import { classRows, inClass, momentOf, schoolDay } from './catch-up.ts'
import { mayControl } from './control.ts'
import { classContext, due, progressOf, switchOf } from './engine.ts'
import { readEvidence, readSeasons, schoolDate, settledFrom } from './evidence.ts'
import { quarterlyKey, type Grade, type Progress } from './rules.ts'
import { ACTIVE_QUARTER_BADGES, badgeByKey, KIND_LABEL, PERMANENT_BADGES, QUARTER_BADGES, quarterRows, usualGoal, type Rarity } from './texts.ts'
import { isOn, type AchievementSettings } from './settings.ts'
import { addDays } from '../calendar/academic-model.ts'
import { typingWeeks, type TypingWeek } from './typing.ts'

// ---------------------------------------------------------------- student
/**
 * earned    the student has it
 * checking  done; the daily check after class hands it out
 * open      in progress, with a bar
 * end       decided from everything that was held once the quarter is over
 * closed    work was missed, a new chance comes next quarter
 * ask       the teacher took it back
 */
export type CardState = 'earned' | 'checking' | 'open' | 'end' | 'closed' | 'ask'
export type Card = {
  id: string; name: string; rarity: Rarity; glyph: string; color: string; kind: string | null
  /** what to do, or what was done */ text: string; /** why it was earned, from the student's own records */ why: string | null; title: string | null
  state: CardState; earnedOn: string | null; have: number; target: number; of: number | null; waiting: number
}
export type StudentView = {
  grade: Grade; quarter: { name: string; endsOn: string | null } | null; /** records up to this day are counted */ counted: string | null
  sums: { quarter: { have: number; of: number } | null; all: { have: number; of: number } }
  firstRun: number | null; recent: Card[]; close: Card[]; thisQuarter: Card[]; open: Card[]; earned: Card[]; elsewhere: string[]; undiscovered: number
  titles: { id: string; name: string; worn: boolean }[]
}
const SUMMARY_DAYS = 7

export async function studentView(q: Queryable, studentId: string, now = new Date()): Promise<StudentView | null> {
  const [s] = await q.query<Row>('select s.classroom_id, s.equipped, c.campaign_grade as grade, c.id, c.name, c.period::text as period, c.active from students s join classrooms c on c.id = s.classroom_id where s.user_id = $1', [studentId])
  const a = (await getConfig(q)).achievements
  if (!s || !a.on) return null
  const grade = s.grade as Grade, season = (await readSeasons(q)).find(x => x.active) ?? null
  const day = await schoolDay(q, [{ id: s.id, name: s.name, campaign_grade: s.grade, period: s.period, active: s.active }], now)
  const ctx = season ? await classContext(q, s.classroom_id, season, momentOf(day, s.id), a) : null
  const e = ctx ? (await readEvidence(q, ctx.quarter, ctx.room, [studentId])).get(studentId) : undefined
  const progress = new Map((ctx && e ? progressOf(ctx, e) : []).map(p => [p.id, p]))
  const [content, have, back, titles, [first]] = await Promise.all([
    q.query<Row>(`select c.id, c.name, c.rarity, c.description, c.data, c.status from content c where c.kind = 'achievement' and (c.status = 'published' or exists (select 1 from achievements_earned x where x.achievement_id = c.id and x.student_id = $1)) order by c.sort_order, c.name`, [studentId]),
    q.query<Row>('select achievement_id, earned_at, awarded_by, note from achievements_earned where student_id = $1 order by earned_at desc, achievement_id', [studentId]),
    q.query<Row>(`select distinct metadata->>'achievementId' as id from audit_log where action = 'achievement.revoke' and entity_id = $1`, [studentId]),
    q.query<Row>(`select c.id, c.name from inventory i join content c on c.id = i.content_id where i.student_id = $1 and c.kind = 'title' order by i.first_acquired_at desc, c.name`, [studentId]),
    q.query<Row>(`select min(created_at) as created_at, sum(jsonb_array_length(metadata->'badges'))::int as n from audit_log l where action = 'achievement.auto' and entity_id = $1
      and created_at < (select min(created_at) + interval '12 hours' from audit_log where action = 'achievement.auto' and entity_id = $1)`, [studentId]),
  ])
  const mine = new Map(have.map(x => [x.achievement_id as string, x])), taken = new Set(back.map(x => x.id as string)), nameOfTitle = new Map(titles.map(t => [t.id as string, t.name as string]))
  const card = (c: Row): Card => {
    const key = switchOf(c.id), b = badgeByKey.get(key), quarterly = QUARTER_BADGES.find(x => x.key === key && quarterlyKey(c.id)), got = mine.get(c.id), p = progress.get(c.id)
    const usual = p?.of !== undefined && quarterly?.usual ? quarterly.usual(grade) : p?.target ?? usualGoal(key, grade)
    const state: CardState = got ? 'earned' : taken.has(c.id) ? 'ask' : p?.earned ? 'checking' : p?.closed ? 'closed' : p?.of !== undefined ? 'end' : 'open'
    return {
      id: c.id, name: c.name, rarity: c.rarity, glyph: b?.glyph ?? String(c.data?.glyph ?? 'star'), color: b?.color ?? String(c.data?.color ?? '#ffd23f'), kind: b ? KIND_LABEL[b.kind] : null,
      text: b ? (got ? b.done(grade) : b.requirement(grade, usual)) : got ? String(c.description ?? '') : String(c.data?.condition ?? ''),
      // Reasons a teacher wrote for the history stay there. Only the automatic explanation is shown.
      why: got && b && !got.awarded_by ? (got.note as string | null) : null,
      title: quarterly?.title ? nameOfTitle.get(String(c.data?.reward)) ?? quarterly.title.name : null,
      state, earnedOn: got ? schoolDate(new Date(got.earned_at)) : null, have: p?.have ?? 0, target: p?.target ?? 0, of: p?.of ?? null, waiting: p?.waiting ?? 0,
    }
  }
  const quarterlyRow = (c: Row) => !!quarterlyKey(c.id), thisOne = new Set(ctx?.opened && season ? quarterRows(season).map(r => r.id) : [])
  // This quarter: badges that are switched on, and every one the student already has.
  const now4 = content.filter(c => thisOne.has(c.id) && (mine.has(c.id) || isOn(a, switchOf(c.id)))), thisQuarter = now4.filter(c => mine.has(c.id) || progress.get(c.id)?.offered !== false).map(card)
  const permanent = content.filter(c => !quarterlyRow(c)), live = permanent.filter(c => !mine.has(c.id) && isOn(a, c.id))
  const open = live.filter(c => progress.get(c.id)?.offered !== false).map(card)
  const elsewhere = [...now4.filter(c => !mine.has(c.id)), ...live].filter(c => progress.get(c.id)?.offered === false).map(c => c.name as string)
  const byId = new Map(content.map(c => [c.id as string, c])), earned = have.flatMap(x => (byId.has(x.achievement_id) ? [card(byId.get(x.achievement_id)!)] : []))
  const ratio = (c: Card) => c.have / Math.max(1, c.target)
  return {
    grade, quarter: season ? { name: season.name, endsOn: season.endsOn } : null, counted: ctx?.quarter.days.some(d => d.date <= ctx.quarter.through) ? ctx.quarter.days.filter(d => d.date <= ctx.quarter.through).at(-1)!.date : null,
    sums: { quarter: thisOne.size ? { have: thisQuarter.filter(c => c.state === 'earned').length, of: thisQuarter.length } : null, all: { have: permanent.filter(c => mine.has(c.id)).length, of: permanent.length } },
    firstRun: first && first.n > 1 && now.getTime() - new Date(first.created_at).getTime() < SUMMARY_DAYS * 86_400_000 ? Number(first.n) : null,
    recent: earned.slice(0, 3), close: [...thisQuarter, ...open].filter(c => c.state === 'open' && c.have > 0).sort((x, y) => ratio(y) - ratio(x) || x.target - y.target).slice(0, 3),
    thisQuarter, open, earned, elsewhere, undiscovered: permanent.length - permanent.filter(c => mine.has(c.id)).length - live.length,
    titles: titles.map(t => ({ id: t.id, name: t.name, worn: s.equipped?.title === t.id })),
  }
}

// ---------------------------------------------------------------- teacher
export type TeacherClass = { id: string; name: string; grade: Grade; period: string; students: number; /** last finished check */ lastRun: { at: string; through: string; awarded: number } | null; busy: boolean }
export type Who = { id: string; tag: string; name: string; classId: string }
export type Pending = { student: string; id: string; key: string; why: string }
export type Look = { student: string; id: string; name: string; now: string }
export type HistoryRow = { student: string; id: string; name: string; at: string; by: string | null; note: string | null; back: boolean }
export type SwitchRow = { key: string; name: string; rarity: Rarity; kind: string; source: string; text: string; group: 'permanent' | 'quarter'; on: boolean; /** retired in the Content Studio */ retired: boolean; locked: boolean; grades: Grade[] | null; counts: Record<string, number>; title: string | null }
export type TeacherView = {
  settings: AchievementSettings; canChange: boolean; today: string; bellOpen: boolean
  quarter: { name: string; endsOn: string | null; opened: boolean } | null
  classes: TeacherClass[]; students: Who[]; pending: Pending[]; look: Look[]; switches: SwitchRow[]
  typing: { classId: string; settled: boolean; weeks: TypingWeek[] }[]; history: HistoryRow[]; changes: { at: string; by: string | null; text: string }[]
  byHand: { id: string; name: string }[]
  /** lesson checks of the last two weeks that few students answered. A hint, nothing to work off. */ checks: CheckNote[]
}
/** Several classes at a time, not all at once, so one page never takes every database connection. */
async function inTurn<A, B>(list: A[], size: number, fn: (x: A) => Promise<B>) { const out: B[] = []; for (let i = 0; i < list.length; i += size) out.push(...await Promise.all(list.slice(i, i + size).map(fn))); return out }

export async function teacherView(q: Queryable, user: SessionUser, now = new Date()): Promise<TeacherView> {
  const a = (await getConfig(q)).achievements, mineRows = await staffClassrooms(q, user), ids = mineRows.map(c => c.id as string), season = (await readSeasons(q)).find(s => s.active) ?? null
  const day = await schoolDay(q, await classRows(q), now), canChange = await mayControl(q, user).then(() => true, () => false)
  const students = (await q.query<Row>(`select s.user_id as id, s.crawler_name as tag, s.real_name as name, s.classroom_id as "classId" from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = any($1::uuid[]) order by s.real_name, s.user_id`, [ids])) as Who[], sids = students.map(s => s.id)
  const [runs, autos, kept, counts, status, given, back, changes, checks] = await Promise.all([
    q.query<Row>(`select distinct on (entity_id) entity_id as id, created_at, metadata from audit_log where action = 'achievements.run' and entity_id = any($1::text[]) and metadata->>'season' = $2 order by entity_id, created_at desc`, [ids, season?.id ?? '']),
    q.query<Row>(`select l.entity_id as student, b->>'id' as id from audit_log l cross join lateral jsonb_array_elements(l.metadata->'badges') b where l.action = 'achievement.auto' and l.entity_id = any($1::text[]) and l.metadata->>'season' = $2`, [sids, season?.id ?? '']),
    q.query<Row>(`select entity_id as student, metadata->>'achievementId' as id from audit_log where action = 'achievement.keep' and entity_id = any($1::text[])`, [sids]),
    q.query<Row>(`select e.achievement_id as id, s.classroom_id as class, count(*)::int as n from achievements_earned e join students s on s.user_id = e.student_id where e.student_id = any($1::uuid[]) group by 1, 2`, [sids]),
    q.query<Row>(`select id, status from content where kind = 'achievement' and id = any($1::text[])`, [PERMANENT_BADGES.map(b => b.key)]),
    q.query<Row>(`select e.student_id as student, c.id, c.name, e.earned_at as at, u.display_name as by, e.note from achievements_earned e join content c on c.id = e.achievement_id left join app_users u on u.id = e.awarded_by where e.student_id = any($1::uuid[]) and (c.id = any($2::text[]) or c.id like 'ach-ch-%') order by e.earned_at desc, c.name limit 300`, [sids, PERMANENT_BADGES.map(b => b.key)]),
    q.query<Row>(`select l.entity_id as student, c.id, c.name, l.created_at as at, u.display_name as by, l.metadata->>'note' as note from audit_log l join content c on c.id = l.metadata->>'achievementId' left join app_users u on u.id = l.actor_id where l.action = 'achievement.revoke' and l.entity_id = any($1::text[]) and (c.id = any($2::text[]) or c.id like 'ach-ch-%') order by l.id desc limit 100`, [sids, PERMANENT_BADGES.map(b => b.key)]),
    q.query<Row>(`select l.action, l.metadata, l.created_at as at, u.display_name as by from audit_log l left join app_users u on u.id = l.actor_id where l.action in ('achievements.switch','achievements.quarter-approve','achievements.quarter-cancel','achievements.quarter-start','achievements.approval-expired') order by l.id desc limit 20`),
    checkNotes(q, ids, addDays(day.today, -14)),
  ])
  const auto = new Set(autos.map(x => `${x.student} ${x.id}`)), keep = new Set(kept.map(x => `${x.student} ${x.id}`)), pending: Pending[] = [], look: Look[] = [], typing: TeacherView['typing'] = []
  let opened = false
  if (season) await inTurn(ids, 3, async id => {
    const c = await classContext(q, id, season, momentOf(day, id), a)
    if (!c) return
    opened ||= c.opened
    const r = await due(q, c, undefined, () => true)
    for (const x of r.list) pending.push({ student: x.studentId, id: x.id, key: switchOf(x.id), why: x.proof })
    for (const [student, list] of r.progress) for (const p of list) if (!p.earned && !p.waiting && r.owned.has(`${student} ${p.id}`) && auto.has(`${student} ${p.id}`) && !keep.has(`${student} ${p.id}`)) look.push({ student, id: p.id, name: badgeByKey.get(switchOf(p.id))!.name, now: nowText(p) })
    if (c.room.grade === '6th') typing.push({ classId: id, settled: !!season.endsOn && day.today >= settledFrom(season.endsOn), weeks: typingWeeks(c.quarter, r.evidence) })
  })
  const order = new Map(students.map((s, i) => [s.id, i])), rank = new Map([...PERMANENT_BADGES, ...QUARTER_BADGES].map((b, i) => [b.key, i]))
  pending.sort((x, y) => order.get(x.student)! - order.get(y.student)! || rank.get(x.key)! - rank.get(y.key)!); typing.sort((x, y) => ids.indexOf(x.classId) - ids.indexOf(y.classId))
  const state = new Map(status.map(x => [x.id as string, x.status as string])), quarterIds = season ? quarterRows(season).map(r => r.id) : []
  const countOf = (id: string | undefined) => Object.fromEntries(counts.filter(x => x.id === id).map(x => [x.class, x.n]))
  const iso = (t: unknown) => new Date(t as string).toISOString()
  return {
    settings: a, canChange, today: day.today, bellOpen: day.bellOpen, quarter: season ? { name: season.name, endsOn: season.endsOn, opened } : null,
    classes: mineRows.map(c => { const r = runs.find(x => x.id === c.id); return { id: c.id, name: c.name, grade: c.campaign_grade as Grade, period: c.period == null ? '' : String(c.period), students: c.student_count, busy: inClass(day, c.id), lastRun: r ? { at: iso(r.created_at), through: r.metadata.through, awarded: r.metadata.awarded } : null } }),
    students, pending, look,
    switches: [
      ...PERMANENT_BADGES.map((b): SwitchRow => ({ key: b.key, name: b.name, rarity: b.rarity, kind: KIND_LABEL[b.kind], source: b.source, text: b.requirement('8th', usualGoal(b.key, '8th')), group: 'permanent', on: a.badges[b.key] === true, retired: !['published', 'review', undefined].includes(state.get(b.key)), locked: false, counts: countOf(b.key), title: null,
        grades: b.key === 'ach-keyboard-gladiator' || b.key === 'ach-home-row-hero' ? ['6th'] : null })),
      ...QUARTER_BADGES.map((b): SwitchRow => ({ key: b.key, name: b.name, rarity: b.rarity, kind: KIND_LABEL[b.kind], source: b.source, text: b.requirement('8th', b.usual?.('8th') ?? 0), group: 'quarter', on: a.badges[b.key] === true, retired: false, locked: !b.active, counts: countOf(quarterIds.find(id => id.endsWith(`-${b.key}`))), title: b.title?.name ?? null, grades: null })),
    ],
    typing, checks: checks.filter(c => c.low),
    history: [...given.map((x): HistoryRow => ({ student: x.student, id: x.id, name: x.name, at: iso(x.at), by: x.by, note: x.note, back: false })), ...back.map((x): HistoryRow => ({ student: x.student, id: x.id, name: x.name, at: iso(x.at), by: x.by, note: x.note, back: true }))].sort((x, y) => (x.at < y.at ? 1 : -1)),
    changes: changes.map(x => ({ at: iso(x.at), by: x.by, text: changeText(x.action, x.metadata ?? {}) })),
    byHand: [...PERMANENT_BADGES.filter(b => state.get(b.key) === 'published').map(b => ({ id: b.key, name: b.name })), ...(opened && season ? quarterRows(season).map(r => ({ id: r.id, name: `${r.badge.name} (this quarter)` })) : [])],
  }
}
const nowText = (p: Progress) => (p.offered ? `The records say ${p.have} of ${p.target} now.` : 'The records do not hold enough of this any more.')
function changeText(action: string, m: Record<string, unknown>) {
  if (action === 'achievements.quarter-approve') return 'Approved the quarter badges for the next quarter'
  if (action === 'achievements.quarter-cancel') return 'Cancelled the quarter badges for the next quarter'
  if (action === 'achievements.quarter-start') return `Started ${ACTIVE_QUARTER_BADGES.length} quarter badges`
  if (action === 'achievements.approval-expired') return `The approval for the quarter badges ended without starting them${m.why ? `: ${m.why}` : ''}`
  const b = Object.entries((m.badges ?? {}) as Record<string, boolean>), names = (on: boolean) => b.filter(x => x[1] === on).map(x => badgeByKey.get(x[0])?.name ?? x[0]), list = (l: string[]) => (l.length > 4 ? `${l.length} badges` : l.join(', '))
  return [m.on === true ? 'Turned automatic achievements on' : m.on === false ? 'Turned automatic achievements off' : '', names(true).length ? `Switched on: ${list(names(true))}` : '', names(false).length ? `Switched off: ${list(names(false))}` : ''].filter(Boolean).join('. ')
}

/** Weeks of grade 6 typing that are over and not confirmed yet, for a short reminder on pages the teacher opens anyway. */
export async function typingToConfirm(q: Queryable, user: SessionUser, now = new Date()): Promise<{ classId: string; name: string; weeks: number }[]> {
  const a = (await getConfig(q)).achievements
  if (!a.on || !PERMANENT_BADGES.concat(ACTIVE_QUARTER_BADGES).some(b => isOn(a, b.key) && /typing/i.test(b.source))) return []
  const six = (await staffClassrooms(q, user)).filter(c => c.campaign_grade === '6th'), season = six.length ? (await readSeasons(q)).find(s => s.active) : undefined, today = schoolDate(now)
  if (!season || (season.endsOn && today >= settledFrom(season.endsOn))) return []
  const list = await inTurn(six, 3, async room => {
    const c = await classContext(q, room.id, season, { through: today, today }, a), weeks = c ? typingWeeks(c.quarter, await readEvidence(q, c.quarter, c.room)).filter(w => w.ready && w.last < today && !w.confirmed && w.students.length).length : 0
    return { classId: room.id as string, name: room.name as string, weeks }
  })
  return list.filter(x => x.weeks)
}
