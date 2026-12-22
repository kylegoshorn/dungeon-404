// Classroom experience Phase C · pure academic-calendar rules (shared by the server and the teacher's calendar; no database).
// Dates are school dates (YYYY-MM-DD) in America/Indiana/Indianapolis; "today" always comes from schoolDate().

export const CLOSURE_KINDS = ['holiday', 'break', 'teacher-workday', 'weather-closure', 'school-closure', 'non-instructional'] as const
export const MODIFIED_KINDS = ['wednesday', 'two-hour-delay', 'custom'] as const
export const EXCEPTION_KINDS = [...CLOSURE_KINDS, ...MODIFIED_KINDS] as const
export type ExceptionKind = (typeof EXCEPTION_KINDS)[number]

export const KIND_LABEL: Record<ExceptionKind, string> = {
  holiday: 'Holiday',
  break: 'School break',
  'teacher-workday': 'Teacher workday',
  'weather-closure': 'Weather closure',
  'school-closure': 'School closure',
  'non-instructional': 'Assembly / non-instructional day',
  wednesday: 'Wednesday schedule',
  'two-hour-delay': 'Two-hour delay',
  custom: 'Custom schedule',
}

/** Two-word tag for the month grid (the full label is in the day's accessible name). */
export const KIND_TAG: Record<ExceptionKind, string> = {
  holiday: 'Holiday', break: 'Break', 'teacher-workday': 'Workday', 'weather-closure': 'Weather', 'school-closure': 'Closed',
  'non-instructional': 'No class', wednesday: 'Wed sched', 'two-hour-delay': '2-hr delay', custom: 'Custom',
}

export type CalendarException = { day: string; kind: ExceptionKind; label: string; customType: string | null }
/** kind null removes the exception on that day. */
export type ExceptionChange = { day: string; kind: ExceptionKind | null; label?: string; customType?: string | null }

export const isClosure = (k: string): boolean => (CLOSURE_KINDS as readonly string[]).includes(k)
export const isModified = (k: string): boolean => (MODIFIED_KINDS as readonly string[]).includes(k)

const DAY = /^\d{4}-\d{2}-\d{2}$/
export function validDay(d: unknown): d is string {
  if (typeof d !== 'string' || !DAY.test(d)) return false
  const t = new Date(d + 'T12:00:00Z')
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d
}
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export const weekday = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay()
export const isWeekend = (d: string) => weekday(d) === 0 || weekday(d) === 6

/** Every date from a to b inclusive (either order), optionally weekdays only. At most 400 days. */
export function datesInRange(a: string, b: string, weekdaysOnly = false): string[] {
  if (!validDay(a) || !validDay(b)) throw Error('Choose valid dates')
  const [s, e] = a <= b ? [a, b] : [b, a]
  const out: string[] = []
  for (let d = s, i = 0; d <= e; d = addDays(d, 1), i++) {
    if (i > 400) throw Error('Choose a range of at most 400 days')
    if (!weekdaysOnly || !isWeekend(d)) out.push(d)
  }
  return out
}

/** Weeks (Sunday first) for one month; null pads the first and last week. month is 1-12. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = `${year}-${String(month).padStart(2, '0')}-01`
  if (!validDay(first)) throw Error('Invalid month')
  const days: (string | null)[] = Array(weekday(first)).fill(null)
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) days.push(d)
  while (days.length % 7) days.push(null)
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7))
}

/** Validate a batch of changes. Past dates are teaching history and weekends are never instructional. */
export function validateChanges(changes: unknown, today: string): ExceptionChange[] {
  if (!Array.isArray(changes) || changes.length > 400) throw Error('Choose at most 400 dates at a time')
  const seen = new Set<string>(), out: ExceptionChange[] = []
  for (const raw of changes) {
    const c = raw as Record<string, unknown>
    if (!c || !validDay(c.day)) throw Error('Every change needs a valid date')
    const day = c.day as string
    if (seen.has(day)) throw Error(`${day} is listed twice`)
    seen.add(day)
    if (day < today) throw Error(`${day} is in the past. Past days are teaching history and cannot be changed.`)
    if (isWeekend(day)) throw Error(`${day} is a weekend. Weekends are already non-instructional.`)
    if (c.kind === null) { out.push({ day, kind: null }); continue }
    if (typeof c.kind !== 'string' || !(EXCEPTION_KINDS as readonly string[]).includes(c.kind)) throw Error(`Choose a day type for ${day}`)
    const label = typeof c.label === 'string' ? c.label.trim() : ''
    if (label.length > 80) throw Error('Keep each note under 80 characters')
    const customType = c.kind === 'custom' ? (typeof c.customType === 'string' ? c.customType.trim() : '') : null
    if (c.kind === 'custom' && (!customType || customType.length > 40)) throw Error(`Choose the custom bell schedule for ${day}`)
    out.push({ day, kind: c.kind as ExceptionKind, label, customType })
  }
  return out
}

/** The exception list after applying changes (sorted by date). */
export function applyChanges(current: CalendarException[], changes: ExceptionChange[]): CalendarException[] {
  const map = new Map(current.map(e => [e.day, e]))
  for (const c of changes) {
    if (c.kind === null) map.delete(c.day)
    else map.set(c.day, { day: c.day, kind: c.kind, label: c.label ?? '', customType: c.kind === 'custom' ? c.customType ?? null : null })
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day))
}

export const sameException = (a: CalendarException | undefined, b: CalendarException | undefined) =>
  (!a && !b) || Boolean(a && b && a.kind === b.kind && a.label === b.label && (a.customType ?? null) === (b.customType ?? null))

export type DayStatus = 'weekend' | 'closure' | 'modified' | 'instructional'
export function dayStatus(day: string, byDay: Map<string, CalendarException>): DayStatus {
  if (isWeekend(day)) return 'weekend'
  const e = byDay.get(day)
  return !e ? 'instructional' : isClosure(e.kind) ? 'closure' : 'modified'
}

/** Instructional days (weekdays that are not closures) between start and end. Modified days still count. */
export function instructionalDays(start: string, end: string, exceptions: CalendarException[], extraDaysOff: Iterable<string> = []) {
  const closed = new Set([...exceptions.filter(e => isClosure(e.kind)).map(e => e.day), ...extraDaysOff])
  return datesInRange(start, end, true).filter(d => !closed.has(d))
}

/** Days off for a quarter after the change: keep days not managed here, drop closures that ended, add new closures in range. */
export function nextDaysOff(current: string[], before: CalendarException[], after: CalendarException[], start: string, end: string) {
  const was = new Set(before.filter(e => isClosure(e.kind)).map(e => e.day))
  const now = new Set(after.filter(e => isClosure(e.kind)).map(e => e.day))
  const kept = current.filter(d => !(was.has(d) && !now.has(d)))
  return [...new Set([...kept, ...[...now].filter(d => d >= start && d <= end)])].filter(d => d >= start && d <= end).sort()
}

/** Bell-schedule day kind for a class (see bell-work/school-day-model.ts). */
export function bellKindFor(e: CalendarException | undefined): { kind: 'automatic' | 'none' | 'wednesday' | 'delay' } | { custom: string } {
  if (!e) return { kind: 'automatic' }
  if (isClosure(e.kind)) return { kind: 'none' }
  if (e.kind === 'wednesday') return { kind: 'wednesday' }
  if (e.kind === 'two-hour-delay') return { kind: 'delay' }
  return { custom: e.customType ?? '' }
}
