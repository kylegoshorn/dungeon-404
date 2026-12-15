// Minimal, dependency-free, read-only XLSX reader for teacher-uploaded workbooks (Sprint 18 pacing guide import).
//
// Safety model — the workbook is untrusted data:
//  • Nothing is executed. Formulas are never evaluated; a formula cell yields its stored (cached) value and is flagged.
//    Macro parts (vbaProject.bin), external links, embedded objects and scripts are never read.
//  • Hard limits on file size, ZIP entry count, per-entry and total decompressed size, compression ratio,
//    worksheet count, rows, columns and cell length (decompression-bomb and resource protection).
//  • Encrypted, ZIP64 and non-deflate entries are refused. XML with a DOCTYPE is refused (no entity expansion);
//    only the five predefined XML entities and numeric character references are decoded.
import { inflateRawSync } from 'node:zlib'

export const XLSX_LIMITS = {
  fileBytes: 4 * 1024 * 1024,
  entries: 400,
  entryBytes: 24 * 1024 * 1024,
  totalBytes: 64 * 1024 * 1024,
  ratio: 200,
  sheets: 24,
  rows: 3000,
  cols: 80,
  cellChars: 20000,
  sharedStrings: 200000,
}

export type CellValue = string | number | boolean | null
export type ReadCell = { value: CellValue; formula: boolean }
export type ReadSheet = { name: string; rows: ReadCell[][]; formulaCells: number; truncated: boolean }
export type ReadWorkbook = { sheets: ReadSheet[]; date1904: boolean; warnings: string[] }

export class XlsxError extends Error {}
const fail = (m: string): never => { throw new XlsxError(m) }

type Entry = { name: string; method: number; flags: number; compSize: number; size: number; offset: number }

function readEntries(buf: Buffer): Entry[] {
  if (buf.length < 22) fail('The file is not a valid .xlsx workbook.')
  // End of central directory: scan back over at most 64 KiB of comment.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) fail('The file is not a valid .xlsx workbook.')
  const count = buf.readUInt16LE(eocd + 10), cdSize = buf.readUInt32LE(eocd + 12), cdOffset = buf.readUInt32LE(eocd + 16)
  if (count === 0xffff || cdOffset === 0xffffffff) fail('ZIP64 workbooks are not supported.')
  if (count > XLSX_LIMITS.entries) fail(`The workbook has too many internal parts (${count}).`)
  if (cdOffset + cdSize > buf.length) fail('The workbook is damaged.')
  const out: Entry[] = []
  let p = cdOffset
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) fail('The workbook is damaged.')
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10)
    const compSize = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24)
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32)
    const offset = buf.readUInt32LE(p + 42)
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8')
    if (flags & 1) fail('Password-protected or encrypted workbooks are not supported. Save an unprotected copy.')
    out.push({ name, method, flags, compSize, size, offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

function extract(buf: Buffer, e: Entry, budget: { total: number }): Buffer {
  if (e.size > XLSX_LIMITS.entryBytes) fail(`A workbook part is too large (${e.name}).`)
  if (e.compSize > 0 && e.size / e.compSize > XLSX_LIMITS.ratio && e.size > 1024 * 1024) fail('The workbook looks like a compression bomb and was refused.')
  budget.total += e.size
  if (budget.total > XLSX_LIMITS.totalBytes) fail('The workbook expands to too much data and was refused.')
  if (e.offset + 30 > buf.length || buf.readUInt32LE(e.offset) !== 0x04034b50) fail('The workbook is damaged.')
  const start = e.offset + 30 + buf.readUInt16LE(e.offset + 26) + buf.readUInt16LE(e.offset + 28)
  const data = buf.subarray(start, start + e.compSize)
  if (e.method === 0) { if (data.length !== e.size) fail('The workbook is damaged.'); return Buffer.from(data) }
  if (e.method !== 8) fail('The workbook uses an unsupported compression method.')
  // maxOutputLength stops a lying header from inflating past the declared size.
  const out = inflateRawSync(data, { maxOutputLength: Math.max(1, e.size) })
  if (out.length !== e.size) fail('The workbook is damaged.')
  return out
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e[0] !== '#') return ENT[e]
    const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
  })
}
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)
  return m ? decodeXml(m[1]) : null
}
function xmlText(buf: Buffer, name: string): string {
  const s = buf.toString('utf8').replace(/^\uFEFF/, '')
  if (/<!DOCTYPE/i.test(s)) fail(`Workbook part ${name} contains a DOCTYPE and was refused.`)
  // Some writers (Excel Online, the Open XML SDK) prefix every element: <x:sheet>, <x:c>, </x:t>. Element names are
  // normalized to their local name so one reader handles both forms. Text is escaped XML, so a raw "<" only starts a tag.
  return s.replace(/<(\/?)[A-Za-z_][\w.-]*:(?=[A-Za-z_])/g, '<$1')
}
/** Text of <t> runs, ignoring phonetic (<rPh>) runs. */
function runText(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  let out = ''
  for (const m of clean.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g)) out += decodeXml(m[1] ?? '')
  return out
}

function colIndex(ref: string): number {
  const m = /^([A-Z]{1,3})/.exec(ref)
  if (!m) return -1
  let n = 0
  for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const resolvePath = (base: string, target: string) => {
  if (target.startsWith('/')) return target.slice(1)
  const parts = base.split('/').slice(0, -1)
  for (const seg of target.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg) }
  return parts.join('/')
}

export function readXlsx(input: Buffer | Uint8Array): ReadWorkbook {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input)
  if (buf.length > XLSX_LIMITS.fileBytes) fail(`The workbook is larger than ${XLSX_LIMITS.fileBytes / 1024 / 1024} MB.`)
  if (buf.readUInt32LE(0) !== 0x04034b50) fail('The file is not a valid .xlsx workbook. Old .xls files must be saved as .xlsx.')
  const entries = readEntries(buf)
  const byName = new Map(entries.map(e => [e.name, e]))
  const budget = { total: 0 }
  const warnings: string[] = []
  if (entries.some(e => /vbaProject\.bin$/i.test(e.name))) warnings.push('Macro content is present and was ignored; macros are never run.')
  if (entries.some(e => /^xl\/externalLinks\//.test(e.name))) warnings.push('External workbook links were ignored.')
  const part = (name: string) => { const e = byName.get(name); return e ? xmlText(extract(buf, e, budget), name) : null }

  const wb = part('xl/workbook.xml') ?? fail('The workbook has no workbook part.')
  const date1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(wb)
  const rels = part('xl/_rels/workbook.xml.rels') ?? ''
  const relTarget = new Map<string, string>()
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attr(m[1], 'Id'), target = attr(m[1], 'Target'), mode = attr(m[1], 'TargetMode')
    if (id && target && mode !== 'External') relTarget.set(id, resolvePath('xl/workbook.xml', target))
  }
  const shared: string[] = []
  const sst = part('xl/sharedStrings.xml')
  if (sst) for (const m of sst.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)) {
    if (shared.length >= XLSX_LIMITS.sharedStrings) fail('The workbook has too many text values.')
    shared.push(runText(m[1] ?? ''))
  }

  const sheetDefs = [...wb.matchAll(/<sheet\b([^>]*)\/?>/g)].map(m => ({ name: attr(m[1], 'name') ?? 'Sheet', rid: attr(m[1], 'r:id') ?? /(?:^|\s)[A-Za-z_][\w.-]*:id="([^"]*)"/.exec(m[1])?.[1] ?? null, state: attr(m[1], 'state') }))
  if (sheetDefs.length > XLSX_LIMITS.sheets) fail(`The workbook has too many worksheets (${sheetDefs.length}).`)
  const sheets: ReadSheet[] = []
  for (const def of sheetDefs) {
    const path = def.rid ? relTarget.get(def.rid) : undefined
    if (!path || !byName.has(path)) continue // chart sheets / dialog sheets have no worksheet part we read
    if (!/^xl\/worksheets\/[^/]+\.xml$/.test(path)) continue
    if (def.state === 'hidden' || def.state === 'veryHidden') warnings.push(`Hidden worksheet "${def.name}" was read as data.`)
    const xml = part(path)!
    const rows: ReadCell[][] = []
    let formulaCells = 0, truncated = false
    for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = Number(attr(rm[1], 'r') ?? rows.length + 1) - 1
      if (!Number.isInteger(r) || r < 0) continue
      if (r >= XLSX_LIMITS.rows) { truncated = true; break }
      const row: ReadCell[] = []
      let nextCol = 0
      for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(cm[1], 'r'), t = attr(cm[1], 't') ?? 'n', body = cm[2] ?? ''
        const c = ref ? colIndex(ref) : nextCol
        nextCol = c + 1
        if (c < 0) continue
        if (c >= XLSX_LIMITS.cols) { truncated = true; continue }
        const formula = /<f\b/.test(body)
        if (formula) formulaCells++
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
        let value: CellValue = null
        if (t === 's') value = v != null ? shared[Number(v)] ?? null : null
        else if (t === 'inlineStr') value = runText(/<is>([\s\S]*?)<\/is>/.exec(body)?.[1] ?? '')
        else if (t === 'str') value = v != null ? decodeXml(v) : null
        else if (t === 'b') value = v === '1' || v === 'true'
        else if (t === 'e') value = null
        else if (v != null && v.trim() !== '') { const n = Number(v); value = Number.isFinite(n) ? n : decodeXml(v) }
        if (typeof value === 'string' && value.length > XLSX_LIMITS.cellChars) { value = value.slice(0, XLSX_LIMITS.cellChars); truncated = true }
        row[c] = { value, formula }
      }
      for (let i = 0; i < row.length; i++) row[i] ??= { value: null, formula: false }
      rows[r] = row
    }
    for (let i = 0; i < rows.length; i++) rows[i] ??= []
    if (truncated) warnings.push(`Worksheet "${def.name}" exceeded a size limit; extra rows, columns or text were not read.`)
    sheets.push({ name: def.name, rows, formulaCells, truncated })
  }
  if (!sheets.length) fail('The workbook contains no worksheets.')
  return { sheets, date1904, warnings }
}

/** Convert an Excel serial date to YYYY-MM-DD (date part only). */
export function serialToDate(serial: number, date1904 = false): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return null
  const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)
  return new Date(base + Math.floor(serial) * 86400000).toISOString().slice(0, 10)
}
