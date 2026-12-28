// SPRINT 1 PREPARATION · executable specification of the achievement rules. NOT part of the application: nothing in src/
// imports this folder, and `npm test` does not run it. When the classroom base is approved, these rules move to src/lib/game.
// Pure functions only: evidence in, progress out. No database, no clock, no randomness.

export type Grade = '6th' | '7th' | '8th'
/** What the teacher recorded for a student on a class day. No record means unknown, never "absent". */
export type Mark = 'absent' | 'excused' | 'present'
/** A day on which class was held. Weekends, holidays, closures and days after the quarter's end are not in the list. */
export type ClassDay = { date: string; week: number }
export type Quarter = { id: string; days: ClassDay[]; /** last class day that is completely over */ through: string }
export type Bell = {
  date: string; required: boolean; answer: 'on time' | 'late' | 'makeup submitted' | null
  /** open review flag, or an approved grade of zero */ held: boolean
  technical: boolean; makeup: boolean
}
/** One lesson check (a question set) this student was on the roster for. Cancelled checks are not in the list. */
export type Check = { date: string; answered: boolean; correct: number; questions: number }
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
  /** world bosses of the grade (weeks 3, 6, 9); date of the victory or null */ bosses: { week: number; defeatedOn: string | null }[]
}
/** `checksPerWeek` is the teacher's plan for the grade, 1 to 5, starting at 3. `levels` are the existing XP thresholds. */
export type Plan = { checksPerWeek: number; levels: number[] }
export type Progress = {
  id: string; have: number; target: number; earned: boolean
  /** false: this grade or quarter does not offer the activity. Shown as "not part of this quarter", never as a miss. */
  offered: boolean
  /** true: work was missed, so this one cannot be reached before the next quarter. Shown as "Opens again next quarter", without a bar. */
  closed?: boolean
}

export const REASONS = ['Great question', 'Helping a classmate', 'Focused work'] as const
export const WORLDS = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
/** What a class opens with. Grade 6 has no written Bell Work, so its lesson checks count for the same six badges. */
export const OPENING: Record<Grade, 'Bell Work' | 'lesson checks'> = { '6th': 'lesson checks', '7th': 'Bell Work', '8th': 'Bell Work' }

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

export type Week = {
  week: number; days: string[]; finished: boolean
  /** absent, excused or not yet enrolled for more than half of the week, or no trace at all of a student nobody marked present */ away: boolean
  /** work that was due on days this student was in class */ due: number; done: number
  /** lesson checks offered on those days */ offered: number
}
export type Duty = { date: string; done: boolean; opening: boolean }

/** Work that counts for or against a student: required, on a class day, while enrolled, not absent, not excused, no unresolved technical problem. */
export function duties(e: Evidence, quarter: Quarter): Duty[] {
  const open = new Set(quarter.days.map(d => d.date))
  const counts = (date: string) => open.has(date) && date >= e.joined && date <= quarter.through && e.marks[date] !== 'absent' && e.marks[date] !== 'excused'
  const bell = e.grade === '6th' ? [] : e.bell.filter(b => b.required && counts(b.date) && !(b.technical && !b.answer))
    .map(b => ({ date: b.date, done: !!b.answer && !b.held, opening: true }))
  return [...bell, ...e.checks.filter(c => counts(c.date)).map(c => ({ date: c.date, done: c.answered, opening: e.grade === '6th' }))]
}

export function weeks(e: Evidence, quarter: Quarter): Week[] {
  const all = duties(e, quarter)
  return [...new Set(quarter.days.map(d => d.week))].sort((a, b) => a - b).map(week => {
    const days = quarter.days.filter(d => d.week === week).map(d => d.date)
    const mine = all.filter(d => days.includes(d.date))
    const finished = days.every(d => d <= quarter.through)
    const out = days.filter(d => d < e.joined || e.marks[d] === 'absent' || e.marks[d] === 'excused').length
    const trace = mine.some(d => d.done) || days.some(d => e.marks[d] === 'present') || e.reasons.some(r => days.includes(r.date))
      || e.objectives.some(o => o.week === week && o.status === 'complete')
    const silent = finished && mine.length > 0 && !trace
    return { week, days, finished, away: out * 2 > days.length || silent, due: mine.length, done: mine.filter(d => d.done).length,
      offered: e.checks.filter(c => mine.some(d => d.date === c.date) && days.includes(c.date)).length }
  })
}

/** At least one piece of work done and at most one missed. A week away or without any work is neither steady nor missed. */
export const isSteady = (w: Week) => w.finished && !w.away && w.done >= 1 && w.due - w.done <= 1

/** Lesson checks this student can realistically answer this quarter. Falls with absences, closures and checks that were not held; never rises. */
export function expectedChecks(ws: Week[], plan: Plan) {
  return ws.reduce((n, w) => n + (w.away ? 0 : w.finished ? Math.min(plan.checksPerWeek, w.offered) : plan.checksPerWeek), 0)
}
/** Fair target: the goal for 27 checks (three a week, nine weeks), scaled to what this student was offered. */
export const fairTarget = (goal: number, lowest: number, expected: number, perCheck = 1) =>
  Math.max(1, Math.min(Math.max(lowest, Math.round((goal * expected) / 27)), expected * perCheck))

/** Targets for 3 and 6 steady weeks, given how many weeks can still be steady. */
export function steadyTargets(can: number): [number, number] {
  const three = clamp(Math.ceil(can / 3), 1, 3)
  return [three, Math.max(1, Math.min(6, can, Math.max(three + 1, can - 2)))]
}

const row = (id: string, have: number, target: number, offered = true): Progress =>
  ({ id, have: Math.min(have, target), target, earned: offered && have >= target, offered })

/** The thirteen permanent badges that become automatic. */
export function permanentProgress(e: Evidence, quarter: Quarter, plan: Plan): Progress[] {
  const days = (reason: string) => uniq(e.reasons.filter(r => r.reason === reason && r.date <= quarter.through).map(r => r.date))
  const six = e.grade === '6th'
  const ws = weeks(e, quarter), all = duties(e, quarter)

  // Openings: Bell Work in grades 7 and 8, lesson checks in grade 6.
  const least = six ? Math.min(2, plan.checksPerWeek) : 2
  const state = ws.map(w => {
    const mine = all.filter(d => d.opening && w.days.includes(d.date)), missed = mine.some(d => !d.done)
    return { week: w.week, finished: w.finished, away: w.away, full: w.finished && !missed && mine.length >= least, missed: missed && !w.away, miss: w.away ? 0 : mine.filter(d => !d.done).length, ratio: mine.filter(d => d.done).length, of: Math.max(least, mine.length) }
  })
  const best = state.filter(s => s.finished).reduce((a, s) => (s.ratio / s.of > a.ratio / a.of ? s : a), { ratio: 0, of: least })
  const complete = (list: typeof state, need: number) => list.length > 0 && list.every(s => s.finished && !s.missed) && list.filter(s => s.full).length >= need
  const broken = (list: typeof state) => list.some(s => s.missed)
  // Late Bell Work still completes a day. A lesson check cannot be handed in late, so grade 6 may miss one in the whole quarter.
  const lost = state.reduce((n, s) => n + s.miss, 0) > (six ? 1 : 0)
  const worlds = WORLDS.map(w => state.filter(s => w.includes(s.week))).filter(w => w.length)
  const world = worlds.map(w => ({ have: w.filter(s => s.full).length, need: twoThirds(w.length), ok: complete(w, twoThirds(w.length)) })).sort((a, b) => Number(b.ok) - Number(a.ok) || b.have / b.need - a.have / a.need)[0] ?? { have: 0, need: 1, ok: false }
  const sealed = state.length > 0 && state.every(s => s.finished) && !lost
  const available = state.filter(s => !s.away).length, needWeeks = Math.min(state.length, Math.max(4, twoThirds(available)))

  const typing = e.objectives.filter(o => o.category === 'Typing practice'), typingLeft = typing.filter(o => o.status !== 'excused')
  const mini = ws.map(w => {
    const set = e.objectives.filter(o => o.week === w.week && o.category === 'Mini-challenge' && !o.optional && o.status !== 'excused')
    return { size: set.length, done: set.filter(o => o.status === 'complete').length, finished: w.finished }
  }).filter(m => m.size >= 2)
  const miniBest = mini.sort((a, b) => Number(b.finished && b.done === b.size) - Number(a.finished && a.done === a.size) || b.done / b.size - a.done / a.size)[0]
  const caughtUp = six
    ? ws.some(w => w.days.some(day => {
        if (e.marks[day] !== 'absent') return false
        const set = e.objectives.filter(o => o.week === w.week && !o.optional && o.status !== 'excused')
        return set.length > 0 && set.every(o => o.status === 'complete' && (o.verifiedOn ?? '') > day)
      }))
    : e.bell.some(b => b.answer === 'makeup submitted' && b.makeup && !b.held && (b.technical || e.marks[b.date] === 'absent'))

  const flag = (id: string, ok: boolean, have: number, target: number, offered = true): Progress =>
    ({ id, have: ok ? target : Math.min(have, offered ? target - (have >= target ? 1 : 0) : 0), target, earned: ok && offered, offered })
  return [
    row('ach-tutorial-wasnt-optional', e.onboarding === 'done' ? 1 : 0, 1),
    row('ach-great-question', days('Great question'), 1),
    row('ach-helpful-crawler', days('Helping a classmate'), 3),
    row('ach-focused-like-a-laser', days('Focused work'), 3),
    row('ach-keyboard-gladiator', e.lifetime.typing, 1, typing.length > 0 || e.lifetime.typing > 0),
    row('ach-home-row-hero', typingLeft.filter(o => o.status === 'complete').length, clamp(typingLeft.length, 2, 3), typingLeft.length >= 2),
    miniBest ? flag('ach-mini-challenge-master', miniBest.finished && miniBest.done === miniBest.size, miniBest.done, miniBest.size) : row('ach-mini-challenge-master', 0, 2, false),
    row('ach-bell-first-signal', six ? e.lifetime.checks : e.lifetime.bellAnswers, 1),
    row('ach-bell-on-time-streak', six ? e.lifetime.checks : e.lifetime.bellOnTime, six ? Math.max(2, 2 * plan.checksPerWeek) : 10),
    flag('ach-bell-full-week', state.some(s => s.full && !s.away), best.ratio, best.of),
    { ...flag('ach-bell-world-complete', world.ok, world.have, world.need), closed: worlds.length > 0 && worlds.every(broken) },
    { ...flag('ach-bell-quarter-complete', sealed && state.filter(s => s.full).length >= needWeeks, state.filter(s => s.full).length, needWeeks), closed: lost },
    row('ach-bell-makeup-recovery', caughtUp ? 1 : 0, 1),
  ]
}

/** The twelve quarterly badges. Every grade has the same twelve, from activities every grade has. */
export function quarterlyProgress(e: Evidence, quarter: Quarter, plan: Plan): Progress[] {
  const ws = weeks(e, quarter), id = (key: string) => quarterlyId(quarter.id, key)
  // Work that was done always counts, even on a day the calendar later calls closed. Only missing work needs a class day.
  const mine = e.checks.filter(c => c.answered && c.date <= quarter.through)
  const checks = mine.length, correct = mine.reduce((n, c) => n + c.correct, 0), expected = Math.max(1, expectedChecks(ws, plan))
  const steady = ws.filter(isSteady).length
  const can = Math.max(1, ws.filter(w => !w.away && !(w.finished && w.due === 0)).length), [three, six] = steadyTargets(can)
  const available = ws.filter(w => !w.away).length, share = (goal: number) => clamp(Math.round((goal * available) / 9), 2, goal)
  const levels = share(5), bosses = e.bosses.filter(b => ws.some(w => w.week === b.week) && (!b.defeatedOn || b.defeatedOn >= e.joined))
  const wins = bosses.filter(b => b.defeatedOn && b.defeatedOn <= quarter.through).length
  const climbed = Math.max(0, plan.levels.filter(t => e.xp >= t).length - 1)
  return [
    row(id('systems-check'), checks, 1),
    row(id('signal-strength'), checks, fairTarget(5, 2, expected)),
    row(id('full-diagnostics'), checks, fairTarget(12, 4, expected)),
    row(id('good-answer'), correct, fairTarget(20, 5, expected, 3)),
    row(id('well-informed'), correct, fairTarget(40, 8, expected, 3)),
    row(id('steady-week'), steady, 1),
    row(id('steady-stride'), steady, three),
    row(id('steady-quarter'), steady, six),
    row(id('fresh-finds'), e.finds, share(5)),
    row(id('express-elevator'), climbed, levels),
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
