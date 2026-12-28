// PROGRESSION PLANNING · what a student could earn, what was earned, and what is still open. NOT part of the application.
// Pure functions. Game rewards only: nothing here reads or writes an official grade.

export type Kind = 'assignment' | 'project' | 'mini-challenge' | 'quiz' | 'bell' | 'typing' | 'exit'
/** Kyle's confirmed rules (28 December 2026). Everything else about XP stays as it is in the application. */
export const RULES = { perPoint: 1, bellOnTime: 5, bellWeekCap: 25, typingWeek: 25, typingMinutes: 15, exitPerfect: 10 } as const
/** One published chance to earn classroom XP. `max` is the assignment's own maximum, or the fixed reward of the activity. */
export type Opportunity = { id: string; kind: Kind; week: number; max: number; /** withdrawn by the teacher */ cancelled?: boolean }
/**
 * pending: handed in or not, nobody has graded it yet. It is never a zero.
 * excused: excused, absent on that day, not enrolled yet, or a technical problem. It leaves the calculation completely.
 * graded: final for now; a corrected grade simply replaces the number. `points` is what was achieved, before the XP rule.
 */
export type Result = { status: 'pending' } | { status: 'excused' } | { status: 'graded'; points: number }
export type Results = Record<string, Result | undefined>

/** XP for one graded result under the confirmed rules. */
export function xpFor(o: Opportunity, points: number) {
  if (o.kind === 'exit') return points >= o.max ? RULES.exitPerfect : 0 // 10 XP for 100 percent, nothing is stated for less
  return Math.max(0, Math.round(points * RULES.perPoint))
}
/** What the work was worth, 0 to 1. An exit ticket with 8 of 10 is 0.8 here although it brings no XP. */
export const quality = (o: Opportunity, points: number) => (o.max > 0 ? Math.min(1, Math.max(0, points / o.max)) : 0)

export type Progress = {
  /** maximum of everything already graded for this student */ available: number
  /** XP earned from exactly those */ earned: number
  /** maximum still waiting for a grade */ pending: number
  /** earned of available in percent; null while nothing is graded, never 0 by default */ percent: number | null
  /** class work power, 0 to 1: like percent, but an exit ticket counts with its real result. Used for the weekly goal and the class boss, never a grade */ strength: number | null
}
const list = (all: Opportunity[], weeks?: number[]) => all.filter(o => !o.cancelled && (!weeks || weeks.includes(o.week)))

/** One student over some weeks: a week, a module (the weeks of a world) or the whole quarter (no weeks given). */
export function progress(all: Opportunity[], results: Results, weeks?: number[]): Progress {
  let available = 0, earned = 0, pending = 0, worth = 0
  for (const o of list(all, weeks)) {
    const r = results[o.id] ?? { status: 'pending' as const }
    if (r.status === 'excused') continue
    if (r.status === 'pending') { pending += o.max; continue }
    available += o.max; earned += o.max > 0 ? xpFor(o, r.points) : 0; worth += o.max * quality(o, r.points)
  }
  return { available, earned, pending, percent: available ? Math.round((100 * earned) / available) : null, strength: available ? worth / available : null }
}

export type Goal = { /** what counts already, 0 to 100, even if all open work brought nothing */ power: number; target: number; reached: boolean; /** nothing is waiting for a grade any more */ settled: boolean; offered: boolean }
/**
 * Weekly goal: a share of this student's own class work this week, measured like the class boss (`strength`), not in XP. An exit
 * ticket with 9 of 10 brings no XP but counts 90 percent here; otherwise the grade with the most exit tickets would reach its goal least.
 * Reached only when it holds even if all open work brought nothing, so a late grade can never take it back. Not reached is
 * shown as "still open", never as failed. Work that is published later in the week joins the goal, so a running week says "on track".
 */
export function weeklyGoal(all: Opportunity[], results: Results, week: number, share: number): Goal {
  const p = progress(all, results, [week]), possible = p.available + p.pending, sure = possible ? ((p.strength ?? 0) * p.available) / possible : 0
  return { power: Math.floor(100 * sure + 1e-9), target: Math.round(100 * share), reached: possible > 0 && sure >= share - 1e-9, settled: p.pending === 0, offered: possible > 0 }
}

export type XpView = { total: number; classroom: Progress; bonus: number; week: Progress; goal: Goal; module: Progress; quarter: Progress }
/** Everything the student page shows. Bonus is what is left of the total: recognition, lesson checks, keycards, weekly awards. */
export function xpView(o: { total: number; all: Opportunity[]; results: Results; week: number; module: number[]; goalShare: number }): XpView {
  const quarter = progress(o.all, o.results)
  return { total: o.total, classroom: quarter, bonus: Math.max(0, o.total - quarter.earned), week: progress(o.all, o.results, [o.week]),
    goal: weeklyGoal(o.all, o.results, o.week, o.goalShare), module: progress(o.all, o.results, o.module), quarter }
}

/** The XP bookings that bring the ledger in line with today's results. Running it twice returns nothing the second time. */
export function bookings(all: Opportunity[], results: Results, booked: Record<string, number>) {
  return list(all).flatMap(o => {
    const r = results[o.id]
    // Only a new grade books anything. Work that is reopened or excused later keeps its XP: neither ever costs a student something.
    if (r?.status !== 'graded') return []
    const to = xpFor(o, r.points), delta = to - (booked[o.id] ?? 0)
    return delta === 0 ? [] : [{ id: o.id, delta, to }]
  })
}
/** Bell Work of one normal week can never bring more than 25 XP, whatever was opened. */
export const bellWeek = (onTime: number) => Math.min(RULES.bellWeekCap, onTime * RULES.bellOnTime)
/** 15 minutes is a five-day week, three minutes a day. A shortened week needs fewer minutes for the same 25 XP (proposal). */
export const typingMinutes = (classDays: number) => Math.min(RULES.typingMinutes, 3 * classDays)
