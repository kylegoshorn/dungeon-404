// Pure school-day rules (shared by the server and the teacher's preview; no database imports).
import { scheduleInput, sessionWindow, type Schedule } from './schedule.ts'
import { validDate } from '../season/calendar.ts'

export const DAY_KINDS = ['automatic', 'normal', 'wednesday', 'delay', 'none'] as const
export type DayKind = (typeof DAY_KINDS)[number]
export const DAY_LABEL: Record<DayKind, string> = {
  automatic: 'Automatic (Wednesday late start on Wednesdays, normal otherwise)',
  normal: 'Normal schedule', wednesday: 'Wednesday late start', delay: 'Two-hour delay', none: 'No school',
}
const TYPE_OF: Record<Exclude<DayKind, 'automatic' | 'none'>, (c: Schedule) => string> = {
  normal: c => c.defaultType, wednesday: c => c.wednesdayType, delay: () => 'delay',
}

/** Pure: the schedule with `day` set to `kind`. Throws when the class has no matching bell times (never guesses). */
export function withDayKind(raw: unknown, day: string, kind: DayKind): Schedule {
  if (!validDate(day)) throw Error('Invalid date')
  const c = scheduleInput.parse(raw), overrides = { ...c.overrides }
  if (kind === 'automatic') delete overrides[day]
  else if (kind === 'none') overrides[day] = null
  else {
    const type = TYPE_OF[kind](c)
    if (!c.types[type]) throw Error(`No ${DAY_LABEL[kind].toLowerCase()} bell times are configured for this class`)
    overrides[day] = type
  }
  return scheduleInput.parse({ ...c, overrides })
}

/** Pure: what `day` is set to for this schedule. */
export function dayKindOf(raw: unknown, day: string): DayKind {
  const c = scheduleInput.parse(raw)
  if (!Object.hasOwn(c.overrides, day)) return 'automatic'
  const t = c.overrides[day]
  return t === null ? 'none' : t === 'delay' ? 'delay' : t === c.wednesdayType ? 'wednesday' : 'normal'
}

/** Pure: bell time, on-time deadline and close for one class on one date (or why there is no session). */
export function bellPreview(raw: unknown, day: string, holidays: string[] = []) {
  try {
    const w = sessionWindow(raw, day, holidays)
    return { ok: true as const, type: w.type, opensAt: w.opensAt.toISOString(), bell: new Date(w.deadline.getTime() - 3 * 60000).toISOString(), deadline: w.deadline.toISOString(), closesAt: w.closesAt.toISOString() }
  } catch (e) { return { ok: false as const, reason: e instanceof Error ? e.message : 'No session' } }
}

/** Teacher message after a schedule change: approved individual times are kept, even when they no longer fit. `tooEarly` counts every
 *  on-time deadline that passes before Bell Work opens; `closed` those whose submission window is over too, so nothing can be submitted. */
export function tooEarlyNotice(results: { name: string; tooEarly?: number; closed?: number }[]) {
  const list = (count: (r: { tooEarly?: number; closed?: number }) => number) => results.filter(r => count(r) > 0).map(r => `${count(r)} in ${r.name}`).join(', ')
  const closed = list(r => r.closed ?? 0), late = list(r => (r.tooEarly ?? 0) - (r.closed ?? 0))
  return (closed ? ` Approved student times that now end before Bell Work opens: ${closed}. Approve a new time for them on the Bell Work page; until then they cannot submit.` : '')
    + (late ? ` Approved on-time deadlines that now pass before Bell Work opens: ${late}. These students can still submit until their approved closing time, but not on time. Approve a new time if that is not what you want.` : '')
}
