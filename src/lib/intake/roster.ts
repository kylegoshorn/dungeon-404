// Bulk roster import: parse (CSV or XLSX) → dry-run plan → explicit teacher approval → commit with receipt.
// Rules: students are matched ONLY by the stable school ID (students.student_code). Names are never used to match;
// a name that collides with a different/missing ID is flagged "ambiguous" and skipped unless the teacher decides.
// Nothing is merged automatically. Re-importing the same roster is a no-op. Sign-in codes are shown once, never stored.
import { tombstonedCodes } from '../retention.ts'
import { identityMinimized, cleanFirstName, cleanLastInitial, minimalName } from '../identity.ts'
import { createHash, randomInt } from 'node:crypto'
import type { Queryable, Row } from '../db.ts'
import { j } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError, audit } from '../game/engine.ts'
import { staffClassrooms } from '../access.ts'
import { demoModeEnabled } from '../access-policy.ts'
import { prepareNewPins, markSixDigit, type PreparedPin } from '../security/pin-policy.ts'
import { groupKey, groupKeysOf, lockNameGroups } from '../security/name-group.ts'
import { readXlsx } from './xlsx.ts'
import { openEnrollment, transferStudent, setStudentActive } from './enrollment.ts'
import { lockClassRosters } from '../bell-work/roster.ts'

export const MAX_ROSTER_ROWS = 500
export const MAX_ROSTER_CSV_BYTES = 256_000
export const ROSTER_LOCK = 404_060
export const TEMPLATE_HEADER = 'student_id,first_name,last_name,grade,period,school_email,canvas_user_id'
/** Fictional example rows only. */
export const TEMPLATE_CSV = [
  TEMPLATE_HEADER,
  'NEMS-50101,Avery,Quillfeather,7,3,,',
  'NEMS-50102,Jordan,Pebblestone,7,3,jpebblestone@example.edu,',
  '50103,Riley,Moonwhistle,7th,P3,,1000003',
].join('\r\n') + '\r\n'

const ALIASES: Record<string, keyof RosterRow> = {
  student_id: 'student_id', school_id: 'student_id', student_code: 'student_id', oasis_id: 'student_id', id: 'student_id',
  first_name: 'first_name', first: 'first_name', given_name: 'first_name',
  last_name: 'last_name', last: 'last_name', family_name: 'last_name', surname: 'last_name',
  grade: 'grade', grade_level: 'grade',
  period: 'period', class_period: 'period',
  email: 'email', school_email: 'email',
  canvas_id: 'canvas_id', canvas_user_id: 'canvas_id',
  last_initial: 'last_initial', initial: 'last_initial',
  dungeon_id: 'dungeon_id', dungeon_404_id: 'dungeon_id', internal_id: 'dungeon_id',
}
const REQUIRED: (keyof RosterRow)[] = ['student_id', 'first_name', 'last_name', 'grade', 'period']

export type RosterRow = { line: number; student_id: string; first_name: string; last_name: string; grade: string; period: string; email: string; canvas_id: string; last_initial?: string; dungeon_id?: string }

/**
 * Minimized roster (migration 013): First_Name, Last_Initial, Grade, Period, plus an optional Dungeon 404
 * internal ID (the random account UUID, for re-imports). School IDs, surnames, e-mail addresses and Canvas
 * IDs are refused, so they are never stored, not even in the import preview.
 */
export const MINIMAL_TEMPLATE_HEADER = 'first_name,last_initial,grade,period,dungeon_id'
export const MINIMAL_TEMPLATE_CSV = [MINIMAL_TEMPLATE_HEADER, 'Avery,Q,7,3,', 'Jordan,P,7,3,', 'María José,M,8,12,'].join('\r\n') + '\r\n'
const MINIMAL_REQUIRED: (keyof RosterRow)[] = ['first_name', 'last_initial', 'grade', 'period']
const PROHIBITED: [keyof RosterRow, string][] = [['student_id', 'school student ID'], ['last_name', 'full last name'], ['email', 'student e-mail'], ['canvas_id', 'Canvas ID']]

// ------------------------------------------------------------------ parsing (pure)
export function csvRows(text: string, maxRows = MAX_ROSTER_ROWS): string[][] {
  const out: string[][] = []
  let row: string[] = [], cell = '', quoted = false, closed = false
  const endCell = () => { row.push(cell); cell = ''; closed = false }
  const endRow = () => {
    endCell()
    if (row.some(v => v.trim())) out.push(row)
    row = []
    if (out.length > maxRows + 1) throw new GameError(`Use at most ${maxRows} rows.`)
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else { quoted = false; closed = true } } else cell += c
    } else if (c === ',') endCell()
    else if (c === '\r' || c === '\n') { endRow(); if (c === '\r' && text[i + 1] === '\n') i++ }
    else if (c === '"' && cell === '' && !closed) quoted = true
    else {
      if (closed || c === '"') throw new GameError('Invalid CSV quoting. Export the file as a standard comma-separated CSV.')
      cell += c
    }
  }
  if (quoted) throw new GameError('The CSV has an unclosed quoted field.')
  if (cell || row.length || closed) endRow()
  return out
}

/** Parses a roster file. `bytes` is the raw upload; XLSX is detected by its zip signature. */
export function parseRoster(bytes: Buffer, minimized = false): RosterRow[] {
  if (!bytes.length) throw new GameError('The file is empty.')
  let records: string[][]
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try { records = readXlsx(bytes) } catch (e) { throw new GameError((e as Error).message) }
  } else {
    if (bytes.length > MAX_ROSTER_CSV_BYTES) throw new GameError('Choose a CSV smaller than 256 KB.')
    records = csvRows(bytes.toString('utf8').replace(/^﻿/, ''))
  }
  if (records.length > MAX_ROSTER_ROWS + 1) throw new GameError(`Use at most ${MAX_ROSTER_ROWS} student rows.`)
  if (records.length < 2) throw new GameError('The roster needs a header row and at least one student row.')
  const headers = records[0].map(h => ALIASES[h.trim().toLowerCase().replace(/[\s-]+/g, '_')] ?? null)
  const seen = new Set<string>()
  for (const h of headers) if (h) { if (seen.has(h)) throw new GameError(`The column for ${h} appears twice.`); seen.add(h) }
  if (minimized) {
    const found = PROHIBITED.filter(([k]) => seen.has(k)).map(([, label]) => label)
    if (found.length) throw new GameError(`This file contains ${found.join(', ')} columns. Dungeon 404 stores only first name and last initial: remove those columns (keep them in your own local Canvas mapping) and upload again.`)
  } else if (seen.has('last_initial') || seen.has('dungeon_id')) {
    throw new GameError('This is the minimized roster layout, which needs migration 013 (student identity minimization) to be approved and applied first.')
  }
  const missing = (minimized ? MINIMAL_REQUIRED : REQUIRED).filter(r => !seen.has(r))
  if (missing.length) throw new GameError(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Download the template for the expected layout.`)
  const parsed = records.slice(1).map((cells, i) => {
    const row: RosterRow = minimized ? { line: i + 2, student_id: '', first_name: '', last_name: '', grade: '', period: '', email: '', canvas_id: '', last_initial: '', dungeon_id: '' }
      : { line: i + 2, student_id: '', first_name: '', last_name: '', grade: '', period: '', email: '', canvas_id: '' }
    headers.forEach((h, n) => { if (h && h !== 'line') (row as Record<string, unknown>)[h] = String(cells[n] ?? '').trim().slice(0, 200) })
    return row
  })
  if (minimized) {
    // A surname typed into the initial column must never be stored, not even in the import preview.
    const long = parsed.filter(r => [...(r.last_initial ?? '').replace(/\.$/, '')].length > 1).map(r => r.line)
    if (long.length) throw new GameError(`Line${long.length > 1 ? 's' : ''} ${long.slice(0, 10).join(', ')}: the last_initial column must hold one letter only, not a last name. Fix the file and upload it again.`)
  }
  return parsed
}

// ------------------------------------------------------------------ normalization (pure)
export const normalizeId = (v: string) => {
  const s = v.trim().toUpperCase()
  if (/^\d{3,10}$/.test(s)) return `NEMS-${s}`
  return /^NEMS-\d{3,10}$/.test(s) ? s : null
}
export const normalizeGrade = (v: string) => {
  const m = /^(?:grade\s*)?([678])(?:th)?$/i.exec(v.trim())
  return m ? `${m[1]}th` : null
}
export const normalizePeriod = (v: string) => {
  const m = /^(?:p(?:eriod|er\.?)?\s*)?([0-9A-Za-z]{1,4})$/i.exec(v.trim())
  return m ? m[1].toUpperCase() : null
}
export const nameKey = (v: string) => v.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
const fullName = (r: RosterRow) => `${r.first_name} ${r.last_name}`.normalize('NFKC').replace(/\s+/g, ' ').trim()
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

// ------------------------------------------------------------------ plan
export type RowStatus = 'new' | 'unchanged' | 'transfer' | 'returning' | 'ambiguous' | 'outside' | 'error'
export type Decision = 'skip' | 'accept' | 'create'
export type PlanRow = {
  line: number; studentId: string; name: string; grade: string; period: string
  status: RowStatus; issues: string[]; message: string
  classroomId: string | null; classroomName: string | null
  existingId: string | null; existingName: string | null; existingClass: string | null; crawlerName: string | null
  contactChanges: ('email' | 'canvas')[]; options: Decision[]
  /** Minimized rosters only: the structured name that will be stored. */
  firstName?: string; lastInitial?: string
}
export type MissingRow = { userId: string; studentId: string | null; name: string; crawlerName: string; classroomName: string }
export type Plan = { rows: PlanRow[]; notInFile: MissingRow[]; counts: Record<RowStatus, number>; hash: string }

type Existing = { user_id: string; student_code: string; real_name: string; crawler_name: string; classroom_id: string; class_name: string; teacher_id: string | null; active: boolean; school_email: string | null; canvas_user_id: string | null }

export async function intakeReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.roster_imports') is not null as ok`)
  return !!r?.ok
}

async function hasContacts(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.student_contacts') is not null as ok`)
  return !!r?.ok
}

export async function buildPlan(q: Queryable, user: SessionUser, rows: RosterRow[]): Promise<Plan> {
  if (rows.length > MAX_ROSTER_ROWS) throw new GameError(`Use at most ${MAX_ROSTER_ROWS} student rows.`)
  if (await identityMinimized(q)) return buildMinimizedPlan(q, user, rows)
  const classes = await staffClassrooms(q, user)
  const mine = new Set(classes.map(c => c.id as string))
  const byKey = new Map<string, Row[]>()
  for (const c of classes) { const k = `${c.grade}|${String(c.period).toUpperCase()}`; byKey.set(k, [...(byKey.get(k) ?? []), c]) }
  const contacts = await hasContacts(q)

  const ids = [...new Set(rows.map(r => normalizeId(r.student_id)).filter(Boolean))] as string[]
  const names = [...new Set(rows.map(r => nameKey(fullName(r))).filter(Boolean))]
  const emails = [...new Set(rows.map(r => r.email.toLowerCase()).filter(Boolean))]
  const canvas = [...new Set(rows.map(r => r.canvas_id).filter(Boolean))]
  const select = `select s.user_id, s.student_code, s.real_name, s.crawler_name, s.classroom_id, c.name as class_name, c.teacher_id, u.active,
      ${contacts ? 'sc.school_email, sc.canvas_user_id' : 'null::text as school_email, null::text as canvas_user_id'}
    from students s join app_users u on u.id = s.user_id join classrooms c on c.id = s.classroom_id
    ${contacts ? 'left join student_contacts sc on sc.student_id = s.user_id' : ''}`
  const deleted = await tombstonedCodes(q, ids)
  const byId = new Map((await q.query<Existing>(`${select} where s.student_code = any(array(select jsonb_array_elements_text($1::jsonb)))`, [j(ids)])).map(e => [e.student_code, e]))
  const byName = new Map<string, Existing[]>()
  for (const e of await q.query<Existing>(`${select} where lower(regexp_replace(s.real_name, '\\s+', ' ', 'g')) = any(array(select jsonb_array_elements_text($1::jsonb)))`, [j(names)])) {
    const k = nameKey(e.real_name); byName.set(k, [...(byName.get(k) ?? []), e])
  }
  const contactOwner = new Map<string, string>()
  if (contacts && (emails.length || canvas.length)) {
    for (const c of await q.query<{ student_id: string; school_email: string | null; canvas_user_id: string | null }>(
      `select student_id, school_email, canvas_user_id from student_contacts where lower(school_email) = any(array(select jsonb_array_elements_text($1::jsonb))) or canvas_user_id = any(array(select jsonb_array_elements_text($2::jsonb)))`, [j(emails), j(canvas)])) {
      if (c.school_email) contactOwner.set(`e:${c.school_email.toLowerCase()}`, c.student_id)
      if (c.canvas_user_id) contactOwner.set(`c:${c.canvas_user_id}`, c.student_id)
    }
  }
  const count = (list: string[]) => list.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>())
  const idCount = count(rows.map(r => normalizeId(r.student_id) ?? '').filter(Boolean))
  const emailCount = count(rows.map(r => r.email.toLowerCase()).filter(Boolean))
  const canvasCount = count(rows.map(r => r.canvas_id).filter(Boolean))

  const planRows: PlanRow[] = rows.map(r => {
    const id = normalizeId(r.student_id), grade = normalizeGrade(r.grade), period = normalizePeriod(r.period), name = fullName(r)
    const p: PlanRow = { line: r.line, studentId: id ?? r.student_id, name, grade: grade ?? r.grade, period: period ?? r.period, status: 'error', issues: [], message: '',
      classroomId: null, classroomName: null, existingId: null, existingName: null, existingClass: null, crawlerName: null, contactChanges: [], options: [] }
    const issue = (s: string) => p.issues.push(s)
    for (const f of REQUIRED) if (!r[f]) issue(`Missing ${f.replace('_', ' ')}`)
    if (r.student_id && !id) issue('Invalid student ID (use NEMS-12345 or digits)')
    if (r.grade && !grade) issue('Invalid grade (use 6, 7 or 8)')
    if (r.period && !period) issue('Invalid period')
    if (name && (name.length < 2 || name.length > 80)) issue('Name must be 2–80 characters')
    if (r.email && (!EMAIL.test(r.email) || r.email.length > 120)) issue('Invalid school e-mail')
    if (r.canvas_id && !/^[0-9]{1,20}$/.test(r.canvas_id)) issue('Invalid Canvas ID (digits only)')
    if (id && (idCount.get(id) ?? 0) > 1) issue(`Duplicate student ID ${id} in this file`)
    if (r.email && (emailCount.get(r.email.toLowerCase()) ?? 0) > 1) issue('Duplicate e-mail in this file')
    if (r.canvas_id && (canvasCount.get(r.canvas_id) ?? 0) > 1) issue('Duplicate Canvas ID in this file')
    if (grade && period) {
      const matches = byKey.get(`${grade}|${period}`) ?? []
      if (matches.length === 1) { p.classroomId = matches[0].id; p.classroomName = matches[0].name }
      else if (!matches.length) issue(`No class you manage for ${grade} grade, period ${period}`)
      else issue(`More than one class matches ${grade} grade, period ${period}`)
    }
    if (id && deleted.has(id)) issue(`Student ID ${id} belongs to records deleted at the district's request. It cannot be re-imported unless an administrator clears the deletion record`)
    if (p.issues.length) { p.message = p.issues.join('; '); return p }

    const e = byId.get(id!)
    const emailOwner = r.email ? contactOwner.get(`e:${r.email.toLowerCase()}`) : undefined
    const canvasOwner = r.canvas_id ? contactOwner.get(`c:${r.canvas_id}`) : undefined
    if (e) {
      if (user.role !== 'admin' && !mine.has(e.classroom_id)) {
        p.status = 'outside'; p.message = 'This ID belongs to a student in a class you do not manage. Ask an administrator to transfer them.'
        return p
      }
      p.existingId = e.user_id; p.existingName = e.real_name; p.existingClass = e.class_name; p.crawlerName = e.crawler_name
      if (r.email && r.email.toLowerCase() !== (e.school_email ?? '').toLowerCase()) p.contactChanges.push('email')
      if (r.canvas_id && r.canvas_id !== (e.canvas_user_id ?? '')) p.contactChanges.push('canvas')
      const conflicts = (emailOwner && emailOwner !== e.user_id) || (canvasOwner && canvasOwner !== e.user_id)
      if (nameKey(e.real_name) !== nameKey(name)) {
        p.status = 'ambiguous'; p.options = ['skip', 'accept']
        p.message = `ID ${id} is on file for a student with a different name. Confirm it is the same student (the name on file is kept) or skip.`
      } else if (conflicts) {
        p.status = 'ambiguous'; p.options = ['skip', 'accept']
        p.message = 'The e-mail or Canvas ID already belongs to another student. Accepting keeps this student and ignores the conflicting contact.'
      } else if (!e.active) { p.status = 'returning'; p.message = e.classroom_id === p.classroomId ? 'Returning student: sign-in restored, collection kept.' : `Returning student: restored and moved from ${e.class_name}.` }
      else if (e.classroom_id !== p.classroomId) { p.status = 'transfer'; p.message = `Transfer from ${e.class_name}.` }
      else { p.status = 'unchanged'; p.message = p.contactChanges.length ? 'Already enrolled; contact details will be updated.' : 'Already enrolled. No change.' }
      return p
    }
    const sameName = (byName.get(nameKey(name)) ?? []).filter(x => user.role === 'admin' || mine.has(x.classroom_id))
    if (sameName.length) {
      p.status = 'ambiguous'; p.options = ['skip', 'create']
      p.message = `A student with this name already exists${sameName[0].student_code ? ` under ID ${sameName[0].student_code}` : ''}. Names are never matched: skip, or create a separate account.`
      return p
    }
    if (emailOwner || canvasOwner) {
      p.status = 'ambiguous'; p.options = ['skip', 'create']
      p.message = 'The e-mail or Canvas ID already belongs to another student. Creating ignores the conflicting contact.'
      return p
    }
    p.status = 'new'; p.message = 'New account: a crawler name and one-time sign-in code will be generated.'
    return p
  })

  const targetClasses = [...new Set(planRows.map(p => p.classroomId).filter(Boolean))] as string[]
  const inFile = new Set(ids)
  const notInFile = targetClasses.length ? (await q.query<Row>(`select s.user_id, s.student_code, s.real_name, s.crawler_name, c.name as class_name
      from students s join app_users u on u.id = s.user_id and u.active join classrooms c on c.id = s.classroom_id
      where s.classroom_id = any(array(select jsonb_array_elements_text($1::jsonb))::uuid[]) order by c.name, s.real_name`, [j(targetClasses)]))
    .filter(s => !s.student_code || !inFile.has(s.student_code))
    .map(s => ({ userId: s.user_id, studentId: s.student_code ?? null, name: s.real_name, crawlerName: s.crawler_name, classroomName: s.class_name })) : []

  const counts = { new: 0, unchanged: 0, transfer: 0, returning: 0, ambiguous: 0, outside: 0, error: 0 } as Record<RowStatus, number>
  for (const p of planRows) counts[p.status]++
  const hash = createHash('sha256').update(JSON.stringify([planRows.map(p => [p.line, p.studentId, p.status, p.classroomId, p.existingId, p.contactChanges]), notInFile.map(m => m.userId)])).digest('hex')
  return { rows: planRows, notInFile, counts, hash }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Minimized plan: an existing student is matched ONLY by the Dungeon 404 internal ID in the file. A row
 * without one whose first name + last initial matches a student in your classes is "ambiguous" (skip or
 * create a separate account): names are never used to match. Deleted accounts cannot come back: their
 * internal ID no longer exists, so the row is refused.
 */
async function buildMinimizedPlan(q: Queryable, user: SessionUser, rows: RosterRow[]): Promise<Plan> {
  const classes = await staffClassrooms(q, user)
  const mine = new Set(classes.map(c => c.id as string))
  const byKey = new Map<string, Row[]>()
  for (const c of classes) { const k = `${c.grade}|${String(c.period).toUpperCase()}`; byKey.set(k, [...(byKey.get(k) ?? []), c]) }
  const ids = [...new Set(rows.map(r => (r.dungeon_id ?? '').toLowerCase()).filter(v => UUID_RE.test(v)))]
  const select = `select s.user_id, s.real_name, s.crawler_name, s.classroom_id, s.first_name, s.last_initial, c.name as class_name, u.active
    from students s join app_users u on u.id = s.user_id join classrooms c on c.id = s.classroom_id`
  const byId = new Map((await q.query<Row>(`${select} where s.user_id = any($1::uuid[])`, [ids])).map(e => [e.user_id as string, e]))
  const sameName = new Map<string, Row[]>()
  for (const e of await q.query<Row>(`${select} where s.first_name is not null and u.active`)) {
    const k = `${String(e.first_name).toLocaleLowerCase()}|${e.last_initial}`; sameName.set(k, [...(sameName.get(k) ?? []), e])
  }
  const idCount = rows.reduce((m, r) => { const v = (r.dungeon_id ?? '').toLowerCase(); return v ? m.set(v, (m.get(v) ?? 0) + 1) : m }, new Map<string, number>())
  const fileNames = rows.reduce((m, r) => { const k = `${r.first_name.trim().toLocaleLowerCase()}|${(r.last_initial ?? '').trim().toUpperCase().replace(/\.$/, '')}|${r.grade}|${r.period}`; return m.set(k, (m.get(k) ?? 0) + 1) }, new Map<string, number>())

  const planRows: PlanRow[] = rows.map(r => {
    const grade = normalizeGrade(r.grade), period = normalizePeriod(r.period), did = (r.dungeon_id ?? '').toLowerCase()
    let first = '', initial = ''
    const p: PlanRow = { line: r.line, studentId: did, name: `${r.first_name} ${r.last_initial ?? ''}`.trim(), grade: grade ?? r.grade, period: period ?? r.period, status: 'error', issues: [], message: '',
      classroomId: null, classroomName: null, existingId: null, existingName: null, existingClass: null, crawlerName: null, contactChanges: [], options: [] }
    const issue = (s: string) => p.issues.push(s)
    for (const f of MINIMAL_REQUIRED) if (!r[f]) issue(`Missing ${f.replace('_', ' ')}`)
    try { first = cleanFirstName(r.first_name) } catch (e) { if (r.first_name) issue((e as Error).message) }
    try { initial = cleanLastInitial(r.last_initial ?? '') } catch (e) { if (r.last_initial) issue((e as Error).message) }
    if (r.grade && !grade) issue('Invalid grade (use 6, 7 or 8)')
    if (r.period && !period) issue('Invalid period')
    if (did && !UUID_RE.test(did)) issue('Invalid Dungeon 404 ID (leave it empty for a new student)')
    if (did && (idCount.get(did) ?? 0) > 1) issue('Duplicate Dungeon 404 ID in this file')
    if (grade && period) {
      const matches = byKey.get(`${grade}|${period}`) ?? []
      if (matches.length === 1) { p.classroomId = matches[0].id; p.classroomName = matches[0].name }
      else if (!matches.length) issue(`No class you manage for ${grade} grade, period ${period}`)
      else issue(`More than one class matches ${grade} grade, period ${period}`)
    }
    if (first && initial) { p.firstName = first; p.lastInitial = initial; p.name = minimalName(first, initial) }
    if (did && UUID_RE.test(did) && !byId.has(did)) issue('No student has this Dungeon 404 ID (it may have been deleted at the district\'s request). Leave it empty only if this is a new student')
    if (p.issues.length) { p.message = p.issues.join('; '); return p }

    const e = did ? byId.get(did) : undefined
    if (e) {
      if (user.role !== 'admin' && !mine.has(e.classroom_id)) { p.status = 'outside'; p.message = 'This student is in a class you do not manage. Ask an administrator to transfer them.'; return p }
      p.existingId = e.user_id; p.existingName = e.real_name; p.existingClass = e.class_name; p.crawlerName = e.crawler_name
      if (e.first_name && (String(e.first_name).toLocaleLowerCase() !== first.toLocaleLowerCase() || e.last_initial !== initial)) {
        p.status = 'ambiguous'; p.options = ['skip', 'accept']
        p.message = 'This Dungeon 404 ID is on file with a different first name or initial. Confirm it is the same student (the name on file is kept) or skip.'
      } else if (!e.active) { p.status = 'returning'; p.message = e.classroom_id === p.classroomId ? 'Returning student: sign-in restored, collection kept.' : `Returning student: restored and moved from ${e.class_name}.` }
      else if (e.classroom_id !== p.classroomId) { p.status = 'transfer'; p.message = `Transfer from ${e.class_name}.` }
      else { p.status = 'unchanged'; p.message = 'Already enrolled. No change.' }
      return p
    }
    const dupInFile = (fileNames.get(`${r.first_name.trim().toLocaleLowerCase()}|${initial}|${r.grade}|${r.period}`) ?? 0) > 1
    const existing = (sameName.get(`${first.toLocaleLowerCase()}|${initial}`) ?? []).filter(x => user.role === 'admin' || mine.has(x.classroom_id))
    if (existing.length || dupInFile) {
      p.status = 'ambiguous'; p.options = ['skip', 'create']
      p.message = existing.length
        ? `A student named ${p.name} is already enrolled (${existing.map(x => x.class_name).join(', ')}). Names are never matched: add their Dungeon 404 ID to re-import them, skip, or create a separate account.`
        : `${p.name} appears more than once for this class in the file. Create a separate account only if these are different students.`
      return p
    }
    p.status = 'new'; p.message = 'New account: a crawler name and one-time sign-in code will be generated.'
    return p
  })
  const targetClasses = [...new Set(planRows.map(p => p.classroomId).filter(Boolean))] as string[]
  const inFile = new Set(ids)
  const notInFile = targetClasses.length ? (await q.query<Row>(`select s.user_id, s.real_name, s.crawler_name, c.name as class_name
      from students s join app_users u on u.id = s.user_id and u.active join classrooms c on c.id = s.classroom_id
      where s.classroom_id = any($1::uuid[]) order by c.name, s.real_name`, [targetClasses]))
    .filter(s => !inFile.has(s.user_id)).map(s => ({ userId: s.user_id, studentId: null, name: s.real_name, crawlerName: s.crawler_name, classroomName: s.class_name })) : []
  const counts = { new: 0, unchanged: 0, transfer: 0, returning: 0, ambiguous: 0, outside: 0, error: 0 } as Record<RowStatus, number>
  for (const p of planRows) counts[p.status]++
  const hash = createHash('sha256').update(JSON.stringify(['minimal', planRows.map(p => [p.line, p.studentId, p.name, p.status, p.classroomId, p.existingId]), notInFile.map(m => m.userId)])).digest('hex')
  return { rows: planRows, notInFile, counts, hash }
}

// ------------------------------------------------------------------ preview + commit
export async function previewRoster(q: Queryable, user: SessionUser, input: { fileName: string; bytes: Buffer }) {
  const rows = parseRoster(input.bytes, await identityMinimized(q))
  const plan = await buildPlan(q, user, rows)
  const sha = createHash('sha256').update(input.bytes).digest('hex')
  const fileName = input.fileName.replace(/[^\w .()-]/g, '').slice(0, 120)
  const [imp] = await q.query<{ id: string }>('insert into roster_imports(actor_id, file_name, file_sha256, rows, plan_hash) values ($1,$2,$3,$4::jsonb,$5) returning id',
    [user.id, fileName, sha, j(rows), plan.hash])
  await audit(q, user.id, 'roster.preview', 'roster_import', imp.id, { rows: rows.length, counts: plan.counts })
  return { importId: imp.id, plan }
}

export type SignInCard = { name: string; crawlerName: string; code: string; classroom: string; studentId: string }
export type Receipt = {
  importId: string; requestId: string; committedAt: string; fileName: string
  created: number; transferred: number; returned: number; unchanged: number; contactsUpdated: number; skipped: number; deactivated: number
  lines: { line: number; studentId: string; outcome: string }[]
}

async function uniqueTag(q: Queryable) {
  for (let i = 0; i < 40; i++) {
    const tag = `Crawler${randomInt(10000, 100000)}`
    const [hit] = await q.query('select 1 from app_users where lower(username) = lower($1) union all select 1 from students where lower(crawler_name) = lower($1)', [tag])
    if (!hit) return tag
  }
  throw new GameError('Could not generate a unique crawler name. Try again.')
}

async function saveContacts(q: Queryable, studentId: string, email: string | null, canvas: string | null) {
  if (!email && !canvas) return
  await q.query(`insert into student_contacts(student_id, school_email, canvas_user_id) values ($1,$2,$3)
    on conflict (student_id) do update set school_email = coalesce(excluded.school_email, student_contacts.school_email),
      canvas_user_id = coalesce(excluded.canvas_user_id, student_contacts.canvas_user_id), updated_at = now()`, [studentId, email, canvas])
}

/**
 * Applies a previewed import. Requires the preview's id, the teacher's per-row decisions for ambiguous rows,
 * and a request id (replays return the stored receipt; codes are only returned the first time).
 */
const createsAccount = (p: PlanRow, decision: Decision | 'skip') =>
  p.status === 'new' || (p.status === 'ambiguous' && decision === 'create')

/**
 * P2-H Part 5, step 1 (NO transaction): one six-digit PIN per account this commit will create, generated from the CSPRNG
 * and hashed in bounded chunks through the shared hashing admission, so neither ROSTER_LOCK nor any row lock is held
 * while scrypt runs and student sign-ins keep their hashing capacity. commitRoster re-plans inside its transaction and
 * refuses (409) if the plan changed, so the count prepared here is the count it uses.
 */
export async function prepareRosterPins(q: Queryable, user: SessionUser, input: { importId: string; decisions?: Record<string, Decision> }): Promise<PreparedPin[]> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.importId)) return []
  const [imp] = await q.query<{ rows: RosterRow[]; actor_id: string; status: string }>('select rows, actor_id, status from roster_imports where id = $1', [input.importId])
  if (!imp || imp.actor_id !== user.id || imp.status !== 'preview') return []
  const plan = await buildPlan(q, user, imp.rows)
  const n = plan.rows.filter(p => createsAccount(p, (input.decisions ?? {})[String(p.line)] ?? 'skip')).length
  return prepareNewPins(n)
}

/** The same-name group a fictional legacy-identity demo account joins (mirrors the candidate query's real_name rule). */
function demoRealNameKey(name: string) {
  const t = name.trim(), f = t.split(' ')[0], i = t.replace(/^.*\s+/su, '').slice(0, 1)
  return f && i ? groupKey(f, i) : null
}

export async function commitRoster(q: Queryable, user: SessionUser, input: { importId: string; requestId: string; decisions?: Record<string, Decision>; deactivateMissing?: boolean }, pins: PreparedPin[] = []) {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!UUID.test(input.importId) || !UUID.test(input.requestId)) throw new GameError('Invalid import request')
  await q.query('select pg_advisory_xact_lock($1)', [ROSTER_LOCK])
  const [replay] = await q.query<{ receipt: Receipt; actor_id: string }>('select receipt, actor_id from roster_imports where request_id = $1', [input.requestId])
  if (replay) {
    if (replay.actor_id !== user.id) throw new GameError('Invalid import request', 403)
    return { receipt: replay.receipt, cards: [] as SignInCard[], replayed: true }
  }
  const [imp] = await q.query<{ id: string; rows: RosterRow[]; plan_hash: string; status: string; actor_id: string; file_name: string }>(
    'select id, rows, plan_hash, status, actor_id, file_name from roster_imports where id = $1', [input.importId])
  if (!imp || imp.actor_id !== user.id) throw new GameError('Import not found', 404)
  if (imp.status !== 'preview') throw new GameError('This import was already committed. Upload the file again to preview it.')
  const plan = await buildPlan(q, user, imp.rows)
  if (plan.hash !== imp.plan_hash) throw new GameError('Student records changed since this preview. Preview the roster again before importing.', 409)

  const decisions = input.decisions ?? {}
  const rowsByLine = new Map(imp.rows.map(r => [r.line, r]))
  const isDemo = demoModeEnabled()

  // P2-H: PINs were prepared before the transaction (prepareRosterPins); never hash here.
  const creating = plan.rows.filter(p => p.status !== 'error' && p.status !== 'outside' && createsAccount(p, decisions[String(p.line)] ?? 'skip'))
  if (pins.length < creating.length) throw new GameError('The new student PINs were not prepared. Preview the roster again before importing.', 409)
  const pinQueue = [...pins]
  // P2-H Part 3, level 0: every same-name group this import adds a member to (new accounts and reactivations), locked
  // once, sorted, before any row lock. In-flight name sign-ins of those groups finalize before or after the import.
  const groups: string[] = []
  for (const p of creating) {
    if (p.firstName && p.lastInitial) groups.push(groupKey(p.firstName, p.lastInitial))
    else if (isDemo) { const k = demoRealNameKey(p.name); if (k) groups.push(k) }
  }
  const existing = plan.rows.filter(p => p.existingId && p.status !== 'error' && p.status !== 'outside').map(p => p.existingId!)
  const inactive = existing.length ? (await q.query<{ id: string }>('select id from app_users where id = any($1::uuid[]) and not active', [existing])).map(r => r.id) : []
  groups.push(...await groupKeysOf(q, inactive))
  await lockNameGroups(q, groups)
  // Then the Bell Work roster of every class that gets a student, in one order, before any student row (roster.ts).
  await lockClassRosters(q, [...plan.rows.map(p => p.classroomId).filter((c): c is string => Boolean(c)),
    ...(inactive.length ? (await q.query<{ id: string }>('select distinct classroom_id::text as id from students where user_id = any($1::uuid[])', [inactive])).map(r => r.id) : [])])
  const createdIds: string[] = []
  const contacts = (await hasContacts(q)) && !(await identityMinimized(q))
  const cards: SignInCard[] = []
  const receipt: Receipt = { importId: imp.id, requestId: input.requestId, committedAt: new Date().toISOString(), fileName: imp.file_name,
    created: 0, transferred: 0, returned: 0, unchanged: 0, contactsUpdated: 0, skipped: 0, deactivated: 0, lines: [] }
  const note = (p: PlanRow, outcome: string) => receipt.lines.push({ line: p.line, studentId: p.studentId, outcome })

  for (const p of plan.rows) {
    const r = rowsByLine.get(p.line)!
    const decision = decisions[String(p.line)] ?? 'skip'
    if (p.status === 'error' || p.status === 'outside') { receipt.skipped++; note(p, p.status === 'error' ? 'skipped: needs correction' : 'skipped: outside your classes'); continue }
    if (p.status === 'ambiguous' && (decision === 'skip' || !p.options.includes(decision))) { receipt.skipped++; note(p, 'skipped: ambiguous, no decision'); continue }

    const email = r.email ? r.email.toLowerCase() : null, canvas = r.canvas_id || null
    const free = async (studentId: string | null) => {
      // Never move a contact that belongs to someone else: drop it instead.
      if (!contacts) return { email: null, canvas: null }
      const owner = async (sql: string, v: string | null) => (v ? (await q.query<{ student_id: string }>(sql, [v]))[0]?.student_id : undefined)
      const eo = await owner('select student_id from student_contacts where lower(school_email) = $1', email)
      const co = await owner('select student_id from student_contacts where canvas_user_id = $1', canvas)
      return { email: eo && eo !== studentId ? null : email, canvas: co && co !== studentId ? null : canvas }
    }

    if (p.status === 'new' || (p.status === 'ambiguous' && decision === 'create')) {
      const tag = await uniqueTag(q), pin = pinQueue.shift()!, code = pin.code
      const [u] = await q.query<{ id: string }>(`insert into app_users(role, username, display_name, password_hash, is_demo) values ('student',$1,$1,$2,$3) returning id`, [tag, pin.hash, isDemo])
      createdIds.push(u.id)
      if (p.firstName && p.lastInitial) {
        // Minimized: no school ID (student_code keeps its internal generated default), no surname, no contacts.
        await q.query(`insert into students(user_id, classroom_id, real_name, first_name, last_initial, crawler_name, prefs) values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
          [u.id, p.classroomId, p.name, p.firstName, p.lastInitial, tag, j({ onboarding: 'pending' })])
      } else await q.query(`insert into students(user_id, classroom_id, real_name, crawler_name, student_code, prefs) values ($1,$2,$3,$4,$5,$6::jsonb)`,
        [u.id, p.classroomId, p.name, tag, p.studentId, j({ onboarding: 'pending' })])
      for (const d of ['frame-standard-issue', 'bg-holding-cell', 'title-the-unproven', 'title-freshly-spawned']) await q.query(`insert into inventory(student_id, content_id, source) values ($1,$2,'starter') on conflict do nothing`, [u.id, d])
      await q.query(`insert into announcements(student_id, kind, headline, body, expression) values ($1,'welcome','WELCOME, CRAWLER','Welcome to Dungeon 404. Education is mandatory. Escape not found.','excited')`, [u.id])
      const c = await free(null); if (contacts) await saveContacts(q, u.id, c.email, c.canvas)
      await openEnrollment(q, u.id, p.classroomId!, 'import', user.id, imp.id)
      await audit(q, user.id, 'student.create', 'student', u.id, { classroomId: p.classroomId, importId: imp.id })
      cards.push({ name: p.name, crawlerName: tag, code, classroom: p.classroomName!, studentId: p.firstName ? u.id : p.studentId })
      receipt.created++; note(p, `created ${tag}`)
      continue
    }

    // Existing student matched by ID (unchanged / transfer / returning, or ambiguous + accept).
    const sid = p.existingId!
    const [now] = await q.query<{ active: boolean; classroom_id: string }>('select u.active, s.classroom_id from app_users u join students s on s.user_id = u.id where u.id = $1', [sid])
    const outcomes: string[] = []
    if (now.classroom_id !== p.classroomId) { await transferStudent(q, user.id, sid, p.classroomId!, { reason: now.active ? 'transfer' : 'returning', importId: imp.id }); outcomes.push(`moved to ${p.classroomName}`) }
    if (!now.active) { await setStudentActive(q, user.id, sid, true, { importId: imp.id }); outcomes.push('reactivated') }
    if (contacts && p.contactChanges.length) {
      const c = await free(sid)
      if (c.email || c.canvas) { await saveContacts(q, sid, c.email, c.canvas); receipt.contactsUpdated++; outcomes.push('contacts updated') }
    }
    if (!now.active) receipt.returned++
    else if (now.classroom_id !== p.classroomId) receipt.transferred++
    else receipt.unchanged++
    note(p, outcomes.join(', ') || 'no change')
  }

  await markSixDigit(q, createdIds)
  if (input.deactivateMissing) {
    for (const m of [...plan.notInFile].sort((a, b) => a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0)) if (await setStudentActive(q, user.id, m.userId, false, { importId: imp.id })) receipt.deactivated++
  }
  await q.query(`update roster_imports set status = 'committed', request_id = $2, receipt = $3::jsonb, committed_at = now() where id = $1`, [imp.id, input.requestId, j(receipt)])
  await audit(q, user.id, 'roster.commit', 'roster_import', imp.id, { created: receipt.created, transferred: receipt.transferred, returned: receipt.returned, skipped: receipt.skipped, deactivated: receipt.deactivated })
  return { receipt, cards, replayed: false }
}

export async function recentImports(q: Queryable, user: SessionUser) {
  return q.query<Row>(`select id, file_name, status, created_at, committed_at, receipt from roster_imports
    where status = 'committed' and ($1 = 'admin' or actor_id = $2) order by committed_at desc limit 20`, [user.role, user.id])
}
