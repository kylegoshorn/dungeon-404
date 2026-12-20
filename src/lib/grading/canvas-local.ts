// Local-only Canvas mapping and grade-file builder. Runs in the TEACHER'S BROWSER (and in unit tests):
// no imports from server code, no network, no storage. Canvas names, Canvas IDs and SIS identifiers stay in
// memory and in files the teacher downloads; they are never sent to Dungeon 404.

export const CANVAS_IDENTITY = ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section'] as const
export const POINTS_POSSIBLE = 10

export type CanvasStudent = { student: string; id: string; sisUser: string; sisLogin: string; section: string; firstName: string; lastName: string; lastInitial: string }
export type Gradebook = { header: string[]; assignments: string[]; students: CanvasStudent[]; pointsPossible: Record<string, string> }
export type DungeonStudent = { id: string; firstName: string; lastInitial: string; grade: string; period: string; submitted: number; required: number; excused: number; missing: number }
export type MappingEntry = { canvasId: string; sisUser: string; sisLogin: string; student: string; section: string; dungeonId: string }
export type MappingFile = { kind: 'd404-canvas-mapping'; version: 1; savedAt: string; entries: MappingEntry[] }
export type GeminiRow = { line: number; student: string; firstName: string; lastInitial: string; period: string; daysCompleted: string; grade: string; flags: string }

/** Strict RFC 4180 CSV parser (quoted fields, doubled quotes, CRLF/LF, line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false; let closed = false
  const src = text.replace(/^﻿/, '')
  const end = () => { row.push(cell); out.push(row); row = []; cell = ''; closed = false }
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else { quoted = false; closed = true } } else cell += c
    } else if (c === '"') { if (cell || closed) throw new Error('Invalid CSV quoting'); quoted = true }
    else if (c === ',') { row.push(cell); cell = ''; closed = false }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; end() }
    else { if (closed) throw new Error('Invalid CSV quoting'); cell += c }
  }
  if (quoted) throw new Error('The CSV has an unclosed quoted field')
  if (cell || row.length || closed) end()
  return out.filter(r => r.some(v => v.trim() !== ''))
}

const csvCell = (v: string) => (/[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v)

/** Canvas "Last, First Middle" → first name (first token of the given names) and last initial. */
export function splitCanvasName(student: string) {
  const [last, given] = student.includes(',') ? [student.slice(0, student.indexOf(',')), student.slice(student.indexOf(',') + 1)] : ['', student]
  const firstName = given.trim().split(/\s+/u)[0] ?? ''
  const lastName = last.trim()
  return { firstName, lastName, lastInitial: ([...lastName][0] ?? '').toUpperCase() }
}

/** Reads a Canvas gradebook export. Skips the "Points Possible" row and Canvas's "Student, Test" row. */
export function parseGradebook(text: string): Gradebook {
  const rows = parseCsv(text)
  if (rows.length < 2) throw new Error('The gradebook needs a header row and at least one student')
  const header = rows[0].map(h => h.trim())
  CANVAS_IDENTITY.forEach((h, i) => { if (header[i] !== h) throw new Error(`Not a Canvas gradebook export: column ${i + 1} should be "${h}"`) })
  const assignments = header.slice(5).filter(h => /\(\d+\)\s*$/.test(h))
  const pointsRow = rows.slice(1).find(r => /^points possible$/i.test((r[0] ?? '').trim()))
  const pointsPossible = Object.fromEntries(assignments.map(a => [a, (pointsRow?.[header.indexOf(a)] ?? '').trim()]))
  const students: CanvasStudent[] = []
  const seen = new Set<string>()
  for (const r of rows.slice(1)) {
    const student = (r[0] ?? '').trim()
    if (/^points possible$/i.test(student) || /^student,\s*test$/i.test(student) || !student) continue
    const id = (r[1] ?? '').trim()
    if (!/^\d{1,20}$/.test(id)) throw new Error(`Row for ${student}: the Canvas ID is missing or invalid`)
    if (seen.has(id)) throw new Error(`Canvas ID ${id} appears twice in the gradebook`)
    seen.add(id)
    students.push({ student, id, sisUser: (r[2] ?? '').trim(), sisLogin: (r[3] ?? '').trim(), section: (r[4] ?? '').trim(), ...splitCanvasName(student) })
  }
  return { header, assignments, students, pointsPossible }
}

/** Whole-number period mentioned in a Canvas section name ("Period 3", "P03 Computer Science", "3rd Period"). */
export function sectionPeriod(section: string): string | null {
  const m = /\b(?:period|per\.?|p)\s*0*(\d{1,3})\b/i.exec(section) ?? /\b0*(\d{1,3})(?:st|nd|rd|th)\s+period\b/i.exec(section)
  return m ? String(Number(m[1])) : null
}

const key = (first: string, initial: string) => `${first.normalize('NFC').toLocaleLowerCase()}|${initial.toUpperCase()}`

/**
 * Suggestions for the teacher to confirm, never applied automatically. A Canvas student gets a suggestion
 * only when exactly one Dungeon 404 student has the same first name, last initial and (when the section names
 * a period) period, and no other Canvas student would get the same one. Everything else is "review".
 */
export function suggestMappings(gb: Gradebook, roster: DungeonStudent[]) {
  const raw = gb.students.map(c => {
    const period = sectionPeriod(c.section)
    const options = roster.filter(d => key(d.firstName, d.lastInitial) === key(c.firstName, c.lastInitial) && (!period || String(Number(d.period)) === period))
    return { canvas: c, options, suggestion: options.length === 1 ? options[0].id : null }
  })
  const claimed = raw.reduce((m, r) => (r.suggestion ? m.set(r.suggestion, (m.get(r.suggestion) ?? 0) + 1) : m), new Map<string, number>())
  return raw.map(r => {
    const reason = r.options.length > 1 ? 'Several Dungeon 404 students share this first name and last initial: choose by hand'
      : !r.options.length ? 'No Dungeon 404 student with this first name and last initial: choose by hand or leave unmapped'
      : (claimed.get(r.suggestion!) ?? 0) > 1 ? 'Another Canvas student would match the same Dungeon 404 student: choose by hand' : ''
    return { ...r, suggestion: reason ? null : r.suggestion, reason }
  })
}

/** Confirmed mappings must be one-to-one in both directions. */
export function validateMapping(entries: MappingEntry[]) {
  const byCanvas = new Set<string>(), byDungeon = new Set<string>()
  for (const e of entries) {
    if (byCanvas.has(e.canvasId)) throw new Error(`Canvas ID ${e.canvasId} is mapped twice`)
    if (byDungeon.has(e.dungeonId)) throw new Error('One Dungeon 404 student is mapped to two Canvas students')
    byCanvas.add(e.canvasId); byDungeon.add(e.dungeonId)
  }
  return entries
}

export function mappingFile(entries: MappingEntry[], now = new Date()): MappingFile {
  return { kind: 'd404-canvas-mapping', version: 1, savedAt: now.toISOString(), entries: validateMapping(entries) }
}
export function readMappingFile(text: string): MappingEntry[] {
  const f = JSON.parse(text) as MappingFile
  if (f?.kind !== 'd404-canvas-mapping' || f.version !== 1 || !Array.isArray(f.entries)) throw new Error('Not a Dungeon 404 Canvas mapping file')
  return validateMapping(f.entries.filter(e => e && typeof e.canvasId === 'string' && typeof e.dungeonId === 'string'))
}

/** Normalizes a teacher/Gemini grade: a number 0–10 (up to 2 decimals) or EX. Anything else is refused. */
export function cleanGrade(v: string): string {
  const s = v.trim().toUpperCase()
  if (s === 'EX') return 'EX'
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(s) || Number(s) > POINTS_POSSIBLE) throw new Error(`"${v}" is not a grade out of ${POINTS_POSSIBLE} or EX`)
  return String(Number(s))
}

/**
 * Parses Gemini's Markdown grading table(s). Needs columns for Student, Period and the suggested Canvas
 * grade; Days Completed and flag columns are kept for review. Student cells are "First L." (the minimized
 * CSV has nothing more). Rows are suggestions for the teacher, never grades.
 */
export function parseGeminiMarkdown(md: string): GeminiRow[] {
  const out: GeminiRow[] = []
  let cols: string[] | null = null
  md.split(/\r?\n/).forEach((line, n) => {
    const t = line.trim()
    if (!t.startsWith('|')) { cols = null; return }
    const cells = t.replace(/^\||\|$/g, '').split('|').map(c => c.trim().replace(/\*\*/g, ''))
    if (cells.every(c => /^:?-{2,}:?$/.test(c))) return
    if (!cols) { cols = cells.map(c => c.toLowerCase()); return }
    const at = (re: RegExp) => { const i = cols!.findIndex(c => re.test(c)); return i >= 0 ? cells[i] ?? '' : '' }
    const student = at(/^student|name/)
    const grade = at(/canvas|grade|score/)
    if (!student || !grade || !cols.some(c => /period/.test(c))) return
    const m = /^(.+?)\s+(\p{L})\.?$/u.exec(student)
    out.push({ line: n + 1, student, firstName: m?.[1] ?? student, lastInitial: (m?.[2] ?? '').toUpperCase(), period: String(Number(at(/period/).replace(/\D/g, '')) || ''),
      daysCompleted: at(/days/), grade, flags: cols.map((c, i) => (/flag|integrity|effort|review|note/.test(c) ? cells[i] : '')).filter(Boolean).join(' · ') })
  })
  return out
}

/** Match Gemini rows to Dungeon 404 students in one grade. Ambiguous or unknown names are returned for manual review. */
export function matchGemini(rows: GeminiRow[], roster: DungeonStudent[], grade: string) {
  return rows.map(r => {
    const options = roster.filter(d => d.grade === grade && key(d.firstName, d.lastInitial) === key(r.firstName, r.lastInitial) && String(Number(d.period)) === r.period)
    return { row: r, dungeonId: options.length === 1 ? options[0].id : null,
      problem: options.length > 1 ? 'Two or more students share this first name, last initial and period: grade them by hand' : options.length ? '' : 'No student in this grade and period has this first name and last initial' }
  })
}

/**
 * Builds the Canvas import CSV: the five Canvas identity columns exactly as in the original gradebook,
 * then the chosen assignment column (its header kept exactly, including the Canvas assignment ID), a
 * Points Possible row with 10, and one row per approved grade, sorted by the Canvas Student name
 * (last name first). Only teacher-approved rows are included; nothing is invented.
 */
export function buildCanvasCsv(gb: Gradebook, assignment: string, approved: { canvasId: string; grade: string }[]) {
  if (!gb.assignments.includes(assignment)) throw new Error('Choose an assignment column from this gradebook')
  if (gb.pointsPossible[assignment] === '' || Number(gb.pointsPossible[assignment]) !== POINTS_POSSIBLE) throw new Error('The selected Canvas assignment must have a verified 10-point maximum')
  const byId = new Map(gb.students.map(s => [s.id, s]))
  const seen = new Set<string>()
  const rows = approved.map(a => {
    const s = byId.get(a.canvasId)
    if (!s) throw new Error(`Canvas ID ${a.canvasId} is not in this gradebook`)
    if (seen.has(a.canvasId)) throw new Error(`Canvas ID ${a.canvasId} has two grades`)
    seen.add(a.canvasId)
    return { s, grade: cleanGrade(a.grade) }
  }).sort((a, b) => a.s.student.localeCompare(b.s.student, 'en', { sensitivity: 'base' }) || a.s.id.localeCompare(b.s.id))
  const lines = [[...CANVAS_IDENTITY, assignment], ['Points Possible', '', '', '', '', String(POINTS_POSSIBLE)],
    ...rows.map(({ s, grade }) => [s.student, s.id, s.sisUser, s.sisLogin, s.section, grade])]
  return lines.map(l => l.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

/** Select only current persisted approvals. Never infer or rescale grades to fit Canvas. */
export function approvedCanvasRows(map: Record<string, string>, grades: {id:string;classroomId:string;grade:string;points:number|null;maxPoints:number|null;stale:boolean}[], grade: string) {
  const rows: {canvasId:string;grade:string}[] = [], blocked: string[] = []
  const ids = Object.values(map)
  for (const [canvasId, studentId] of Object.entries(map)) {
    if (ids.filter(id => id === studentId).length !== 1) { blocked.push('Student is mapped more than once'); continue }
    const matches = grades.filter(g => g.id === studentId && g.grade === grade)
    if (matches.length !== 1) { blocked.push('Student mapping is missing or ambiguous'); continue }
    const g = matches[0]
    if (g.points == null || g.maxPoints == null) { blocked.push('Weekly grade is not approved'); continue }
    if (g.stale) { blocked.push('Weekly grade must be re-approved'); continue }
    if (g.maxPoints !== POINTS_POSSIBLE) { blocked.push('Weekly maximum must match the 10-point Canvas assignment'); continue }
    try { rows.push({canvasId, grade: cleanGrade(String(g.points))}) } catch { blocked.push('Approved grade is invalid') }
  }
  return {rows, blocked}
}
