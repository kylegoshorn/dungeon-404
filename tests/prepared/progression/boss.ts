// PROGRESSION PLANNING · one shared boss, one battle per class. NOT part of the application. Pure functions.
// Every grade meets the same three bosses. A class fights with the SHARE of its own class work, never with raw XP, so a grade
// with more points to earn has no advantage.
import { progress, type Opportunity, type Results } from './available.ts'

export type BattleSettings = { /** average share a class needs, 0 to 1 */ need: number; /** one very good week can make up for a weaker one */ bestHit: number; /** fewer counted students: no class number is shown */ smallest: number }
export const PROPOSED: BattleSettings = { need: 0.65, bestHit: 1.2, smallest: 5 }
export type Member = { id: string; results: Results }
export type WeekHit = { week: number; /** students with at least one graded result */ counted: number; /** class average, 0 to 1, null = nothing graded yet */ strength: number | null; /** share of the boss's health this week takes */ hit: number; /** part of the week's work that is still ungraded */ waiting: number }
export type Battle = { weeks: WeekHit[]; /** 100 to 0 */ health: number; beaten: boolean }

/** A student without any graded work that week (absent, excused, joined later, not graded yet) neither helps nor hurts. */
export function classStrength(all: Opportunity[], members: Member[], week: number) {
  const each = members.map(m => progress(all, m.results, [week])), known = each.filter(p => p.strength !== null)
  const open = each.reduce((n, p) => n + p.pending, 0), graded = each.reduce((n, p) => n + p.available, 0)
  return { counted: known.length, strength: known.length ? known.reduce((n, p) => n + p.strength!, 0) / known.length : null, waiting: open + graded ? open / (open + graded) : 0 }
}

/**
 * Every week with class work takes an equal part of the boss's health. A week that is still to come counts as one, although its
 * work is not published yet; a past week in which nothing was offered does not. `bossDay` = the class's Boss Battle lesson has
 * been held (or the boss week is over), so no class wins on a Monday morning. `recorded` = this class already beat the boss: a later
 * grade correction, an excused day or a new student never brings it back.
 */
export function battle(all: Opportunity[], members: Member[], weeks: number[], today: { week: number; bossDay?: boolean }, s: BattleSettings = PROPOSED, recorded = false): Battle {
  const counts = weeks.filter(w => w > today.week || all.some(o => o.week === w && !o.cancelled && o.max > 0)), rows: WeekHit[] = []
  for (const week of counts) {
    if (week > today.week) { rows.push({ week, counted: 0, strength: null, hit: 0, waiting: 1 }); continue }
    const c = classStrength(all, members, week)
    rows.push({ week, ...c, hit: c.strength === null ? 0 : Math.min(s.bestHit, c.strength / s.need) / counts.length })
  }
  const left = Math.max(0, 1 - rows.reduce((n, r) => n + r.hit, 0)), last = weeks.at(-1) ?? Infinity, over = today.week > last || (today.week === last && today.bossDay !== false)
  // Decided on the boss day, not before. A class that has not made it can still finish the boss with late grades.
  const beaten = recorded || (counts.length > 0 && over && left < 1e-9)
  return { weeks: rows, health: beaten ? 0 : Math.max(1, Math.round(100 * left)), beaten }
}
/** One ledger key per class and boss. The ledger allows each key once, so a victory is recorded and rewarded once. */
export const victoryKey = (classroomId: string, module: 1 | 2 | 3) => `boss-${module}-${classroomId}`
