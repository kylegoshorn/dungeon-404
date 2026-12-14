export const SCHOOL_ZONE = 'America/Indiana/Indianapolis'
export type Week = { start: string; end: string }
export type Calendar = {
  pausedAt?: string | null
  weeks: Week[]
  holidays: string[]
  paused: boolean
  override: number | null
  floorOverrides: Record<string, boolean>
  bossOverrides: Record<string, boolean>
}
const pattern = /^\d{4}-\d{2}-\d{2}$/
export function validDate(value: string) {
  return (
    pattern.test(value) &&
    Number.isFinite(Date.parse(value + 'T12:00:00Z')) &&
    new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value
  )
}
function nextDay(value: string) {
  return new Date(Date.parse(value + 'T12:00:00Z') + 86400000)
    .toISOString()
    .slice(0, 10)
}
export function schoolDate(now: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SCHOOL_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}
export function generateWeeks(start: string, holidays: string[]): Week[] {
  if (!validDate(start) || holidays.some((d) => !validDate(d)))
    throw Error('Enter valid calendar dates.')
  const weeks: Week[] = []
  let day = start
  for (let i = 0; i < 9; i++) {
    let first = '',
      last = '',
      count = 0
    for (let tries = 0; count < 5; tries++) {
      if (tries > 730)
        throw Error('Calendar contains too few instructional days.')
      const weekday = new Date(day + 'T12:00:00Z').getUTCDay()
      if (weekday !== 0 && weekday !== 6 && !holidays.includes(day)) {
        first ||= day
        last = day
        count++
      }
      day = nextDay(day)
    }
    weeks.push({ start: first, end: last })
  }
  return weeks
}
export function validateCalendar(raw: unknown): Calendar {
  const c = raw as Calendar
  if (
    !c ||
    !Array.isArray(c.weeks) ||
    c.weeks.length !== 9 ||
    !Array.isArray(c.holidays) ||
    c.holidays.some((d) => typeof d !== 'string' || !validDate(d))
  )
    throw Error('Configure nine instructional weeks and valid holidays.')
  c.weeks.forEach((w, i) => {
    if (
      !validDate(w.start) ||
      !validDate(w.end) ||
      w.start > w.end ||
      (i > 0 && w.start <= c.weeks[i - 1].end)
    )
      throw Error('Weeks must be valid, ordered and non-overlapping.')
  })
  if (
    typeof c.paused !== 'boolean' ||
    (c.override !== null &&
      (!Number.isInteger(c.override) || c.override < 1 || c.override > 9))
  )
    throw Error('Invalid automation override.')
  for (const map of [c.floorOverrides, c.bossOverrides])
    if (
      !map ||
      Object.entries(map).some(
        ([k, v]) => !/^[1-9]$/.test(k) || typeof v !== 'boolean',
      )
    )
      throw Error('Invalid encounter override.')
  if (c.pausedAt && !Number.isFinite(Date.parse(c.pausedAt)))
    throw Error('Invalid pause timestamp.')
  return {
    pausedAt: c.pausedAt ?? null,
    weeks: c.weeks,
    holidays: c.holidays,
    paused: c.paused,
    override: c.override,
    floorOverrides: c.floorOverrides,
    bossOverrides: c.bossOverrides,
  }
}
export function calendarState(c: Calendar, now: Date) {
  const day = schoolDate(c.paused && c.pausedAt ? new Date(c.pausedAt) : now)
  const week =
    c.override ?? c.weeks.reduce((n, w, i) => (day >= w.start ? i + 1 : n), 0)
  return {
    day,
    week,
    world: week ? Math.ceil(week / 3) : 0,
    finished: !c.override && day > c.weeks[8].end,
    paused: c.paused,
  }
}
export function dueEvents(c: Calendar, now: Date) {
  const state = calendarState(c, now)
  if (c.paused || state.week === 0) return []
  const events: {
    key: string
    week: number
    type: 'opening' | 'closing' | 'summary'
  }[] = []
  for (let i = 1; i <= state.week; i++) {
    events.push({ key: 'week-' + i + '-opening', week: i, type: 'opening' })
    if (
      i < state.week ||
      (!c.override && state.day > c.weeks[i - 1].end) ||
      state.finished
    )
      events.push({ key: 'week-' + i + '-closing', week: i, type: 'closing' })
  }
  if (state.finished)
    events.push({ key: 'completion-summary', week: 9, type: 'summary' })
  return events
}
