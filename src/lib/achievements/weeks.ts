// Class weeks and worlds for the achievement rules. Pure functions: calendar in, weeks out. Weeks are always calculated
// from the calendar, never counted up by a job, so a missed or repeated run cannot move them.
import { addDays, isWeekend, validDay, weekday } from '../calendar/academic-model.ts'

/** `closed` = holidays, breaks and closures (any weekday without class). Weekends never count. */
export type QuarterCalendar = { start: string; end: string; closed: string[] }
export type AdventureWeek = { number: number; /** first day it is shown: a Monday, or the quarter's first day */ opens: string; days: string[] }

export const mondayOf = (day: string) => addDays(day, -((weekday(day) + 6) % 7))

/** One week per calendar week that has at least one class day. Weeks without class days are not numbered. */
export function adventureWeeks(q: QuarterCalendar): AdventureWeek[] {
  if (!validDay(q.start) || !validDay(q.end) || q.start > q.end) throw Error('Choose a valid quarter')
  if (q.closed.some(d => !validDay(d))) throw Error('Choose valid closed days')
  const closed = new Set(q.closed), weeks: AdventureWeek[] = []
  for (let monday = mondayOf(q.start); monday <= q.end; monday = addDays(monday, 7)) {
    const days = [0, 1, 2, 3, 4].map(n => addDays(monday, n)).filter(d => d >= q.start && d <= q.end && !closed.has(d) && !isWeekend(d))
    if (days.length) weeks.push({ number: weeks.length + 1, opens: monday < q.start ? q.start : monday, days })
  }
  return weeks
}

export const WORLD_NAMES = ['Boot Sector', 'Code Caverns', 'Nexus Heights'] as const
export type WorldPlan = { module: 1 | 2 | 3; name: string; weeks: number[]; bossWeek: number; /** existing scenes 1 to 9, reused */ scenes: number[] }
/**
 * The three worlds over any number of weeks. With `bossDays` (the class's own Boss Battle days) a world ends in the week of its
 * boss day. Without them the weeks are split evenly and the last world takes the extra weeks.
 */
export function worldPlan(weeks: AdventureWeek[], bossDays: (string | null)[] = []): WorldPlan[] {
  const n = weeks.length, third = Math.max(1, Math.round(n / 3))
  const weekOf = (d: string | null | undefined) => (d ? weeks.find(w => w.days.includes(d))?.number ?? 0 : 0)
  const wished = [weekOf(bossDays[0]) || Math.min(third, n), weekOf(bossDays[1]) || Math.min(2 * third, n), n]
  const usable = wished[0] >= 1 && wished[1] > wished[0] && wished[1] < n
  const ends = usable ? wished : n >= 3 ? [Math.min(third, n - 2), Math.min(2 * third, n - 1), n] : [n]
  let from = 1
  return ends.map((end, i) => {
    const list = Array.from({ length: end - from + 1 }, (_, k) => from + k); from = end + 1
    // Each world has three painted scenes. More weeks repeat the middle one, fewer skip it; the last week is always the boss scene.
    const scenes = list.map((_, k) => 3 * i + (k === list.length - 1 ? 3 : Math.min(2, k + 1)))
    return { module: (i + 1) as 1 | 2 | 3, name: WORLD_NAMES[i], weeks: list, bossWeek: end, scenes }
  })
}
