// The rules of the automatic achievements. Pure functions only: evidence in, progress out. No database, no clock, no randomness.
// Texts (texts.ts), progress bars and awards all use these numbers, so a student never reads one goal and is measured by another.
//
// Three principles hold for every badge:
//   1. Nothing is awarded without real opportunities. Each badge has its own minimum (`offered`).
//   2. Work that is still open on the teacher's side (a review flag, typing nobody confirmed yet) is `waiting`: it neither
//      earns nor closes anything.
//   3. Days a student was absent, excused or not enrolled yet are left out completely.
import { worldPlan } from './weeks.ts'

export type Grade = '6th' | '7th' | '8th'
/** What the teacher recorded for a student on a class day. No record means unknown, never "absent". */
export type Mark = 'absent' | 'excused' | 'present'
/** A day on which class was held. Weekends, holidays, closures and days after the quarter's end are not in the list. */
export type ClassDay = { date: string; week: number }
export type Quarter = {
  id: string; days: ClassDay[]; /** last day that is completely over */ through: string
  /** school date of the question; what the teacher confirms today counts today */ today?: string
  /** weeks of each world; without it the weeks are split evenly */ worlds?: number[][]
  /** The wrap-up time after the quarter is over too: typing that nobody confirmed until now no longer counts for or against anyone. */ final?: boolean
}
export type Bell = {
  date: string; required: boolean; /** null: no answer, or only spaces and invisible characters */ answer: 'on time' | 'late' | 'makeup submitted' | null
  /** open review flag: waits for the teacher */ flagged: boolean; /** the teacher approved zero points */ zero: boolean
  technical: boolean; makeup: boolean
}
/** One lesson check (a question set) this student was on the roster for. Cancelled checks are not in the list. */
export type Check = { date: string; answered: boolean; correct: number; questions: number }
/** A required mini-challenge. `held`: the teacher verified it for at least one student of this class, so it really took place. */
export type Challenge = { week: number; status: 'complete' | 'excused' | null; held: boolean }
/** Weekly typing as the teacher confirmed it. A week without an entry was not confirmed yet. */
export type Typing = { week: number; status: 'complete' | 'missed' | 'excused'; confirmedOn: string }
export type Evidence = {
  grade: Grade
  /** first day in Dungeon 404 */ joined: string
  onboarding: string | null
  /** Quick XP given by a teacher for an approved reason, not undone. One entry per reason and school day, whole history. */
  reasons: { reason: string; date: string }[]
  marks: Record<string, Mark>
  /** days on which this student did anything in class that left a trace */ seen: string[]
  bell: Bell[]
  checks: Check[]
  challenges: Challenge[]
  typing: Typing[]
  /** whole history, all quarters */ lifetime: { bellAnswers: number; bellOnTime: number; typing: number }
  /** this quarter only */ finds: number; xp: number
}
/** The existing XP thresholds. Goals follow the work that was really held; there is no planned number of lesson checks. */
export type Plan = { levels: number[] }
export type Progress = {
  id: string; have: number; target: number; earned: boolean
  /** false: there is not enough of this activity for this student. Shown as "not part of this quarter", never as a miss. */ offered: boolean
  /** Work was missed, so this one opens again next quarter. No hopeless bar. */ closed?: boolean
  /** Decided when the quarter is over, from everything that was held (`of`). `target` is what is needed out of `of` as of today. */ of?: number
  /** Weeks or answers that still wait for the teacher. */ waiting?: number
  /** Why it was earned, for the student and the teacher. Only on earned ones. */ proof?: string
}

export const REASONS = ['Great question', 'Helping a classmate', 'Focused work'] as const
export const PERMANENT = [
  'ach-tutorial-wasnt-optional', 'ach-great-question', 'ach-helpful-crawler', 'ach-focused-like-a-laser',
  'ach-keyboard-gladiator', 'ach-home-row-hero', 'ach-mini-challenge-master',
  'ach-bell-first-signal', 'ach-bell-on-time-streak', 'ach-bell-full-week', 'ach-bell-world-complete', 'ach-bell-quarter-complete', 'ach-bell-makeup-recovery',
] as const
/** The ten quarterly badges that can be switched on. */
export const QUARTERLY = [
  'systems-check', 'signal-strength', 'full-diagnostics', 'good-answer', 'well-informed',
  'steady-week', 'steady-stride', 'steady-quarter', 'fresh-finds', 'express-elevator',
] as const
/** Approved, but not active: they need a boss battle for each class, which does not exist yet. No rule, no switch, no award. */
export const INACTIVE = ['first-boss-down', 'clean-sweep'] as const
export type QuarterlyKey = (typeof QUARTERLY)[number] | (typeof INACTIVE)[number]
/** A quarterly badge has one content row per quarter, so an earned one stays with its quarter for good. */
export const quarterlyId = (seasonId: string, key: string) => `ach-ch-${seasonId.replace(/-/g, '').slice(0, 8)}-${key}`
export const quarterlyKey = (id: string) => /^ach-ch-[0-9a-f]{8}-(.+)$/.exec(id)?.[1] ?? null

/** Every number of every badge in one place. */
export const GOALS = {
  signal: 5, signalShare: 0.75, signalLeast: 3,
  diagnosticsShare: 0.9, diagnosticsLeast: 4,
  answers: 20, answersShare: 0.5, answersLeast: 10,
  informedShare: 0.75, informedLeast: 12,
  stride: 3, strideLeast: 2,
  /** eight steady weeks of ten in grades 7 and 8, seven of ten in grade 6 */ steady: { '6th': 7, '7th': 8, '8th': 8 } as Record<Grade, number>, steadyLeast: 4,
  finds: 8, levels: 12, availableLeast: 2,
  recognized: 3, typingWeeks: 6, typingQuarter: 3, typingQuarterLeast: 2, miniLeast: 2,
  onTime: 10, typingOnTime: 2, fullWeekLeast: 2, worldLeast: 2, sealedLeast: 4,
} as const

const uniq = <T,>(a: T[]) => new Set(a).size
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const shortDay = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

type State = 'done' | 'missed' | 'waiting'
export type Duty = { week: number; date: string; opening: boolean; state: State }
export type Week = {
  week: number; days: string[]; finished: boolean
  /** absent, excused or not yet enrolled for more than half of the week, or no trace at all of a student nobody marked present */ away: boolean
  /** the second case of `away`: the records do not say where the student was */ silent: boolean
  /** work on days this student was in class */ due: number; done: number; missed: number; waiting: number
  /** grade 6: the weekly typing is not finished (or not confirmed yet) */ typingOpen: boolean
}

const weekDays = (quarter: Quarter) => [...new Set(quarter.days.map(d => d.week))].sort((a, b) => a - b).map(week => ({ week, days: quarter.days.filter(d => d.week === week).map(d => d.date) }))
/** Weeks of each world: the ones the class sees on its map, or an even split of the weeks that exist. */
export const worldsOf = (quarter: Quarter) => { const list = weekDays(quarter); return quarter.worlds ?? worldPlan(list.map((_, i) => ({ number: i + 1, opens: '', days: [] }))).map(w => w.weeks.map(n => list[n - 1].week)) }
/** Class days of a week on which this student was not in class. */
const daysOut = (e: Evidence, days: string[]) => days.filter(d => d < e.joined || e.marks[d] === 'absent' || e.marks[d] === 'excused').length

/** Weekly typing belongs to the whole week. Finished later still counts; a week mostly away is never owed. */
function typingDuties(e: Evidence, quarter: Quarter): Duty[] {
  return weekDays(quarter).flatMap(w => {
    const t = e.typing.find(x => x.week === w.week), date = w.days.at(-1)!
    const duty = (state: State): Duty[] => [{ week: w.week, date, opening: e.grade === '6th', state }]
    if (t?.status === 'complete') return duty('done')
    if (t?.status === 'excused' || date > quarter.through || 2 * daysOut(e, w.days) > w.days.length) return []
    // Only grade 6 has typing in every week, so only there a week can wait for the teacher.
    return t ? duty('missed') : e.grade === '6th' && !quarter.final ? duty('waiting') : []
  })
}

/** Work that counts for or against a student: required, on a class day, while enrolled, not absent, not excused, no unresolved technical problem. */
export function duties(e: Evidence, quarter: Quarter): Duty[] {
  const week = new Map(quarter.days.map(d => [d.date, d.week]))
  const counts = (date: string) => week.has(date) && date >= e.joined && date <= quarter.through && e.marks[date] !== 'absent' && e.marks[date] !== 'excused'
  const checks = e.checks.filter(c => counts(c.date)).map((c): Duty => ({ week: week.get(c.date)!, date: c.date, opening: false, state: c.answered ? 'done' : 'missed' }))
  if (e.grade === '6th') return [...typingDuties(e, quarter), ...checks]
  const bell = e.bell.filter(b => b.required && counts(b.date) && !(b.technical && !b.answer))
    .map((b): Duty => ({ week: week.get(b.date)!, date: b.date, opening: true, state: !b.answer || b.zero ? 'missed' : b.flagged ? 'waiting' : 'done' }))
  return [...bell, ...checks]
}

export function weeks(e: Evidence, quarter: Quarter): Week[] {
  const all = duties(e, quarter)
  return weekDays(quarter).map(({ week, days }) => {
    const mine = all.filter(d => d.week === week), n = (s: State) => mine.filter(d => d.state === s).length, finished = days.every(d => d <= quarter.through)
    const trace = n('done') + n('waiting') > 0 || days.some(d => e.marks[d] === 'present' || e.seen.includes(d)) || e.reasons.some(r => days.includes(r.date))
      || e.challenges.some(c => c.week === week && c.status === 'complete')
    const out = 2 * daysOut(e, days) > days.length, silent = finished && !out && n('missed') > 0 && !trace
    return { week, days, finished, away: out || silent, silent, due: mine.length, done: n('done'), missed: n('missed'), waiting: n('waiting'), typingOpen: mine.some(d => d.opening && d.state !== 'done') && e.grade === '6th' }
  })
}

/**
 * At least one piece of work done and at most one missed. In grade 6 the weekly typing has to be among the finished ones,
 * because it stands for five days of Bell Work. A week away or without any work is neither steady nor missed.
 */
export const isSteady = (w: Week) => w.finished && !w.away && w.done >= 1 && w.missed + w.waiting <= 1 && !w.typingOpen

/** The goal, or, once the quarter is over and fewer were held, a share of what this student was really offered. Never rises. */
export const settled = (goal: number, share: number, offered: number, over: boolean) => (over ? Math.min(goal, Math.max(1, Math.ceil(share * offered - 1e-9))) : goal)

/** Goals for steady weeks, given how many weeks can be steady for this student. Ten weeks: 3 and 8, in grade 6 3 and 7. */
export function steadyTargets(can: number, grade: Grade): [stride: number, quarter: number] {
  const most = GOALS.steady[grade], stride = clamp(Math.ceil(can / 3), GOALS.strideLeast, GOALS.stride)
  return [stride, clamp(Math.floor((most * can) / 10 + 1e-9), Math.min(most, stride + 1), most)]
}

const row = (id: string, have: number, target: number, offered = true, proof = ''): Progress => {
  const earned = offered && have >= target
  return { id, have: offered || have < target ? Math.min(have, target) : target - 1, target, earned, offered, ...(earned ? { proof: proof.slice(0, 200) } : {}) }
}
/** Decided at the end: enough was held (`least`) and this student has the share. `free` misses are always fine. */
const shareRow = (id: string, have: number, of: number, share: number, least: number, over: boolean, proof: string, free = 0): Progress => {
  const target = Math.max(1, of - Math.max(free, Math.floor((1 - share) * of + 1e-9))), earned = over && of >= least && have >= target
  return { id, have, target, of, earned, offered: !over || of >= least, ...(earned ? { proof } : {}) }
}

/** The thirteen permanent badges that become automatic. */
export function permanentProgress(e: Evidence, quarter: Quarter): Progress[] {
  const days = (reason: string) => [...new Set(e.reasons.filter(r => r.reason === reason && r.date <= quarter.through).map(r => r.date))].sort()
  const six = e.grade === '6th', ws = weeks(e, quarter), all = duties(e, quarter), over = ws.length > 0 && ws.every(w => w.finished)
  const recognized = (id: string, reason: string, goal: number, words: string) => { const d = days(reason); return row(id, d.length, goal, true, goal === 1 ? `${words} on ${shortDay(d[0] ?? quarter.through)}.` : `${words} on ${goal} different days: ${d.slice(0, goal).map(shortDay).join(', ')}.`) }

  // Openings: Bell Work in grades 7 and 8, weekly typing in grade 6.
  const least = six ? 1 : GOALS.fullWeekLeast
  const state = ws.map(w => {
    const open = all.filter(d => d.opening && d.week === w.week), work = six ? all.filter(d => d.week === w.week) : open, done = (l: Duty[]) => l.every(d => d.state === 'done')
    const complete = w.finished && open.length > 0 && done(open)
    return {
      ...w, complete, broken: open.some(d => d.state === 'missed') && !w.away,
      /** this week belongs to the count: it is still to come, or this student had an opening to do. A week without records waits. */ counts: !w.finished || (open.length > 0 && (complete || !w.away || w.silent)),
      full: complete && !w.away && open.length >= least && done(work), have: work.filter(d => d.state === 'done').length, of: Math.max(least, work.length),
    }
  })
  type S = (typeof state)[number]
  const log = (list: S[], goal: number) => {
    const count = list.filter(s => s.counts), have = count.filter(s => s.complete).length, broken = count.some(s => s.broken)
    return { have, target: Math.max(goal, count.length), offered: count.length >= goal, broken, ok: count.length >= goal && have === count.length, waiting: count.filter(s => s.finished && !s.complete && !s.broken).length }
  }
  const worlds = worldsOf(quarter).map((w, i) => ({ number: i + 1, ...log(state.filter(s => w.includes(s.week)), GOALS.worldLeast) }))
  const rank = (w: (typeof worlds)[number]) => (w.ok ? 3 : w.offered && !w.broken ? 2 : 1) + w.have / w.target / 2
  const world = [...worlds].sort((a, b) => rank(b) - rank(a) || a.number - b.number)[0] ?? { number: 1, have: 0, target: GOALS.worldLeast, offered: false, broken: false, ok: false, waiting: 0 }
  const sealed = log(state, GOALS.sealedLeast)
  const worldOpen = worlds.some(w => w.offered && !w.broken)
  const best = state.filter(s => s.finished).reduce<{ have: number; of: number; days: string[]; full: boolean }>((a, s) => (Number(s.full) - Number(a.full) || s.have / s.of - a.have / a.of) > 0 ? s : a, { have: 0, of: least, days: [], full: false })

  const typing = typingDuties(e, quarter), typed = typing.filter(d => d.state === 'done').length, typingSettled = over && !typing.some(d => d.state === 'waiting')
  // Every required mini-challenge that was really held while this student was here, at least two. The lesson plan never has two in one week.
  const mini = e.challenges.filter(o => o.status !== 'excused' && (o.status === 'complete' || !ws.some(w => w.week === o.week && w.finished && w.away)))
  const minis = mini.filter(o => o.held), miniDone = minis.filter(o => o.status === 'complete').length, miniOpen = quarter.final ? 0 : mini.length - minis.length
  const miniAll = minis.length + miniOpen, miniOk = over && !miniOpen && minis.length >= GOALS.miniLeast && miniDone === minis.length
  const back = six
    ? ws.flatMap(w => w.days.filter(day => e.marks[day] === 'absent' && e.typing.some(t => t.week === w.week && t.status === 'complete' && t.confirmedOn > day)))[0]
    : e.bell.find(b => b.answer === 'makeup submitted' && b.makeup && !b.flagged && !b.zero && (b.technical || e.marks[b.date] === 'absent'))?.date

  /** `ok` decides; the bar is full exactly when it does. */
  const flag = (id: string, ok: boolean, have: number, target: number, offered: boolean, proof: string): Progress =>
    ({ id, have: ok ? target : clamp(have, 0, target - 1), target, earned: ok && offered, offered, ...(ok && offered ? { proof: proof.slice(0, 200) } : {}) })
  return [
    row('ach-tutorial-wasnt-optional', e.onboarding === 'done' ? 1 : 0, 1, true, 'Finished the welcome tour.'),
    recognized('ach-great-question', REASONS[0], 1, 'Recognized for a great question'),
    recognized('ach-helpful-crawler', REASONS[1], GOALS.recognized, 'Recognized for helping a classmate'),
    recognized('ach-focused-like-a-laser', REASONS[2], GOALS.recognized, 'Recognized for focused work'),
    row('ach-keyboard-gladiator', e.lifetime.typing, GOALS.typingWeeks, six || typing.length > 0 || e.lifetime.typing > 0, `Weekly typing finished in ${e.lifetime.typing} different weeks.`),
    // Three weeks; two when the whole quarter offered only two. The goal is never lower first and higher later.
    row('ach-home-row-hero', typed, typingSettled ? clamp(typing.length, GOALS.typingQuarterLeast, GOALS.typingQuarter) : GOALS.typingQuarter, typingSettled ? typing.length >= GOALS.typingQuarterLeast : six || typing.length > 0, `Weekly typing finished in ${typed} weeks of this quarter.`),
    flag('ach-mini-challenge-master', miniOk, miniDone, Math.max(GOALS.miniLeast, miniAll), over && !miniOpen ? minis.length >= GOALS.miniLeast : miniAll > 0, `All ${minis.length} required mini-challenges of the quarter completed.`),
    row('ach-bell-first-signal', six ? e.lifetime.typing : e.lifetime.bellAnswers, 1, true, six ? 'First weekly typing finished.' : 'First Bell Work answer sent in.'),
    row('ach-bell-on-time-streak', six ? e.lifetime.typing : e.lifetime.bellOnTime, six ? GOALS.typingOnTime : GOALS.onTime, true, six ? `Weekly typing finished in ${GOALS.typingOnTime} different weeks.` : `${GOALS.onTime} Bell Work answers sent in on time.`),
    flag('ach-bell-full-week', best.full, best.have, best.of, true, `Week of ${shortDay(best.days[0] ?? quarter.through)}: ${six ? (best.have > 1 ? `weekly typing and ${plural(best.have - 1, 'lesson check')}` : 'weekly typing, no lesson check was due') : `all ${best.have} Bell Work answers`}.`),
    { ...flag('ach-bell-world-complete', world.ok, world.have, world.target, worlds.some(w => w.offered), `World ${world.number}: all ${world.have} weeks complete.`), closed: worlds.some(w => w.offered) && !worldOpen, waiting: world.waiting },
    { ...flag('ach-bell-quarter-complete', over && sealed.ok, sealed.have, sealed.target, sealed.offered, `All ${sealed.have} weeks of the quarter complete.`), closed: sealed.offered && sealed.broken, waiting: sealed.waiting },
    row('ach-bell-makeup-recovery', back ? 1 : 0, 1, true, back ? (six ? `Absent on ${shortDay(back)}, weekly typing of that week still finished.` : `Makeup Bell Work for ${shortDay(back)} sent in.`) : ''),
  ]
}

/** The ten active quarterly badges. Every grade has the same ten, from activities every grade has. */
export function quarterlyProgress(e: Evidence, quarter: Quarter, plan: Plan): Progress[] {
  const ws = weeks(e, quarter), id = (key: (typeof QUARTERLY)[number]) => quarterlyId(quarter.id, key), over = ws.length > 0 && ws.every(w => w.finished)
  // Work that was done always counts, even on a day the calendar later calls closed. Only missing work needs a class day.
  const mine = e.checks.filter(c => c.answered && c.date <= quarter.through), owed = new Set(duties(e, quarter).filter(d => !d.opening && d.state !== 'done').map(d => d.date))
  const held = [...mine, ...e.checks.filter(c => !c.answered && owed.has(c.date))]
  const checks = mine.length, correct = mine.reduce((n, c) => n + c.correct, 0), questions = held.reduce((n, c) => n + c.questions, 0)
  const steady = ws.filter(isSteady), can = ws.filter(w => !w.away && !(w.finished && w.due === 0)).length, [three, most] = steadyTargets(can, e.grade)
  const available = ws.filter(w => !w.away).length, part = (goal: number) => clamp(Math.round((goal * available) / 9), 2, goal) // nine weeks are a normal quarter
  const climbed = Math.max(0, plan.levels.filter(t => e.xp >= t).length - 1), weeksOf = steady.map(w => shortDay(w.days[0])).join(', ')
  const enough = (n: number, least: number) => !over || n >= least
  return [
    row(id('systems-check'), checks, 1, enough(held.length, 1), `Took part in a lesson check on ${shortDay([...mine].sort((a, b) => a.date.localeCompare(b.date))[0]?.date ?? quarter.through)}.`),
    row(id('signal-strength'), checks, settled(GOALS.signal, GOALS.signalShare, held.length, over), enough(held.length, GOALS.signalLeast), `Took part in ${plural(checks, 'lesson check')} this quarter.`),
    shareRow(id('full-diagnostics'), checks, held.length, GOALS.diagnosticsShare, GOALS.diagnosticsLeast, over, `Took part in ${checks} of ${held.length} lesson checks.`, 1),
    row(id('good-answer'), correct, settled(GOALS.answers, GOALS.answersShare, questions, over), enough(questions, GOALS.answersLeast), `${plural(correct, 'correct answer')} in lesson checks this quarter.`),
    shareRow(id('well-informed'), correct, questions, GOALS.informedShare, GOALS.informedLeast, over, `${correct} of ${questions} lesson check questions right.`),
    row(id('steady-week'), steady.length, 1, can >= 1, `Steady week of ${weeksOf.split(', ')[0]}.`),
    row(id('steady-stride'), steady.length, three, can >= GOALS.strideLeast, `${plural(steady.length, 'steady week')}: ${weeksOf}.`),
    row(id('steady-quarter'), steady.length, most, can >= GOALS.steadyLeast, `${plural(steady.length, 'steady week')}: ${weeksOf}.`),
    row(id('fresh-finds'), e.finds, part(GOALS.finds), available >= GOALS.availableLeast, `${plural(e.finds, 'new collectible')} this quarter.`),
    row(id('express-elevator'), climbed, part(GOALS.levels), available >= GOALS.availableLeast, `Climbed ${plural(climbed, 'level')} this quarter.`),
  ]
}

/**
 * Quarterly badges never start by themselves. The teacher approves the NEXT quarter; the approval belongs to the first quarter
 * that starts after it and to no other one. A quarter that is already running is never opened by an approval.
 */
export type Approval = { at: string } | null
export function startsWith(approval: Approval, season: { createdAt: string; startsOn: string | null }, approvedOn: string): boolean {
  return !!approval && (season.createdAt > approval.at || (!!season.startsOn && season.startsOn > approvedOn))
}
