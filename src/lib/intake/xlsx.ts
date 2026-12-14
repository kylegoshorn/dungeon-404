// Minimal, dependency-free XLSX reader for roster imports: first worksheet only, cell text only.
// Safety limits: input ≤ 1 MB, at most 200 zip entries, each inflated part ≤ 4 MB (zip-bomb guard),
// no formulas evaluated, no external references followed.
import { inflateRawSync } from 'node:zlib'

export const MAX_XLSX_BYTES = 1_000_000
const MAX_PART = 4_000_000

type Entry = { name: string; method: number; size: number; offset: number }

function entries(buf: Buffer): Map<string, Entry> {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('That file is not a valid .xlsx workbook.')
  const count = buf.readUInt16LE(eocd + 10), start = buf.readUInt32LE(eocd + 16)
  if (count > 200) throw new Error('That workbook has too many parts.')
  const out = new Map<string, Entry>()
  let p = start
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('That workbook is damaged.')
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32)
    const offset = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    out.set(name, { name, method, size, offset })
    p += 46 + nameLen + extra + comment
  }
  return out
}

function read(buf: Buffer, e: Entry | undefined): string | null {
  if (!e) return null
  const p = e.offset
  if (p + 30 > buf.length || buf.readUInt32LE(p) !== 0x04034b50) throw new Error('That workbook is damaged.')
  const start = p + 30 + buf.readUInt16LE(p + 26) + buf.readUInt16LE(p + 28)
  const data = buf.subarray(start, start + e.size)
  if (e.method === 0) return data.toString('utf8')
  if (e.method !== 8) throw new Error('That workbook uses an unsupported compression.')
  return inflateRawSync(data, { maxOutputLength: MAX_PART }).toString('utf8')
}

const decode = (s: string) => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, x: string) =>
  x === 'lt' ? '<' : x === 'gt' ? '>' : x === 'amp' ? '&' : x === 'quot' ? '"' : x === 'apos' ? "'" : String.fromCodePoint(x[1].toLowerCase() === 'x' ? parseInt(x.slice(2), 16) : parseInt(x.slice(1), 10)))
const text = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => decode(m[1])).join('')
const col = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1 }

/** Returns the first worksheet as rows of trimmed cell strings. */
export function readXlsx(input: Buffer): string[][] {
  if (input.length > MAX_XLSX_BYTES) throw new Error('Choose a workbook smaller than 1 MB.')
  const zip = entries(input)
  const workbook = read(input, zip.get('xl/workbook.xml'))
  const rels = read(input, zip.get('xl/_rels/workbook.xml.rels'))
  if (!workbook || !rels) throw new Error('That file is not a valid .xlsx workbook.')
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(workbook)?.[1]
  const target = rid ? new RegExp(`<Relationship\\b[^>]*Id="${rid.replace(/[^\w]/g, '')}"[^>]*Target="([^"]+)"`).exec(rels)?.[1] ?? new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid.replace(/[^\w]/g, '')}"`).exec(rels)?.[1] : null
  const path = target ? (target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')) : 'xl/worksheets/sheet1.xml'
  const sheet = read(input, zip.get(path))
  if (!sheet) throw new Error('The workbook has no worksheet.')
  const sharedXml = read(input, zip.get('xl/sharedStrings.xml'))
  const shared = sharedXml ? [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => text(m[1])) : []
  const rows: string[][] = []
  for (const r of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = []
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1], body = c[2] ?? ''
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1]
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1]
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
      let value = ''
      if (type === 's' && v !== undefined) value = shared[Number(v)] ?? ''
      else if (type === 'inlineStr') value = text(body)
      else if (v !== undefined) value = decode(v)
      const i = ref ? col(ref) : row.length
      if (i < 0 || i > 50) continue
      while (row.length < i) row.push('')
      row[i] = value.trim()
    }
    if (row.some(Boolean)) rows.push(row)
    if (rows.length > 1001) throw new Error('Use at most 1000 student rows.')
  }
  return rows
}
