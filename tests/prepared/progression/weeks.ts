// PROGRESSION PLANNING · executable specification of the automatic adventure weeks. NOT part of the application: nothing in
// src/ imports this folder. The calendar weeks and the three worlds are already used by the automatic achievements and live in
// src/lib/achievements/weeks.ts; what is left here (states, events, overrides) waits for the sprint that opens weeks by itself.
import { addDays, validDay } from '../../../src/lib/calendar/academic-model.ts'
import { adventureWeeks, mondayOf, WORLD_NAMES, worldPlan, type AdventureWeek, type QuarterCalendar, type WorldPlan } from '../../../src/lib/achievements/weeks.ts'
export { adventureWeeks, mondayOf, WORLD_NAMES, worldPlan }
export type { AdventureWeek, QuarterCalendar, WorldPlan }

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
export const worldOf = (plan: WorldPlan[], week: number) => plan.find(w => w.weeks.includes(week)) ?? plan[plan.length - 1]
