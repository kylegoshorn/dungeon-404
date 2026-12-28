// Classroom experience Phase C · pure academic-calendar rules (shared by the server and the teacher's calendar; no database).
// Dates are school dates (YYYY-MM-DD) in America/Indiana/Indianapolis; "today" always comes from schoolDate().

export const CLOSURE_KINDS = ['holiday', 'break', 'teacher-workday', 'weather-closure', 'school-closure', 'non-instructional'] as const
export const MODIFIED_KINDS = ['wednesday', 'two-hour-delay', 'normal', 'custom'] as const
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
  normal: 'Normal schedule',
  custom: 'Custom schedule',
}

/** Two-word tag for the month grid (the full label is in the day's accessible name). */
export const KIND_TAG: Record<ExceptionKind, string> = {
  holiday: 'Holiday', break: 'Break', 'teacher-workday': 'Workday', 'weather-closure': 'Weather', 'school-closure': 'Closed',
  'non-instructional': 'No class', wednesday: 'Wed sched', 'two-hour-delay': '2-hr delay', normal: 'Normal', custom: 'Custom',
}

export const CALENDAR_GRADES = ['6th', '7th', '8th'] as const
/** Whom a day setting is for: everyone (neither field), one grade, or one class. The narrower setting wins. */
export type DayScope = { grade?: string; classroomId?: string }
export type CalendarException = DayScope & { day: string; kind: ExceptionKind; label: string; customType: string | null }
/** kind null removes the exception on that day for that scope (and for the narrower scopes inside it). */
export type ExceptionChange = DayScope & { day: string; kind: ExceptionKind | null; label?: string; customType?: string | null }
export const scopeKey = (s: DayScope) => (s.classroomId ? `c:${s.classroomId}` : s.grade ? `g:${s.grade}` : '')
const scopeOf = (s: DayScope): DayScope => (s.classroomId ? { classroomId: s.classroomId } : s.grade ? { grade: s.grade } : {})

export const isClosure = (k: string): boolean => (CLOSURE_KINDS as readonly string[]).includes(k)
export const isModified = (k: string): boolean => (MODIFIED_KINDS as readonly string[]).includes(k)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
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
    if (c.grade != null && !(CALENDAR_GRADES as readonly string[]).includes(c.grade as string)) throw Error('Choose a valid grade')
    if (c.classroomId != null && (typeof c.classroomId !== 'string' || !UUID.test(c.classroomId))) throw Error('Choose a valid class')
    if (c.grade != null && c.classroomId != null) throw Error('Choose one grade or one class, not both')
    const scope = scopeOf({ grade: c.grade as string | undefined, classroomId: c.classroomId as string | undefined })
    const key = `${day}|${scopeKey(scope)}`
    if (seen.has(key)) throw Error(`${day} is listed twice`)
    seen.add(key)
    if (day < today) throw Error(`${day} is in the past. Past days are teaching history and cannot be changed.`)
    if (isWeekend(day)) throw Error(`${day} is a weekend. Weekends are already non-instructional.`)
    if (c.kind === null) { out.push({ day, kind: null, ...scope }); continue }
    if (typeof c.kind !== 'string' || !(EXCEPTION_KINDS as readonly string[]).includes(c.kind)) throw Error(`Choose a day type for ${day}`)
    const label = typeof c.label === 'string' ? c.label.trim() : ''
    if (label.length > 80) throw Error('Keep each note under 80 characters')
    const customType = c.kind === 'custom' ? (typeof c.customType === 'string' ? c.customType.trim() : '') : null
    if (c.kind === 'custom' && (!customType || customType.length > 40)) throw Error(`Choose the custom bell schedule for ${day}`)
    out.push({ day, kind: c.kind as ExceptionKind, label, customType, ...scope })
  }
  return out
}

/** The exception list after applying changes (sorted by date). A setting replaces the one for the same scope and every
 *  narrower one inside it: "all grades" means all grades, and a grade setting covers its classes. */
export function applyChanges(current: CalendarException[], changes: ExceptionChange[], gradeOfClass: (id: string) => string | undefined = () => undefined): CalendarException[] {
  let list = [...current]
  const width = (c: DayScope) => (c.classroomId ? 2 : c.grade ? 1 : 0)
  for (const c of [...changes].sort((a, b) => width(a) - width(b))) {
    const inside = (e: CalendarException) => e.day === c.day && (c.classroomId ? e.classroomId === c.classroomId
      : c.grade ? e.grade === c.grade || Boolean(e.classroomId && gradeOfClass(e.classroomId) === c.grade) : true)
    list = list.filter(e => !inside(e))
    if (c.kind !== null) list.push({ day: c.day, kind: c.kind, label: c.label ?? '', customType: c.kind === 'custom' ? c.customType ?? null : null, ...scopeOf(c) })
  }
  return list.sort((a, b) => a.day.localeCompare(b.day) || scopeKey(a).localeCompare(scopeKey(b)))
}

/** The setting that counts for one class on one day: its own, else its grade's, else everyone's. */
export function exceptionFor(list: CalendarException[], day: string, grade: string, classroomId?: string): CalendarException | undefined {
  const on = list.filter(e => e.day === day)
  return (classroomId ? on.find(e => e.classroomId === classroomId) : undefined) ?? on.find(e => e.grade === grade) ?? on.find(e => !e.grade && !e.classroomId)
}

export const sameException = (a: CalendarException | undefined, b: CalendarException | undefined) =>
  (!a && !b) || Boolean(a && b && scopeKey(a) === scopeKey(b) && a.kind === b.kind && a.label === b.label && (a.customType ?? null) === (b.customType ?? null))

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
export function bellKindFor(e: CalendarException | undefined): { kind: 'automatic' | 'normal' | 'none' | 'wednesday' | 'delay' } | { custom: string } {
  if (!e) return { kind: 'automatic' }
  if (isClosure(e.kind)) return { kind: 'none' }
  if (e.kind === 'wednesday') return { kind: 'wednesday' }
  if (e.kind === 'two-hour-delay') return { kind: 'delay' }
  if (e.kind === 'normal') return { kind: 'normal' }
  return { custom: e.customType ?? '' }
}

// ---------------------------------------------------------------- lesson dates: school closures and grade closures

/** Days on which lessons do not happen, derived from the day settings. A day everyone is off belongs to the shared quarter;
 *  a day only some grades are off belongs to those grades' class plans. One class being off never moves the grade's shared
 *  lesson dates: that class is listed as still needing the lesson. */
export function lessonClosures(list: CalendarException[], grades: readonly string[] = CALENDAR_GRADES) {
  const quarter = new Set<string>(), byGrade: Record<string, Set<string>> = Object.fromEntries(grades.map(g => [g, new Set<string>()]))
  for (const day of new Set(list.map(e => e.day))) {
    const school = list.find(e => e.day === day && !e.grade && !e.classroomId)
    const off = grades.map(g => { const e = list.find(x => x.day === day && x.grade === g) ?? school; return Boolean(e && isClosure(e.kind)) })
    // A class that has school on a day the others are off needs the day to be open in the shared quarter.
    const reopened = list.some(e => e.day === day && e.classroomId && !isClosure(e.kind))
    if (school && isClosure(school.kind) && off.every(Boolean) && !reopened) quarter.add(day)
    else grades.forEach((g, i) => { if (off[i]) byGrade[g].add(day) })
  }
  return { quarter, byGrade }
}

// ---------------------------------------------------------------- what a day looks like (month view)

export type DayState = 'automatic' | 'late-start' | 'off' | 'delay' | 'normal' | 'wednesday' | 'custom' | 'no-lesson'
export const STATE_LABEL: Record<DayState, string> = {
  automatic: 'Normal schedule (automatic)', 'late-start': 'Wednesday late start (automatic)', off: 'Off', delay: 'Two-hour delay',
  normal: 'Normal schedule', wednesday: 'Wednesday late start', custom: 'Custom bell schedule', 'no-lesson': 'Bell Work only, no lesson',
}
export const STATE_TAG: Record<DayState, string> = {
  automatic: '', 'late-start': 'Late start', off: 'Off', delay: '2-hr delay', normal: 'Normal', wednesday: 'Late start', custom: 'Custom', 'no-lesson': 'No lesson',
}
export type ClassDays = { id: string; name: string; grade: string; /** bell override per day; null when the class has no bell times */ bell: Record<string, string> | null; quarterOff: string[]; extraOff: string[]; seasonOff: string[] }
export type ClassDay = { id: string; name: string; grade: string; state: DayState; source: 'week' | 'calendar' | 'bell-work' | 'quarter' | 'season'; note: string }
/** The real state of one class on one day, read from the systems that decide it, with the calendar setting that explains it. */
export function classDay(c: ClassDays, day: string, list: CalendarException[]): ClassDay {
  const e = exceptionFor(list, day, c.grade, c.id), note = e?.label ?? '', base = { id: c.id, name: c.name, grade: c.grade, note }
  const auto: DayState = weekday(day) === 3 ? 'late-start' : 'automatic'
  if (isWeekend(day)) return { ...base, state: 'off', source: 'week' }
  if (c.seasonOff.includes(day)) return { ...base, state: 'off', source: 'season' }
  if (c.quarterOff.includes(day)) return { ...base, state: 'off', source: e && isClosure(e.kind) ? 'calendar' : 'quarter' }
  const wanted: DayState | null = !e ? null : isClosure(e.kind) ? 'off' : e.kind === 'two-hour-delay' ? 'delay' : (e.kind as DayState)
  if (!c.bell) return wanted ? { ...base, state: wanted, source: 'calendar' } : { ...base, state: c.extraOff.includes(day) ? 'no-lesson' : auto, source: c.extraOff.includes(day) ? 'quarter' : 'week' }
  const bell = c.bell[day] as DayState | undefined, state = bell ?? auto
  if (bell !== 'off' && c.extraOff.includes(day)) return { ...base, state: 'no-lesson', source: 'quarter' }
  return { ...base, state, source: !bell ? 'week' : wanted === bell ? 'calendar' : 'bell-work' }
}

// ---------------------------------------------------------------- school years and quarters

export type QuarterSlot = { number: number; start: string | null; end: string | null; curriculumQuarterId: string | null }
export const schoolYearName = (startYear: number) => `${startYear}–${startYear + 1} School Year`
/** The school year a date belongs to: July starts the next one. */
export const schoolYearOf = (day: string) => Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 7 ? 1 : 0)
/** Missing dates are allowed (a future quarter). Dates that are entered must be real, inside the school year, in order and without overlaps. */
export function validateSlots(startYear: number, slots: QuarterSlot[]): QuarterSlot[] {
  if (!Number.isInteger(startYear) || startYear < 2000 || startYear > 2100) throw Error('Choose a valid school year')
  if (slots.length !== 4 || slots.some((s, i) => s.number !== i + 1)) throw Error('Every school year has four quarters')
  const first = `${startYear}-07-01`, last = `${startYear + 1}-07-31`
  let prev: { number: number; day: string; what: string } | null = null
  for (const s of slots) {
    const n = `Quarter ${s.number}`
    for (const [d, what] of [[s.start, 'start'], [s.end, 'end']] as const) if (d != null) {
      if (!validDay(d)) throw Error(`${n}: enter a valid ${what} date`)
      if (d < first || d > last) throw Error(`${n}: the ${what} date is outside the ${schoolYearName(startYear)}`)
    }
    if (s.start && s.end && s.start >= s.end) throw Error(`${n}: the end date must be after the start date`)
    for (const [d, what] of [[s.start, 'starts'], [s.end, 'ends']] as const) if (d) {
      if (prev && prev.number !== s.number && d <= prev.day) throw Error(`${n} ${what} on ${d}, but Quarter ${prev.number} ${prev.what} on ${prev.day}. Quarters must follow each other without overlapping.`)
      prev = { number: s.number, day: d, what }
    }
  }
  const linked = slots.map(s => s.curriculumQuarterId).filter(Boolean)
  if (new Set(linked).size !== linked.length) throw Error('Choose each curriculum quarter only once')
  return slots
}
