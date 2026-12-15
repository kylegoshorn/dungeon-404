// Sprint 18 · Interpret a teacher's pacing-guide workbook (Quarter Setup, 6th/7th/8th Grade, Standards Key).
// Pure functions: no database, no network. Everything is read as data and every value is shown to the teacher
// for review before anything is saved. Blank cells stay blank — nothing is invented (no standards, rubrics,
// CFU or Canvas IDs, links or lesson text). Counts are computed from rows, never from summary/formula cells.
import { readXlsx, serialToDate, type CellValue, type ReadSheet } from '../sheets/xlsx-read.ts'

export const GRADES = ['6th', '7th', '8th'] as const
export type Grade = (typeof GRADES)[number]
import { OPENING_MODES, OPENING_LABEL, type OpeningMode } from './opening.ts'
export { OPENING_MODES, OPENING_LABEL, type OpeningMode }
export const ITEM_KINDS = ['lesson', 'makeup', 'boss', 'project', 'flex', 'activity'] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

export type Issue = { level: 'error' | 'warning' | 'info'; grade?: Grade; row?: number; message: string }

/** One curriculum row as read from a grade sheet. `row` is the 1-based spreadsheet row. */
export type CurriculumRow = {
  grade: Grade
  row: number
  sequence: number
  curriculumId: string | null
  date: string | null
  dateText: string
  dayNumber: number | null
  numbered: boolean
  sameDayAsPrevious: boolean
  world: string
  worldCarried: boolean
  title: string
  done: boolean
  kind: ItemKind
  tags: string[]
  openingRoutine: string
  bellWork: string
  openingMode: OpeningMode
  openingReason: string
  successCriteria: string
  objective: string
  agenda: string
  assessment: string
  standards: string
  teacherNotes: string
  gradingGuidance: string
  resources: string
  assessmentRef: string
  location: string
  locationSource: string
}

export type GradeSheet = {
  grade: Grade
  /** Instructional dates with no row for this grade (flex time the workbook leaves open). */
  openDates?: string[]
  sheet: string
  headerRow: number
  columns: Record<string, string>
  rows: CurriculumRow[]
  holidays: { date: string; title: string; row: number }[]
  counts: GradeCounts
}
export type GradeCounts = {
  total: number; numbered: number; unnumbered: number; flex: number; otherUnnumbered: number
  makeup: number; boss: number; optionalProject: number
  writtenRequired: number; writtenOptional: number; typing: number; otherOpening: number; noOpening: number
  withLocation: number; proposedDone: number
}
export type Quarter = {
  start: string | null; end: string | null; daysOff: string[]; daysOffSources: Record<string, string>
  instructionalDays: number | null; statedInstructionalDays: number | null
}
export type ParsedWorkbook = {
  quarter: Quarter
  grades: Partial<Record<Grade, GradeSheet>>
  standardsKey: { sheet: string; rows: string[][] } | null
  issues: Issue[]
  formulaCells: number
  sheetNames: string[]
}

// ---------------------------------------------------------------- column mapping
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9#]/g, '')
const COLUMNS: Record<string, string[]> = {
  done: ['done', 'complete', 'completed', 'finished'],
  date: ['date', 'planneddate', 'lessondate'],
  day: ['day#', 'day', 'daynumber', 'dayno', 'instructionalday'],
  world: ['world', 'gameworld', 'curriculumworld'],
  title: ['lessonactivity', 'lesson', 'activity', 'lessontitle', 'title', 'lessonandactivity'],
  opening: ['openingroutine', 'opening', 'openingactivity'],
  bellWork: ['bellwork', 'bellworkquestion', 'bellringer', 'warmup'],
  success: ['successlookslike', 'successcriteria', 'success'],
  objective: ['learningobjective', 'objective', 'objectives', 'learningobjectives', 'learningtarget'],
  agenda: ['mainlesson', 'agenda', 'mainlessonagenda', 'lessonagenda'],
  assessment: ['assessmentassignment', 'assessment', 'assignment', 'assignments', 'assessmentsassignments'],
  standards: ['standardswhatthismeansforme', 'standards', 'standardsstudentfacing', 'whatthismeansforme'],
  notes: ['teachernotes', 'notes', 'privatenotes'],
  // Optional future columns
  curriculumId: ['curriculumid', 'lessonid', 'curriculumkey', 'id'],
  gradingGuidance: ['gradingguidance', 'grading', 'rubricguidance'],
  openingMode: ['openingmode', 'bellworkmode', 'openingtype'],
  assessmentRef: ['assessmentreference', 'assessmentref', 'assessmentreferences', 'assessmentid'],
  resources: ['resourcelinks', 'resources', 'links', 'resourcelink', 'studentresources'],
  location: ['location', 'room', 'classroomlocation'],
}
const COLUMN_OF = new Map<string, string>()
for (const [key, names] of Object.entries(COLUMNS)) for (const n of names) COLUMN_OF.set(n, key)
// Standards text often begins "Standards — What This Means for Me"; also accept any header starting "standards".
const columnKey = (header: string) => COLUMN_OF.get(norm(header)) ?? (/^standards/i.test(header.trim()) ? 'standards' : /^teacher\s*notes/i.test(header.trim()) ? 'notes' : null)

// ---------------------------------------------------------------- cell helpers
const text = (v: CellValue | undefined): string => (v == null ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v)).replace(/\r\n?/g, '\n').trim()
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const iso = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null
}
/** Year for a month/day without a year, from the quarter's start (a quarter may cross New Year). */
function inferYear(month: number, hint: { year: number; month: number } | null) {
  if (!hint) return null
  return month < hint.month - 2 ? hint.year + 1 : hint.year
}
export function parseDateCell(v: CellValue | undefined, date1904: boolean, hint: { year: number; month: number } | null): string | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return v > 20000 && v < 80000 ? serialToDate(v, date1904) : null
  if (typeof v === 'boolean') return null
  const s = v.trim().replace(/^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s*/i, '')
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(s)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(s)
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : inferYear(+m[1], hint)
    return y ? iso(y, +m[1], +m[2]) : null
  }
  m = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i.exec(s)
  if (m) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1
    if (!mi) return null
    const y = m[3] ? +m[3] : inferYear(mi, hint)
    return y ? iso(y, mi, +m[2]) : null
  }
  m = /^(\d{1,2})\s+([a-z]{3,9})\.?(?:,?\s+(\d{4}))?$/i.exec(s)
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1
    if (!mi) return null
    const y = m[3] ? +m[3] : inferYear(mi, hint)
    return y ? iso(y, mi, +m[1]) : null
  }
  return null
}
const weekday = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay()
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
/** Weekdays from start to end inclusive, minus days off. */
export function instructionalDates(start: string, end: string, daysOff: Iterable<string>): string[] {
  const off = new Set(daysOff), out: string[] = []
  for (let d = start, i = 0; d <= end && i < 800; d = addDays(d, 1), i++) if (weekday(d) % 6 !== 0 && !off.has(d)) out.push(d)
  return out
}

// ---------------------------------------------------------------- classification
const NO_QUESTION = /^(n\/?a|none|no\b.*\bbell\s*work\b.*|no written\b.*|-+|—|–|\.)$/i
const HOLIDAY = /\b(no school|holiday|day off|school closed|closed|break|teacher (work|institute|in-?service)|professional development|pd day|snow day|e-?learning day)\b/i
function tagsFor(title: string, dayText: string): string[] {
  const t = `${title} ${dayText}`, tags: string[] = []
  if (/make[\s-]?up|catch[\s-]?up/i.test(t)) tags.push('makeup')
  if (/\bflex\b/i.test(t)) tags.push('flex')
  if (/boss/i.test(t)) tags.push('boss')
  if (/project|\bcreation\b|podcast|app planning/i.test(t)) tags.push('project')
  if (/if needed|optional/i.test(t)) tags.push('optional')
  if (/wrap[\s-]?up/i.test(t)) tags.push('wrap-up')
  if (/mid[\s-]?term|final exam|\bfinal\b|\bexam\b/i.test(t)) tags.push('exam')
  if (/orientation|syllabus|welcome/i.test(t)) tags.push('orientation')
  if (/\breview\b/i.test(t)) tags.push('review')
  // A flex day that lists "makeup, review or extension" as its uses is a flex day, not a makeup or review day.
  return tags.includes('flex') ? tags.filter(t => t !== 'makeup' && t !== 'review') : tags
}
function kindFor(numbered: boolean, tags: string[]): ItemKind {
  if (!numbered) return tags.includes('flex') ? 'flex' : 'activity'
  if (tags.includes('makeup')) return 'makeup'
  if (tags.includes('boss')) return 'boss'
  if (tags.includes('project')) return 'project'
  return 'lesson'
}
const MODE_WORDS: [RegExp, OpeningMode][] = [
  [/optional/i, 'written-optional'], [/typing/i, 'typing'], [/required|written|bell\s*work/i, 'written-required'],
  [/^(none|no)$/i, 'none'], [/other|activity/i, 'other'],
]
export function classifyOpening(grade: Grade, opening: string, bellWork: string, tags: string[], numbered: boolean, explicit: string) {
  let question = NO_QUESTION.test(bellWork.trim()) ? '' : bellWork.trim()
  if (explicit) {
    const hit = MODE_WORDS.find(([re]) => re.test(explicit))
    if (hit) return { mode: hit[1], reason: `Opening Mode column: “${explicit}”`, question: hit[1].startsWith('written') ? question : '' }
  }
  if (question && /^typing(\.com)?\b/i.test(question)) question = ''
  // "N/A" means no response is expected. "N/A — exam day" / "N/A — orientation" names the activity instead.
  const na = /^n\/?a\b\s*[-–—:]?\s*(.*)$/i
  const bellNa = na.exec(bellWork.trim()), openNa = na.exec(opening.trim())
  if (bellNa || (!question && openNa)) {
    const m = (bellNa ?? openNa)!, src = bellNa ? 'Bell Work' : 'Opening Routine'
    return m[1] ? { mode: 'other' as OpeningMode, reason: `${src} column: “${(bellNa ? bellWork : opening).trim().slice(0, 60)}” (no written response)`, question: '' }
      : { mode: 'none' as OpeningMode, reason: `${src} column: N/A`, question: '' }
  }
  if (!question && (/typing/i.test(opening) || (grade === '6th' && !opening)))
    return { mode: 'typing' as OpeningMode, reason: opening ? 'Opening routine mentions Typing.com' : 'Sixth grade with no written question', question: '' }
  if (question) {
    if (/\boptional\b/i.test(question) || /\boptional\b/i.test(opening) || (!numbered && tags.includes('wrap-up')))
      return { mode: 'written-optional' as OpeningMode, reason: !numbered && tags.includes('wrap-up') ? 'Unnumbered wrap-up activity' : 'Marked optional', question }
    return { mode: 'written-required' as OpeningMode, reason: 'Bell Work question present', question }
  }
  // “Bell Work” named as the routine but no question written: a numbered lesson still expects written Bell Work
  // (the preview warns that the question is blank); an unnumbered flex/activity row has no opening activity.
  if (/bell\s*work/i.test(opening) && !/\bno\b[^.]*bell\s*work/i.test(opening))
    return numbered ? { mode: 'written-required' as OpeningMode, reason: 'Opening routine is Bell Work but the question is blank', question: '' }
      : { mode: 'none' as OpeningMode, reason: 'Unnumbered row without a written question', question: '' }
  if (opening) return { mode: 'other' as OpeningMode, reason: `Opening routine without a written question: “${opening.slice(0, 60)}”`, question: '' }
  return { mode: 'none' as OpeningMode, reason: 'No opening routine or question', question: '' }
}
const LOCATION_LABEL = /\b(?:location|room)\s*[:\-–—]\s*([^\n;]{1,60})/i
const KNOWN_ROOMS = /\b(LGI)(?:\s+room)?\b/i
export function detectLocation(explicit: string, fields: [string, string][]): { location: string; source: string } {
  if (explicit) return { location: explicit.slice(0, 80), source: 'Location column' }
  for (const [label, value] of fields) {
    const m = LOCATION_LABEL.exec(value)
    if (m) return { location: m[1].split(/\s*[([]|\s+[-–—]\s+/)[0].trim().replace(/[.,]+$/, ''), source: label }
  }
  for (const [label, value] of fields) {
    const m = KNOWN_ROOMS.exec(value)
    if (m) return { location: `${m[1].toUpperCase()} Room`, source: label }
  }
  return { location: '', source: '' }
}
const DONE = /^(x|✓|✔|☑|yes|y|true|done|complete(d)?|finished)$/i

// ---------------------------------------------------------------- sheets
function gradeOfSheet(name: string): Grade | null {
  const m = /\b(6|7|8)(?:th)?\s*(?:grade|gr)\b|\bgrade\s*(6|7|8)\b/i.exec(name)
  const n = m?.[1] ?? m?.[2]
  return n ? (`${n}th` as Grade) : null
}
function findHeader(sheet: ReadSheet) {
  let best = { row: -1, score: 0, columns: {} as Record<number, string> }
  for (let r = 0; r < Math.min(25, sheet.rows.length); r++) {
    const columns: Record<number, string> = {}
    for (const [c, cell] of (sheet.rows[r] ?? []).entries()) {
      const key = typeof cell?.value === 'string' ? columnKey(cell.value) : null
      if (key && !Object.values(columns).includes(key)) columns[c] = key
    }
    const keys = Object.values(columns), score = keys.length
    if (score > best.score && (keys.includes('title') || keys.includes('date'))) best = { row: r, score, columns }
  }
  return best.score >= 3 ? best : null
}

function parseQuarterSheet(sheet: ReadSheet | undefined, date1904: boolean, issues: Issue[]) {
  const q = { start: null as string | null, end: null as string | null, labelled: new Map<string, string>(), unlabelled: new Map<string, string>(), stated: null as number | null }
  if (!sheet) return q
  const firstPass: { label: string; cells: CellValue[] }[] = sheet.rows.map(r => {
    const cells = r.map(c => c?.value ?? null)
    const label = text(cells.find(v => typeof v === 'string' && !parseDateCell(v, date1904, null)) ?? '')
    return { label, cells }
  })
  // Pass 1: start and end (needed as the year hint for month/day text).
  for (const { label, cells } of firstPass) {
    const dates = cells.map(v => parseDateCell(v, date1904, null)).filter(Boolean) as string[]
    if (!dates.length) continue
    if (!q.start && /\b(start|begin|first)\b/i.test(label)) q.start = dates[0]
    else if (!q.end && /\b(end|last)\b/i.test(label) && !/weekend/i.test(label)) q.end = dates[0]
  }
  const hint = q.start ? { year: +q.start.slice(0, 4), month: +q.start.slice(5, 7) } : null
  const OFF_LABEL = /(days?\s*off|no\s*school|holiday|closed|non[-\s]?instructional|break)/i
  // Column layout: a "Days off" heading with the dates listed in the cells below it (one date per row).
  // Those cells are read as one list, and any "January 18 | MLK Day — no school" note elsewhere names the date.
  const offCells = new Set<string>()
  const notes = new Map<string, string>()
  for (const { cells } of firstPass) for (let c = 0; c + 1 < cells.length; c++) {
    const a = cells[c], b = cells[c + 1]
    if (typeof a === 'string' && typeof b === 'string' && b.trim() && !parseDateCell(b, date1904, hint)) {
      const d = parseDateCell(a, date1904, hint); if (d) notes.set(d, `${a.trim()}: ${b.trim()}`.slice(0, 120))
    }
  }
  firstPass.forEach(({ cells }, r) => cells.forEach((v, c) => {
    if (typeof v !== 'string' || !OFF_LABEL.test(v)) return
    let blanks = 0
    for (let k = r + 1; k < firstPass.length && blanks < 40; k++) {
      const cell = firstPass[k].cells[c] ?? null
      const d = parseDateCell(cell, date1904, hint)
      if (d) { blanks = 0; offCells.add(`${k}:${c}`); if (d !== q.start && d !== q.end) q.labelled.set(d, notes.get(d) ?? `Days off list (Quarter Setup cell ${String.fromCharCode(65 + c)}${k + 1})`) }
      else if (typeof cell === 'string' && cell.trim()) break
      else blanks++
    }
  }))
  let inOffList = false
  for (const [r, { label: rawLabel, cells: allCells }] of firstPass.entries()) {
    const cells = allCells.map((v, c) => offCells.has(`${r}:${c}`) ? null : v)
    const label = rawLabel
    const dates = cells.map(v => parseDateCell(v, date1904, hint)).filter(Boolean) as string[]
    const isOffLabel = OFF_LABEL.test(label) && !offCells.size
    if (/(instructional|school)\s*days/i.test(label) && !/non|target|planned/i.test(label)) {
      const n = cells.find(v => typeof v === 'number' && v > 0 && v < 200)
      if (typeof n === 'number') q.stated = n
    }
    if (isOffLabel) inOffList = true
    else if (label && !dates.length) inOffList = false
    for (const d of dates) {
      if (d === q.start || d === q.end) continue
      const why = label || 'Quarter Setup'
      if (isOffLabel || inOffList) q.labelled.set(d, why)
      else q.unlabelled.set(d, why)
    }
  }
  if (!q.start || !q.end) issues.push({ level: 'warning', message: 'Quarter Setup: the quarter start or end date could not be found. Confirm the dates in the preview.' })
  return q
}

function parseStandards(sheet: ReadSheet | undefined) {
  if (!sheet) return null
  const rows = sheet.rows.map(r => r.map(c => text(c?.value))).filter(r => r.some(Boolean)).map(r => { while (r.length && !r[r.length - 1]) r.pop(); return r })
  return { sheet: sheet.name, rows: rows.slice(0, 500) }
}

function parseGradeSheet(grade: Grade, sheet: ReadSheet, date1904: boolean, hint: { year: number; month: number } | null, issues: Issue[]): GradeSheet | null {
  const header = findHeader(sheet)
  if (!header) { issues.push({ level: 'error', grade, message: `${sheet.name}: no header row with Date, Day #, Lesson / Activity columns was found.` }); return null }
  const colOf: Record<string, number> = {}
  for (const [c, key] of Object.entries(header.columns)) colOf[key] = Number(c)
  for (const need of ['date', 'day', 'title']) if (colOf[need] == null) issues.push({ level: 'warning', grade, message: `${sheet.name}: no “${need === 'day' ? 'Day #' : need === 'title' ? 'Lesson / Activity' : 'Date'}” column.` })
  const columns: Record<string, string> = {}
  for (const [key, c] of Object.entries(colOf)) columns[key] = text(sheet.rows[header.row]?.[c]?.value)
  const headerNorm = (sheet.rows[header.row] ?? []).map(c => norm(text(c?.value)))
  const rows: CurriculumRow[] = []
  const holidays: GradeSheet['holidays'] = []
  let lastWorld = '', lastDate: string | null = null
  const get = (r: ReadSheet['rows'][number], key: string) => (colOf[key] == null ? '' : text(r[colOf[key]]?.value))
  for (let i = header.row + 1; i < sheet.rows.length; i++) {
    const r = sheet.rows[i] ?? [], rowNo = i + 1
    // The Done checkbox column (an unchecked FALSE) is not content.
    const cells = r.map((c, k) => k === colOf.done && typeof c?.value === 'boolean' ? '' : text(c?.value))
    if (!cells.some(Boolean)) continue
    if (cells.map(norm).filter(Boolean).every((v, k) => headerNorm.includes(v)) && cells.filter(Boolean).length >= 3) continue // repeated header
    const title = get(r, 'title'), dayText = get(r, 'day')
    const dateCell = colOf.date == null ? undefined : r[colOf.date]?.value
    const date = parseDateCell(dateCell ?? null, date1904, hint)
    const dayMatch = /^(?:day\s*#?\s*)?(\d{1,3})$/i.exec(dayText.trim())
    const dayNumber = dayMatch ? Number(dayMatch[1]) : typeof r[colOf.day]?.value === 'number' && Number.isInteger(r[colOf.day]!.value) ? (r[colOf.day]!.value as number) : null
    const content = ['opening', 'bellWork', 'success', 'objective', 'agenda', 'assessment', 'standards', 'notes'].some(k => get(r, k))
    if (!title && !date && dayNumber == null) {
      const only = cells.filter(Boolean)
      if (only.length === 1 && !content) {
        if (/world/i.test(only[0])) lastWorld = only[0]
        issues.push({ level: 'info', grade, row: rowNo, message: `Section label “${only[0].slice(0, 60)}” skipped.` })
      } else issues.push({ level: 'warning', grade, row: rowNo, message: 'Row has content but no date, day number or lesson title; it was not imported.' })
      continue
    }
    if (dateCell != null && dateCell !== '' && !date) issues.push({ level: 'warning', grade, row: rowNo, message: `Date “${text(dateCell)}” could not be read.` })
    if (dayNumber == null && HOLIDAY.test(title) && !content) {
      if (date) holidays.push({ date, title, row: rowNo })
      else issues.push({ level: 'info', grade, row: rowNo, message: `“${title}” looks like a day off but has no date.` })
      continue
    }
    if (!title) issues.push({ level: 'error', grade, row: rowNo, message: 'Lesson / Activity title is blank.' })
    let world = get(r, 'world'), worldCarried = false
    if (world) lastWorld = world
    else if (lastWorld) { world = lastWorld; worldCarried = true }
    const numbered = dayNumber != null
    // An unnumbered row's World column often names its role ("Quarter Flex / Wrap-Up"); a numbered row's World is just its world.
    const tags = tagsFor(numbered ? title : `${title} ${get(r, 'world')}`, dayText)
    const opening = get(r, 'opening'), rawBell = get(r, 'bellWork')
    const cls = classifyOpening(grade, opening, rawBell, tags, numbered, get(r, 'openingMode'))
    const notes = get(r, 'notes')
    const loc = detectLocation(get(r, 'location'), [['Lesson / Activity', title], ['Main Lesson', get(r, 'agenda')], ['Assessment / Assignment', get(r, 'assessment')], ['Opening Routine', opening], ['Teacher Notes', notes]])
    const id = get(r, 'curriculumId')
    const doneText = get(r, 'done')
    const doneCell = colOf.done == null ? null : r[colOf.done]?.value
    rows.push({
      grade, row: rowNo, sequence: rows.length + 1, curriculumId: id && /^[A-Za-z0-9._:-]{1,64}$/.test(id) ? id : null,
      date, dateText: text(dateCell ?? null), dayNumber, numbered, sameDayAsPrevious: Boolean(date && date === lastDate),
      world, worldCarried, title, done: doneCell === true || DONE.test(doneText), kind: kindFor(numbered, tags), tags,
      openingRoutine: opening, bellWork: cls.question, openingMode: cls.mode, openingReason: cls.reason,
      successCriteria: get(r, 'success'), objective: get(r, 'objective'), agenda: get(r, 'agenda'), assessment: get(r, 'assessment'),
      standards: get(r, 'standards'), teacherNotes: notes, gradingGuidance: get(r, 'gradingGuidance'), resources: get(r, 'resources'),
      assessmentRef: get(r, 'assessmentRef'), location: loc.location, locationSource: loc.source,
    })
    if (id && !rows[rows.length - 1].curriculumId) issues.push({ level: 'warning', grade, row: rowNo, message: `Curriculum ID “${id.slice(0, 40)}” has unsupported characters and was ignored.` })
    if (date) lastDate = date
  }
  return { grade, sheet: sheet.name, headerRow: header.row + 1, columns, rows, holidays, counts: countRows(rows) }
}

export function countRows(rows: CurriculumRow[]): GradeCounts {
  const c = (f: (r: CurriculumRow) => boolean) => rows.filter(f).length
  return {
    total: rows.length, numbered: c(r => r.numbered), unnumbered: c(r => !r.numbered),
    flex: c(r => !r.numbered && r.kind === 'flex'), otherUnnumbered: c(r => !r.numbered && r.kind !== 'flex'),
    makeup: c(r => r.tags.includes('makeup')), boss: c(r => r.tags.includes('boss')), optionalProject: c(r => r.tags.includes('optional') && r.tags.includes('project')),
    writtenRequired: c(r => r.openingMode === 'written-required'), writtenOptional: c(r => r.openingMode === 'written-optional'),
    typing: c(r => r.openingMode === 'typing'), otherOpening: c(r => r.openingMode === 'other'), noOpening: c(r => r.openingMode === 'none'),
    withLocation: c(r => Boolean(r.location)), proposedDone: c(r => r.done),
  }
}

// ---------------------------------------------------------------- validation
function validate(wb: ParsedWorkbook, unlabelled: Map<string, string>) {
  const { quarter, issues } = wb
  const scheduled = new Set<string>()
  for (const g of Object.values(wb.grades)) for (const r of g!.rows) if (r.date) scheduled.add(r.date)
  // Dates on the Quarter Setup sheet without a label become days off only when no grade schedules them.
  for (const [d, why] of unlabelled) {
    if (quarter.start && quarter.end && d >= quarter.start && d <= quarter.end && weekday(d) % 6 !== 0 && !scheduled.has(d) && !quarter.daysOff.includes(d)) {
      quarter.daysOff.push(d); quarter.daysOffSources[d] = `${why} (no lessons scheduled)`
    }
  }
  for (const g of Object.values(wb.grades)) for (const h of g!.holidays) if (!quarter.daysOff.includes(h.date)) {
    quarter.daysOff.push(h.date); quarter.daysOffSources[h.date] = `${g!.sheet} row ${h.row}: ${h.title}`
  }
  quarter.daysOff.sort()
  const off = new Set(quarter.daysOff)
  if (quarter.start && quarter.end) {
    quarter.instructionalDays = instructionalDates(quarter.start, quarter.end, off).length
    if (quarter.statedInstructionalDays != null && quarter.statedInstructionalDays !== quarter.instructionalDays)
      issues.push({ level: 'warning', message: `Quarter Setup states ${quarter.statedInstructionalDays} instructional days; the dates and days off give ${quarter.instructionalDays}. Review the days off.` })
  }
  for (const g of Object.values(wb.grades)) {
    const grade = g!.grade, byDay = new Map<number, number>(), byId = new Map<string, number>(), byDate = new Map<string, CurriculumRow[]>()
    let prev: string | null = null
    for (const r of g!.rows) {
      if (r.dayNumber != null) { if (byDay.has(r.dayNumber)) issues.push({ level: 'error', grade, row: r.row, message: `Day ${r.dayNumber} is also on row ${byDay.get(r.dayNumber)} (duplicate day number).` }); else byDay.set(r.dayNumber, r.row) }
      if (r.curriculumId) { if (byId.has(r.curriculumId)) issues.push({ level: 'error', grade, row: r.row, message: `Curriculum ID ${r.curriculumId} is also on row ${byId.get(r.curriculumId)}.` }); else byId.set(r.curriculumId, r.row) }
      if (r.date) {
        byDate.set(r.date, [...(byDate.get(r.date) ?? []), r])
        if (weekday(r.date) % 6 === 0) issues.push({ level: 'warning', grade, row: r.row, message: `${r.date} is a weekend.` })
        if (off.has(r.date)) issues.push({ level: 'warning', grade, row: r.row, message: `${r.date} is a day off (${quarter.daysOffSources[r.date] ?? 'Quarter Setup'}).` })
        if (quarter.start && quarter.end && (r.date < quarter.start || r.date > quarter.end)) issues.push({ level: 'warning', grade, row: r.row, message: `${r.date} is outside the quarter.` })
        if (prev && r.date < prev) issues.push({ level: 'warning', grade, row: r.row, message: `${r.date} is earlier than the row above (${prev}).` })
        prev = r.date
      } else if (r.numbered) issues.push({ level: 'warning', grade, row: r.row, message: `Day ${r.dayNumber} has no date; it will be scheduled by sequence.` })
      if (r.openingMode === 'written-required' && !r.bellWork) issues.push({ level: 'warning', grade, row: r.row, message: 'Marked as written Bell Work but the question is blank.' })
      if (r.numbered && r.kind === 'lesson') {
        const missing = [['Learning Objective', r.objective], ['Success Looks Like', r.successCriteria], ['Main Lesson', r.agenda]].filter(([, v]) => !v).map(([k]) => k)
        if (missing.length) issues.push({ level: 'info', grade, row: r.row, message: `Blank: ${missing.join(', ')} (left blank; nothing is filled in).` })
      }
    }
    for (const [d, rs] of byDate) if (rs.filter(r => r.numbered).length > 1) issues.push({ level: 'warning', grade, row: rs[1].row, message: `${d}: ${rs.filter(r => r.numbered).length} numbered lessons share one date (calendar conflict).` })
    const days = [...byDay.keys()].sort((a, b) => a - b)
    for (let i = 1; i <= (days.at(-1) ?? 0); i++) if (!byDay.has(i)) issues.push({ level: 'warning', grade, message: `${g!.sheet}: Day ${i} is missing from the sequence.` })
    // School days with no row at all: the workbook leaves them open (e.g. "38 planned · +6 flex days").
    if (quarter.start && quarter.end) {
      const open = instructionalDates(quarter.start, quarter.end, off).filter(d => !byDate.has(d))
      g!.openDates = open
      if (open.length) issues.push({ level: 'info', grade, message: `${open.length} school day${open.length === 1 ? '' : 's'} with no lesson in the workbook (${open.join(', ')}): open flex time. Undated flex or wrap-up rows are suggested for the first of these; nothing else is added.` })
    }
    const carried = g!.rows.filter(r => r.worldCarried).length
    if (carried) issues.push({ level: 'info', grade, message: `${carried} rows had a blank World cell (usually a merged cell) and use the World above.` })
  }
}

// ---------------------------------------------------------------- entry point
export function parsePacingWorkbook(bytes: Buffer | Uint8Array): ParsedWorkbook {
  const book = readXlsx(bytes)
  const issues: Issue[] = book.warnings.map(message => ({ level: 'info' as const, message }))
  const formulaCells = book.sheets.reduce((n, s) => n + s.formulaCells, 0)
  if (formulaCells) issues.push({ level: 'info', message: `${formulaCells} formula cells were read as their stored values; no formula was evaluated and no totals were taken from them.` })
  const quarterSheet = book.sheets.find(s => /quarter|setup|calendar/i.test(s.name))
  const standardsSheet = book.sheets.find(s => /standard/i.test(s.name))
  const q = parseQuarterSheet(quarterSheet, book.date1904, issues)
  if (!quarterSheet) issues.push({ level: 'warning', message: 'No “Quarter Setup” sheet was found.' })
  if (!standardsSheet) issues.push({ level: 'info', message: 'No “Standards Key” sheet was found.' })
  const hint = q.start ? { year: +q.start.slice(0, 4), month: +q.start.slice(5, 7) } : null
  const grades: ParsedWorkbook['grades'] = {}
  for (const s of book.sheets) {
    const grade = gradeOfSheet(s.name)
    if (!grade) continue
    if (grades[grade]) { issues.push({ level: 'warning', grade, message: `More than one ${grade} grade sheet; “${s.name}” was ignored.` }); continue }
    const parsed = parseGradeSheet(grade, s, book.date1904, hint, issues)
    if (parsed) grades[grade] = parsed
  }
  if (!Object.keys(grades).length) issues.push({ level: 'error', message: 'No grade sheets (“6th Grade”, “7th Grade”, “8th Grade”) were found.' })
  const daysOff = [...q.labelled.keys()].filter(d => (!q.start || d >= q.start) && (!q.end || d <= q.end))
  const wb: ParsedWorkbook = {
    quarter: { start: q.start, end: q.end, daysOff, daysOffSources: Object.fromEntries(daysOff.map(d => [d, q.labelled.get(d)!])), instructionalDays: null, statedInstructionalDays: q.stated },
    grades, standardsKey: parseStandards(standardsSheet), issues, formulaCells, sheetNames: book.sheets.map(s => s.name),
  }
  validate(wb, q.unlabelled)
  for (const g of Object.values(grades)) g!.counts = countRows(g!.rows)
  return wb
}
