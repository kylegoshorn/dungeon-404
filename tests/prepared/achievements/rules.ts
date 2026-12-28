// SPRINT 1 PREPARATION · executable specification of the achievement rules. NOT part of the application: nothing in src/
// imports this folder, and `npm test` does not run it. When the classroom base is approved, these rules move to src/lib/game.
// Pure functions only: evidence in, progress out. No database, no clock, no randomness.
import { worldPlan } from '../progression/weeks.ts'

export type Grade = '6th' | '7th' | '8th'
/** What the teacher recorded for a student on a class day. No record means unknown, never "absent". */
export type Mark = 'absent' | 'excused' | 'present'
/** A day on which class was held. Weekends, holidays, closures and days after the quarter's end are not in the list. */
export type ClassDay = { date: string; week: number }
export type Quarter = { id: string; days: ClassDay[]; /** last class day that is completely over */ through: string; /** weeks of each world; without it the weeks are split evenly */ worlds?: number[][] }
export type Bell = {
  date: string; required: boolean; answer: 'on time' | 'late' | 'makeup submitted' | null
  /** open review flag, or an approved grade of zero */ held: boolean
  technical: boolean; makeup: boolean
}
/** One lesson check (a question set) this student was on the roster for. Cancelled checks are not in the list. */
export type Check = { date: string; answered: boolean; correct: number; questions: number }
/** Weekly typing is an objective of the category "Typing practice", one for each week in which it is offered. */
export type Objective = { week: number; category: string; optional: boolean; status: 'complete' | 'excused' | null; verifiedOn: string | null }
export type Evidence = {
  grade: Grade
  /** first day in Dungeon 404 */ joined: string
  onboarding: string | null
  /** Quick XP given by a teacher for an approved reason, not undone. One entry per reason and school day, whole history. */
  reasons: { reason: string; date: string }[]
  marks: Record<string, Mark>
  bell: Bell[]
  checks: Check[]
  objectives: Objective[]
  /** whole history, all quarters */ lifetime: { bellAnswers: number; bellOnTime: number; checks: number; typing: number }
  /** this quarter only */ finds: number; xp: number
  /** the three world bosses of this student's class; date of the victory or null */ bosses: { module: 1 | 2 | 3; defeatedOn: string | null }[]
}
/** The existing XP thresholds. There is no planned number of lesson checks any more: goals follow the checks that were really held. */
export type Plan = { levels: number[] }
export type Progress = {
  id: string; have: number; target: number; earned: boolean
  /** false: this grade or quarter does not offer the activity. Shown as "not part of this quarter", never as a miss. */
  offered: boolean
  /** true: work was missed, so this one cannot be reached before the next quarter. Shown as "Opens again next quarter", without a bar. */
  closed?: boolean
  /** Decided on the last class day from everything that was really held. `have` of `target` so far; this share is needed. */
  share?: number
}

export const REASONS = ['Great question', 'Helping a classmate', 'Focused work'] as const
/** What a class opens with. Grade 6 has no written Bell Work; its weekly typing counts for the same six badges. */
export const OPENING: Record<Grade, 'Bell Work' | 'weekly typing'> = { '6th': 'weekly typing', '7th': 'Bell Work', '8th': 'Bell Work' }

export const PERMANENT = [
  'ach-tutorial-wasnt-optional', 'ach-great-question', 'ach-helpful-crawler', 'ach-focused-like-a-laser',
  'ach-keyboard-gladiator', 'ach-home-row-hero', 'ach-mini-challenge-master',
  'ach-bell-first-signal', 'ach-bell-on-time-streak', 'ach-bell-full-week', 'ach-bell-world-complete', 'ach-bell-quarter-complete', 'ach-bell-makeup-recovery',
] as const
export const QUARTERLY = [
  'systems-check', 'signal-strength', 'full-diagnostics', 'good-answer', 'well-informed',
  'steady-week', 'steady-stride', 'steady-quarter', 'fresh-finds', 'express-elevator', 'first-boss-down', 'clean-sweep',
] as const
/** A quarterly badge has one content row per quarter, so an earned one stays with its quarter for good. */
export const quarterlyId = (seasonId: string, key: string) => `ach-ch-${seasonId.replace(/-/g, '').slice(0, 8)}-${key}`

const uniq = <T,>(a: T[]) => new Set(a).size
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const twoThirds = (n: number) => Math.ceil((2 * n) / 3)

const TYPING = 'Typing practice'
export type Week = {
  week: number; days: string[]; finished: boolean
  /** absent, excused or not yet enrolled for more than half of the week, or no trace at all of a student nobody marked present */ away: boolean
  /** work that was due on days this student was in class */ due: number; done: number
  /** weekly typing was offered to this student and is not finished */ typingMissed: boolean
}
export type Duty = { week: number; date: string; done: boolean; opening: boolean }

const weekDays = (quarter: Quarter) => [...new Set(quarter.days.map(d => d.week))].sort((a, b) => a - b).map(week => ({ week, days: quarter.days.filter(d => d.week === week).map(d => d.date) }))
/** Weeks of each world: the class's own plan, or an even split of the weeks that exist. */
const worldsOf = (quarter: Quarter) => { const list = weekDays(quarter); return quarter.worlds ?? worldPlan(list.map((w, i) => ({ number: i + 1, opens: '', days: [] }))).map(w => w.weeks.map(n => list[n - 1].week)) }
/** Class days of a week on which this student was not in class. */
const daysOut = (e: Evidence, days: string[]) => days.filter(d => d < e.joined || e.marks[d] === 'absent' || e.marks[d] === 'excused').length

/** Work that counts for or against a student: required, on a class day, while enrolled, not absent, not excused, no unresolved technical problem. */
export function duties(e: Evidence, quarter: Quarter): Duty[] {
  const week = new Map(quarter.days.map(d => [d.date, d.week]))
  const counts = (date: string) => week.has(date) && date >= e.joined && date <= quarter.through && e.marks[date] !== 'absent' && e.marks[date] !== 'excused'
  const checks = e.checks.filter(c => counts(c.date)).map(c => ({ week: week.get(c.date)!, date: c.date, done: c.answered, opening: false }))
  if (e.grade !== '6th') return [...e.bell.filter(b => b.required && counts(b.date) && !(b.technical && !b.answer)).map(b => ({ week: week.get(b.date)!, date: b.date, done: !!b.answer && !b.held, opening: true })), ...checks]
  // Weekly typing belongs to the whole week. It is judged when the week is over, and not at all after a week mostly away. Finished later still counts.
  const typing = weekDays(quarter).flatMap(w => {
    const goals = e.objectives.filter(o => o.week === w.week && o.category === TYPING && !o.optional && o.status !== 'excused'), done = goals.every(o => o.status === 'complete')
    const last = w.days.at(-1)!
    if (!goals.length || (!done && (last > quarter.through || 2 * daysOut(e, w.days) > w.days.length))) return []
    return [{ week: w.week, date: last, done, opening: true }]
  })
  return [...typing, ...checks]
}

export function weeks(e: Evidence, quarter: Quarter): Week[] {
  const all = duties(e, quarter)
  return weekDays(quarter).map(({ week, days }) => {
    const mine = all.filter(d => d.week === week), finished = days.every(d => d <= quarter.through)
    const trace = mine.some(d => d.done) || days.some(d => e.marks[d] === 'present') || e.reasons.some(r => days.includes(r.date))
      || e.objectives.some(o => o.week === week && o.status === 'complete')
    const silent = finished && mine.length > 0 && !trace
    return { week, days, finished, away: 2 * daysOut(e, days) > days.length || silent, due: mine.length, done: mine.filter(d => d.done).length, typingMissed: e.grade === '6th' && mine.some(d => d.opening && !d.done) }
  })
}

/**
 * At least one piece of work done and at most one missed. In grade 6 the weekly typing has to be among the finished ones,
 * because it stands for five days of Bell Work. A week away or without any work is neither steady nor missed.
 */
export const isSteady = (w: Week) => w.finished && !w.away && w.done >= 1 && w.due - w.done <= 1 && !w.typingMissed

/** The goal, or, once the quarter is over and fewer were held, a share of what this student was really offered. Never rises. */
export const settled = (goal: number, share: number, offered: number, over: boolean) => (over ? Math.min(goal, Math.max(1, Math.ceil(share * offered - 1e-9))) : goal)

/** Targets for 3 and 8 steady weeks, given how many weeks can still be steady. Two weeks may always go wrong. */
export function steadyTargets(can: number): [number, number] {
  const three = clamp(Math.ceil(can / 3), 1, 3)
  return [three, Math.max(1, Math.min(8, can, Math.max(three + 1, can - 2)))]
}

const row = (id: string, have: number, target: number, offered = true): Progress =>
  ({ id, have: Math.min(have, target), target, earned: offered && have >= target, offered })
/** Decided at the end: enough was held (`least`), and this student reached the share. Until then nobody has "missed" it. `free` misses are always fine. */
const shareRow = (id: string, have: number, of: number, share: number, least: number, over: boolean, free = 0): Progress =>
  ({ id, have, target: of, earned: over && of >= least && of - have <= Math.max(free, Math.floor((1 - share) * of + 1e-9)), offered: !over || of >= least, share })

/** The thirteen permanent badges that become automatic. */
export function permanentProgress(e: Evidence, quarter: Quarter, _plan?: Plan): Progress[] {
  const days = (reason: string) => uniq(e.reasons.filter(r => r.reason === reason && r.date <= quarter.through).map(r => r.date))
  const six = e.grade === '6th'
  const ws = weeks(e, quarter), all = duties(e, quarter), over = ws.length > 0 && ws.every(w => w.finished)

  // Openings: Bell Work in grades 7 and 8, weekly typing in grade 6.
  const least = six ? 1 : 2
  const state = ws.map(w => {
    const open = all.filter(d => d.opening && d.week === w.week), missed = open.some(d => !d.done), routine = w.finished && !missed && open.length >= least
    // A full week in grade 6: the typing and every lesson check of that week, if there were any.
    const mine = six ? all.filter(d => d.week === w.week) : open
    return { week: w.week, finished: w.finished, away: w.away, routine, full: routine && mine.every(d => d.done), missed: missed && !w.away, ratio: mine.filter(d => d.done).length, of: Math.max(least, mine.length) }
  })
  const best = state.filter(s => s.finished).reduce((a, s) => (s.ratio / s.of > a.ratio / a.of ? s : a), { ratio: 0, of: least })
  const complete = (list: typeof state, need: number) => list.length > 0 && list.every(s => s.finished && !s.missed) && list.filter(s => s.routine).length >= need
  const broken = (list: typeof state) => list.some(s => s.missed)
  const lost = broken(state)
  const worlds = worldsOf(quarter).map(w => state.filter(s => w.includes(s.week))).filter(w => w.length)
  const world = worlds.map(w => ({ have: w.filter(s => s.routine).length, need: twoThirds(w.length), ok: complete(w, twoThirds(w.length)) })).sort((a, b) => Number(b.ok) - Number(a.ok) || b.have / b.need - a.have / a.need)[0] ?? { have: 0, need: 1, ok: false }
  const sealed = state.length > 0 && state.every(s => s.finished) && !lost
  const available = state.filter(s => !s.away).length, needWeeks = Math.max(1, Math.min(state.length, Math.max(4, twoThirds(available)))), full = state.filter(s => s.routine).length

  const typing = e.objectives.filter(o => o.category === TYPING && !o.optional), typingLeft = typing.filter(o => o.status !== 'excused')
  // Every required mini-challenge of the quarter, at least two. The lesson plan never has two in one week.
  const mini = e.objectives.filter(o => o.category === 'Mini-challenge' && !o.optional && o.status !== 'excused'), minis = mini.filter(o => o.status === 'complete').length
  const caughtUp = six
    ? ws.some(w => w.days.some(day => e.marks[day] === 'absent' && typingLeft.some(o => o.week === w.week && o.status === 'complete' && (o.verifiedOn ?? '') > day)))
    : e.bell.some(b => b.answer === 'makeup submitted' && b.makeup && !b.held && (b.technical || e.marks[b.date] === 'absent'))

  const flag = (id: string, ok: boolean, have: number, target: number, offered = true): Progress =>
    ({ id, have: ok ? target : Math.min(have, offered ? target - (have >= target ? 1 : 0) : 0), target, earned: ok && offered, offered })
  return [
    row('ach-tutorial-wasnt-optional', e.onboarding === 'done' ? 1 : 0, 1),
    row('ach-great-question', days('Great question'), 1),
    row('ach-helpful-crawler', days('Helping a classmate'), 3),
    row('ach-focused-like-a-laser', days('Focused work'), 3),
    row('ach-keyboard-gladiator', e.lifetime.typing, 6, six || typing.length > 0 || e.lifetime.typing > 0),
    // Three weeks; two when the whole quarter offered only two. The goal is never lower first and higher later.
    row('ach-home-row-hero', typingLeft.filter(o => o.status === 'complete').length, over ? clamp(typingLeft.length, 2, 3) : 3, over ? typingLeft.length >= 2 : six || typing.length > 0),
    flag('ach-mini-challenge-master', over && mini.length >= 2 && minis === mini.length, minis, Math.max(2, mini.length), over ? mini.length >= 2 : mini.length > 0),
    row('ach-bell-first-signal', six ? e.lifetime.typing : e.lifetime.bellAnswers, 1),
    row('ach-bell-on-time-streak', six ? e.lifetime.typing : e.lifetime.bellOnTime, six ? 2 : 10),
    flag('ach-bell-full-week', state.some(s => s.full && !s.away), best.ratio, best.of),
    { ...flag('ach-bell-world-complete', world.ok, world.have, world.need), closed: worlds.length > 0 && worlds.every(broken) },
    { ...flag('ach-bell-quarter-complete', sealed && full >= needWeeks, full, needWeeks), closed: lost },
    row('ach-bell-makeup-recovery', caughtUp ? 1 : 0, 1),
  ]
}

/** Goals of the twelve quarterly badges. One place, so texts, tests, tables and simulation cannot disagree. */
export const GOALS = { signal: 5, signalShare: 0.75, diagnosticsShare: 0.9, diagnosticsLeast: 4, answers: 20, answersShare: 0.5, informedShare: 0.75, informedLeast: 12, finds: 8, levels: 12 } as const

/** The twelve quarterly badges. Every grade has the same twelve, from activities every grade has. */
export function quarterlyProgress(e: Evidence, quarter: Quarter, plan: Plan): Progress[] {
  const ws = weeks(e, quarter), id = (key: string) => quarterlyId(quarter.id, key), over = ws.length > 0 && ws.every(w => w.finished)
  // Work that was done always counts, even on a day the calendar later calls closed. Only missing work needs a class day.
  const mine = e.checks.filter(c => c.answered && c.date <= quarter.through), owed = new Set(duties(e, quarter).filter(d => !d.opening && !d.done).map(d => d.date))
  const held = [...mine, ...e.checks.filter(c => !c.answered && owed.has(c.date))]
  const checks = mine.length, correct = mine.reduce((n, c) => n + c.correct, 0), questions = held.reduce((n, c) => n + c.questions, 0)
  const steady = ws.filter(isSteady).length
  const can = Math.max(1, ws.filter(w => !w.away && !(w.finished && w.due === 0)).length), [three, most] = steadyTargets(can)
  const available = ws.filter(w => !w.away).length, part = (goal: number) => clamp(Math.round((goal * available) / 9), 2, goal) // nine weeks are a normal quarter
  const bosses = e.bosses.filter(b => b.module <= worldsOf(quarter).length && (!b.defeatedOn || b.defeatedOn >= e.joined))
  const wins = bosses.filter(b => b.defeatedOn && b.defeatedOn <= quarter.through).length
  const climbed = Math.max(0, plan.levels.filter(t => e.xp >= t).length - 1), some = !over || held.length > 0
  return [
    row(id('systems-check'), checks, 1, some),
    row(id('signal-strength'), checks, settled(GOALS.signal, GOALS.signalShare, held.length, over), some),
    shareRow(id('full-diagnostics'), checks, held.length, GOALS.diagnosticsShare, GOALS.diagnosticsLeast, over, 1),
    row(id('good-answer'), correct, settled(GOALS.answers, GOALS.answersShare, questions, over), some),
    shareRow(id('well-informed'), correct, questions, GOALS.informedShare, GOALS.informedLeast, over),
    row(id('steady-week'), steady, 1),
    row(id('steady-stride'), steady, three),
    row(id('steady-quarter'), steady, most),
    row(id('fresh-finds'), e.finds, part(GOALS.finds)),
    row(id('express-elevator'), climbed, part(GOALS.levels)),
    row(id('first-boss-down'), wins, 1, bosses.length > 0),
    row(id('clean-sweep'), wins, Math.max(1, bosses.length), bosses.length > 0),
  ]
}

/**
 * A quarterly chapter never starts by itself. The teacher approves the NEXT quarter; the approval binds to the first quarter
 * created after it and to no other one. An approval given during a quarter never opens that running quarter.
 */
export type Approval = { approvedAt: string; seasonId: string | null } | null
export function chapterState(approval: Approval, season: { id: string; createdAt: string }): 'off' | 'bind' | 'active' {
  if (!approval) return 'off'
  if (approval.seasonId) return approval.seasonId === season.id ? 'active' : 'off'
  return season.createdAt > approval.approvedAt ? 'bind' : 'off'
}
