// Weekly XP CSV import: parsing, preview types and receipt export.
// Port of OASIS src/lib/xp-import/model.ts. Same CSV format, so a file exported for OASIS has the same shape here:
//   oasis_id,xp,week_start,week_end,keys_to_award   (keys column optional; any column order; BOM and CRLF accepted)
// "student_code" is accepted as another name for the oasis_id column. Pure module: no database access.
export const KEY_TYPES = ['copper', 'jade', 'crystal'] as const
export type KeyType = (typeof KEY_TYPES)[number]
export const MAX_CSV_BYTES = 256_000
export const MAX_IMPORT_ROWS = 500
export const CSV_HEADER = 'oasis_id,xp,week_start,week_end,keys_to_award'
export const ID_PATTERN = /^NEMS-\d{3,10}$/

export type ImportRow = { oasis_id: string; xp: number; week_start: string; week_end: string; keys_to_award: KeyType[] }
export type RowStatus = 'ready' | 'already_posted' | 'review' | 'inactive' | 'excluded' | 'no_change' | 'posted'
export type PreviewRow = {
  oasis_id: string; name: string; grade: string; period: string
  requested_xp: number; xp_to_add: number; key_bonus: number
  new_keys: KeyType[]; owned_keys: KeyType[]; before_xp: number | null
  after_xp: number | null; status: RowStatus; message: string
}
export type ImportPreview = {
  season: string; week_start: string; week_end: string; rows: PreviewRow[]
  regular_xp: number; key_bonus: number; new_keys: number; total_xp: number
  ready: number; skipped: number; conflicts: number
}
export type ImportReceipt = ImportPreview & { request_id: string; posted_at: string; replayed?: boolean; rewards?: { achievements:number; boxes:number } }
export type SignedPreview = { preview: ImportPreview; token: string; expires_at: number }

function csvCells(text: string): string[][] {
  const records: string[][] = []
  let row: string[] = [], cell = '', quoted = false, closed = false
  const endCell = () => { row.push(cell); cell = ''; closed = false }
  const endRow = () => {
    endCell()
    if (row.some(v => v.trim())) records.push(row)
    row = []
    if (records.length > MAX_IMPORT_ROWS + 1) throw new Error(`Use at most ${MAX_IMPORT_ROWS} student rows.`)
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ } else { quoted = false; closed = true }
      } else cell += c
    } else if (c === ',') endCell()
    else if (c === '\r' || c === '\n') { endRow(); if (c === '\r' && text[i + 1] === '\n') i++ }
    else if (c === '"' && cell === '' && !closed) quoted = true
    else {
      if (closed || c === '"') throw new Error('Invalid CSV quoting. Export the file as a standard comma-separated CSV.')
      cell += c
    }
  }
  if (quoted) throw new Error('The CSV has an unclosed quoted field.')
  if (cell || row.length || closed) endRow()
  return records
}

export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export function parseXpCsv(raw: string): ImportRow[] {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_CSV_BYTES) throw new Error('Choose a CSV smaller than 256 KB.')
  const records = csvCells(raw.replace(/^﻿/, ''))
  if (records.length < 2) throw new Error('The CSV needs a header and at least one student row.')
  const headers = records[0].map(v => v.trim().toLowerCase()).map(h => (h === 'student_code' ? 'oasis_id' : h))
  const allowed = CSV_HEADER.split(',')
  if (new Set(headers).size !== headers.length || headers.some(h => !allowed.includes(h)) || allowed.slice(0, 4).some(h => !headers.includes(h))) {
    throw new Error(`Use these columns only: ${CSV_HEADER}. The keys_to_award column is optional.`)
  }
  const ids = new Set<string>()
  const rows = records.slice(1).map((cells, i): ImportRow => {
    const at = `Row ${i + 2}: `
    if (cells.length !== headers.length) throw new Error(`${at}the number of fields does not match the header.`)
    const values = Object.fromEntries(headers.map((h, n) => [h, cells[n].trim()]))
    if (!ID_PATTERN.test(values.oasis_id)) throw new Error(`${at}use the exact student ID, such as NEMS-001.`)
    if (ids.has(values.oasis_id)) throw new Error(`${at}${values.oasis_id} appears more than once. Combine that student's regular XP into one row.`)
    ids.add(values.oasis_id)
    if (!/^(0|[1-9]\d*)$/.test(values.xp) || Number(values.xp) > 500) throw new Error(`${at}regular XP must be a whole number from 0 to 500.`)
    if (!validDate(values.week_start) || !validDate(values.week_end)) throw new Error(`${at}use real dates in YYYY-MM-DD format.`)
    const days = (Date.parse(values.week_end) - Date.parse(values.week_start)) / 86_400_000
    if (days < 0 || days > 6) throw new Error(`${at}choose a date range of one to seven days.`)
    const keys = values.keys_to_award ? values.keys_to_award.toLowerCase().split(';').map(v => v.trim()) : []
    if (keys.some(k => !(KEY_TYPES as readonly string[]).includes(k)) || new Set(keys).size !== keys.length) throw new Error(`${at}keys must be copper, jade, or crystal, separated by semicolons, with no repeats.`)
    return { oasis_id: values.oasis_id, xp: Number(values.xp), week_start: values.week_start, week_end: values.week_end, keys_to_award: keys.sort() as KeyType[] }
  })
  if (rows.some(r => r.week_start !== rows[0].week_start || r.week_end !== rows[0].week_end)) throw new Error('Every row must cover the same week. Import different weeks separately.')
  return rows.sort((a, b) => a.oasis_id.localeCompare(b.oasis_id))
}

/** Spreadsheet-safe CSV cell: formula-looking text is prefixed with an apostrophe, then quoted when needed. */
export function csvValue(value: unknown) {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function receiptCsv(preview: ImportPreview) {
  const fields = ['oasis_id', 'student_name', 'grade', 'period', 'week_start', 'week_end', 'regular_xp_added', 'keys_added', 'key_bonus_added', 'xp_before', 'xp_after', 'status', 'note']
  return '﻿' + [fields.join(','), ...preview.rows.map(r => [r.oasis_id, r.name, r.grade, r.period, preview.week_start, preview.week_end, r.xp_to_add, r.new_keys.join(';'), r.key_bonus, r.before_xp, r.after_xp, r.status, r.message].map(csvValue).join(','))].join('\r\n') + '\r\n'
}

/** Deterministic JSON (sorted keys) so a preview round-tripped through the browser compares and signs identically. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(value ?? null)
}
