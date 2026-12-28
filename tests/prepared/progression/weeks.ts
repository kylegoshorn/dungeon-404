// PROGRESSION PLANNING · executable specification of the automatic adventure weeks. NOT part of the application: nothing in
// src/ imports this folder, and `npm test` does not run it. Pure functions: calendar and date in, week out. The week is always
// calculated from the calendar, never counted up by a job, so a missed or repeated run cannot move the adventure.
import { addDays, isWeekend, validDay, weekday } from '../../../src/lib/calendar/academic-model.ts'

/** `closed` = holidays, breaks and closures (any weekday without class). Weekends never count. */
export type QuarterCalendar = { start: string; end: string; closed: string[] }
export type AdventureWeek = { number: number; /** first day it is shown: a Monday, or the quarter's first day */ opens: string; days: string[] }
/**
 * hold: stay in this week. set: show another week that exists in the calendar. Both end by themselves after `until`
 * (a school date), so a forgotten override never stops the adventure. The calendar itself is not changed.
 */
export type Override = { mode: 'hold' | 'set'; week: number; until: string } | null
export type AdventureState = {
  phase: 'before' | 'active' | 'finished'
  week: number; of: number
  /** no class day in this calendar week: the adventure rests, nothing advances */ resting: boolean
  next: { number: number; opens: string } | null
  overridden: boolean
}

export const mondayOf = (day: string) => addDays(day, -((weekday(day) + 6) % 7))

/** One adventure week per calendar week that has at least one class day. Weeks without class days are not numbered. */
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

/** `opened` = the highest week that was ever opened for this class. A later calendar correction never takes a week back. */
export function adventureState(q: QuarterCalendar, today: string, opened = 0, override: Override = null): AdventureState {
  const weeks = adventureWeeks(q), of = weeks.length
  const started = weeks.filter(w => w.opens <= today).length
  const phase = today < q.start || !of ? 'before' : today > q.end ? 'finished' : 'active'
  const calendar = Math.min(of, Math.max(started, Math.min(opened, of)))
  const active = !!override && phase === 'active' && today <= override.until
  const week = active ? Math.min(Math.max(1, override!.week), of) : calendar
  const monday = mondayOf(today)
  return {
    phase, week: phase === 'before' ? 0 : week, of, overridden: active,
    resting: phase === 'active' && !weeks.some(w => mondayOf(w.days[0]) === monday),
    next: phase === 'finished' ? null : (w => (w ? { number: w.number, opens: w.opens } : null))(weeks.find(w => w.number > calendar && w.opens > today)),
  }
}

export type WeekEvent = { key: string; week: number; type: 'opening' | 'closing' | 'finale'; /** false: catch up silently, no message for an old week */ announce: boolean }
/**
 * One-time events that are due and not yet in the ledger. Keys carry the week's NUMBER, exactly like the application's ledger
 * today, so a week that was opened, then closed by a snow day and held again later cannot open or pay twice.
 */
export function dueWeekEvents(q: QuarterCalendar, today: string, ledger: Iterable<string>, override: Override = null): WeekEvent[] {
  const done = new Set(ledger), opened = Math.max(0, ...[...done].map(k => Number(/^week-(\d+)-opening$/.exec(k)?.[1] ?? 0)))
  const s = adventureState(q, today, opened, override), calendar = adventureState(q, today, opened).week, weeks = adventureWeeks(q)
  if (s.phase === 'before') return []
  // A hold keeps later weeks closed. Moving the display ahead or back opens nothing extra: the calendar decides what is due.
  const upTo = s.overridden && override!.mode === 'hold' ? Math.min(calendar, Math.max(s.week, opened)) : calendar
  const out: WeekEvent[] = []
  for (let n = 1; n <= upTo; n++) {
    out.push({ key: `week-${n}-opening`, week: n, type: 'opening', announce: n === upTo && s.phase === 'active' })
    const last = weeks[n - 1].days.at(-1)!
    if (n < upTo || today > last) out.push({ key: `week-${n}-closing`, week: n, type: 'closing', announce: n === upTo && s.phase === 'active' })
  }
  if (s.phase === 'finished') out.push({ key: 'completion-summary', week: s.of, type: 'finale', announce: true })
  return out.filter(e => !done.has(e.key))
}

/** What the teacher sees before saving an override. Refuses anything that could lose or repeat something. */
export function previewOverride(q: QuarterCalendar, today: string, opened: number, o: NonNullable<Override>) {
  const now = adventureState(q, today, opened), weeks = adventureWeeks(q)
  if (now.phase !== 'active') throw Error('The quarter is not running')
  if (!Number.isInteger(o.week) || o.week < 1 || o.week > now.of) throw Error(`Choose a week from 1 to ${now.of}`)
  if (!validDay(o.until) || o.until < today || o.until > q.end) throw Error('Choose an end date in this quarter')
  if (o.until > addDays(mondayOf(today), 13)) throw Error('An override can last until the end of next week. Extend it when needed.')
  if (o.mode === 'hold' && o.week !== now.week) throw Error('A hold keeps the current week')
  const back = adventureState(q, weeks.flatMap(w => w.days).find(d => d > o.until) ?? q.end, opened)
  return { from: now.week, shows: o.week, until: o.until, afterwards: back.week, opensAfterwards: Array.from({ length: Math.max(0, back.week - Math.max(now.week, opened)) }, (_, i) => Math.max(now.week, opened) + i + 1) }
}

// ---------------------------------------------------------------- worlds
export const WORLD_NAMES = ['Boot Sector', 'Code Caverns', 'Nexus Heights'] as const
export type WorldPlan = { module: 1 | 2 | 3; name: string; weeks: number[]; bossWeek: number; /** existing scenes 1 to 9, reused */ scenes: number[] }
/**
 * The three worlds over any number of weeks. With `bossDays` (the class's own Boss Battle days from its pacing guide) a world ends
 * in the week of its boss day. Without them the weeks are split evenly and the last world takes the extra weeks.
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
export const worldOf = (plan: WorldPlan[], week: number) => plan.find(w => w.weeks.includes(week)) ?? plan[plan.length - 1]
