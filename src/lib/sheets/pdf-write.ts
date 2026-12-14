// Dependency-light PDF writer for printable teacher and family reports (US Letter).
//
// Text is set in bundled Noto fonts (SIL Open Font License, see assets/fonts/README.md), embedded as
// subsets, so student writing keeps its exact characters: English, Spanish and other accented Latin,
// Greek, Cyrillic, Vietnamese, Simplified and Traditional Chinese, Japanese kana, Korean Hangul,
// mathematical symbols, programming syntax and monochrome emoji. Each character falls back through
// the font chain. A character no bundled font can draw is never dropped or turned into "?": it is
// printed as its code (for example [U+0905]) and the report gets a visible note that the CSV and
// on-screen report keep the original text.
//
// Right-to-left scripts (Arabic, Hebrew) and complex Indic scripts are not shaped: they are printed
// as codes with that note. Glyphs come from fontkit (MIT); everything else is written here.
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import * as fontkit from 'fontkit'

export type Block =
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string; size?: number; bold?: boolean; indent?: number; muted?: boolean }
  | { kind: 'table'; columns: { label: string; width: number }[]; rows: string[][] }
  | { kind: 'rule' }
  | { kind: 'pagebreak' }
  | { kind: 'bar'; label: string; fraction: number }

const W = 612, H = 792, M = 48, BOTTOM = 56

// ── Fonts ────────────────────────────────────────────────────────────────────────────────────────
export const FONT_DIR = path.join(process.cwd(), 'assets', 'fonts')
const REGULAR = ['NotoSans-Regular', 'NotoSansMath-Regular', 'NotoSansSymbols2-Regular', 'NotoSansSymbols-Regular',
  'NotoSansSC-Regular', 'NotoSansTC-Extra', 'NotoSansKR-Hangul', 'NotoEmoji-Regular']
const BOLD = ['NotoSans-Bold', ...REGULAR.slice(1)]
/** Fonts with a real bold face; the others are emboldened with a thin outline stroke. */
const HAS_BOLD = new Set(['NotoSans-Bold'])
const loaded = new Map<string, fontkit.Font>()
function font(name: string): fontkit.Font {
  let f = loaded.get(name)
  if (!f) { f = fontkit.openSync(path.join(FONT_DIR, `${name}.ttf`)); loaded.set(name, f) }
  return f
}
const chain = (bold: boolean) => (bold ? BOLD : REGULAR)

/** Invisible format characters: kept only when the chosen font can use them (emoji sequences). */
/** Right-to-left scripts need bidirectional layout this writer does not do: printed as codes, with the note. */
const rtl = (cp: number) => (cp >= 0x0590 && cp <= 0x08FF) || (cp >= 0xFB1D && cp <= 0xFDFF) || (cp >= 0xFE70 && cp <= 0xFEFC) || (cp >= 0x10800 && cp <= 0x10FFF) || (cp >= 0x1E800 && cp <= 0x1EFFF)
const ignorable = (cp: number) => cp === 0xAD || (cp >= 0x200B && cp <= 0x200F) || cp === 0x2060 || cp === 0xFEFF
  || (cp >= 0xFE00 && cp <= 0xFE0F) || (cp >= 0xE0000 && cp <= 0xE01EF)
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** Student text as stored, made printable: NFC (never NFKC, which would rewrite characters), tabs as spaces, no control codes. */
const clean = (s: string) => String(s ?? '').normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
  .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '')

const codeLabel = (cp: number) => `[U+${cp.toString(16).toUpperCase().padStart(4, '0')}]`

/** Code points in `text` that no bundled font can draw (they would be printed as [U+XXXX] codes). */
export function unsupportedCharacters(text: string): number[] {
  const out = new Set<number>()
  for (const ch of clean(text)) {
    const cp = ch.codePointAt(0)!
    if (ch === '\n' || ignorable(cp)) continue
    if (rtl(cp) || !REGULAR.some(n => font(n).hasGlyphForCodePoint(cp))) out.add(cp)
  }
  return [...out]
}

// ── Shaping ──────────────────────────────────────────────────────────────────────────────────────
type G = { gid: number; adv: number; w: number; dx: number; dy: number; text: string }
type Piece = { font: string; glyphs: G[]; width: number }

function layout(name: string, text: string): Piece {
  const f = font(name), k = 1000 / f.unitsPerEm, run = f.layout(text)
  const glyphs = run.glyphs.map((g, i) => ({
    gid: g.id, adv: run.positions[i].xAdvance * k, w: g.advanceWidth * k,
    dx: run.positions[i].xOffset * k, dy: run.positions[i].yOffset * k, text: String.fromCodePoint(...(g.codePoints ?? [])),
  }))
  return { font: name, glyphs, width: glyphs.reduce((a, g) => a + g.adv, 0) }
}

/** Shape a string into per-font pieces (widths in 1/1000 em). */
function shape(text: string, bold: boolean): Piece[] {
  const runs: { font: string; text: string }[] = []
  const push = (name: string, t: string) => { const last = runs[runs.length - 1]; if (last?.font === name) last.text += t; else runs.push({ font: name, text: t }) }
  for (const { segment } of graphemes.segment(text)) {
    const cps = [...segment].map(c => c.codePointAt(0)!)
    const need = cps.filter(cp => !ignorable(cp))
    if (!need.length) continue
    const whole = need.some(rtl) ? undefined : chain(bold).find(n => need.every(cp => font(n).hasGlyphForCodePoint(cp)))
    if (whole) {
      const f = font(whole)
      push(whole, String.fromCodePoint(...cps.filter(cp => !ignorable(cp) || f.hasGlyphForCodePoint(cp))))
      continue
    }
    for (const cp of need) {
      const one = rtl(cp) ? undefined : chain(bold).find(n => font(n).hasGlyphForCodePoint(cp))
      push(one ?? chain(bold)[0], one ? String.fromCodePoint(cp) : codeLabel(cp))
    }
  }
  return runs.map(r => layout(r.font, r.text))
}

const isCjk = (g: string) => /^[⺀-⿿぀-ヿ㐀-䶿一-鿿豈-﫿\u{20000}-\u{3FFFF}]/u.test(g)
const opening = (g: string) => /^[([{‘“«‹（「『【〈《〔]/.test(g)

/** Break opportunities: after whitespace, and between CJK characters (closing punctuation stays attached). */
function breakUnits(para: string): string[] {
  const units: string[] = []
  let cur = '', last = ''
  for (const { segment: g } of graphemes.segment(para)) {
    const space = /^\s+$/.test(g)
    if (cur && !space && (/\s$/.test(cur) || (isCjk(g) && !opening(last)) || (isCjk(last) && !/^\p{P}/u.test(g)))) { units.push(cur); cur = '' }
    cur += g
    if (!space) last = g
  }
  if (cur) units.push(cur)
  return units
}

/** `width` is the drawn width (1/1000 em) without trailing spaces. */
export type Line = { pieces: Piece[]; width: number }

/** Wrap text to `width` points at `size`; returns shaped lines. Paragraph indentation is preserved. */
export function wrapLines(text: string, width: number, size: number, bold = false): Line[] {
  const max = width * 1000 / size, out: Line[] = []
  for (const para of clean(text).split('\n')) {
    let line: Line = { pieces: [], width: 0 }, trail = 0
    const flush = () => { line.width -= trail; out.push(line); line = { pieces: [], width: 0 }; trail = 0 }
    for (const unit of breakUnits(para)) {
      const core = unit.replace(/\s+$/, ''), tail = unit.slice(core.length)
      const pc = shape(core, bold), pt = tail ? shape(tail, bold) : []
      const wc = pc.reduce((a, p) => a + p.width, 0), wt = pt.reduce((a, p) => a + p.width, 0)
      if (line.pieces.length && line.width + wc > max) flush()
      if (wc > max) { // one very long token: split it between characters
        for (const { segment } of graphemes.segment(core)) {
          const pg = shape(segment, bold), wg = pg.reduce((a, p) => a + p.width, 0)
          if (line.pieces.length && line.width + wg > max) flush()
          line.pieces.push(...pg); line.width += wg
        }
      } else { line.pieces.push(...pc); line.width += wc }
      if (wc) trail = 0
      line.pieces.push(...pt); line.width += wt; trail += wt
    }
    flush()
  }
  return out
}

/** Plain text of shaped lines (for tests and diagnostics). */
export const lineText = (l: Line) => l.pieces.map(p => p.glyphs.map(g => g.text).join('')).join('')

// ── Document ─────────────────────────────────────────────────────────────────────────────────────
type FontUse = { res: string; subset: fontkit.Subset; widths: Map<number, number>; unicode: Map<number, string> }

function hex4(n: number) { return n.toString(16).toUpperCase().padStart(4, '0') }
function utf16hex(s: string) { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += hex4(s.charCodeAt(i)); return `<${h}>` }

export function writePdf(blocks: Block[], meta: { title: string; footer?: string }): Buffer {
  const used = new Map<string, FontUse>()
  const use = (name: string) => {
    let u = used.get(name)
    if (!u) { u = { res: `F${used.size + 1}`, subset: font(name).createSubset(), widths: new Map(), unicode: new Map() }; used.set(name, u) }
    return u
  }

  // A visible note when some characters cannot be drawn: never silent.
  const all = blocks.flatMap(b => b.kind === 'table' ? [...b.columns.map(c => c.label), ...b.rows.flat()] : 'text' in b ? [b.text] : 'label' in b ? [b.label] : [])
  const missing = [...new Set(all.flatMap(unsupportedCharacters))]
  if (missing.length) {
    const at = blocks.findIndex(b => b.kind === 'title') + 1
    blocks = [...blocks.slice(0, at), { kind: 'text', size: 9, bold: true, text: `Note: this PDF cannot draw ${missing.length} character${missing.length === 1 ? '' : 's'} in this report (${missing.slice(0, 8).map(codeLabel).join(' ')}${missing.length > 8 ? ' …' : ''}). They are printed as [U+…] codes where they occur. The on-screen report and the CSV download keep the original text exactly.` }, ...blocks.slice(at)]
  }

  const pages: string[][] = [[]]
  let y = H - M
  const page = () => pages[pages.length - 1]
  const newPage = () => { pages.push([]); y = H - M }
  const ensure = (h: number) => { if (y - h < BOTTOM) newPage() }
  const draw = (ops: string[], x: number, yy: number, size: number, bold: boolean, line: Line, gray = false) => {
    const color = gray ? '0.35 g 0.35 G' : '0 g 0 G'
    let cx = x
    for (const p of line.pieces) {
      const u = use(p.font), fake = bold && !HAS_BOLD.has(p.font)
      const state = `${color} ${fake ? `2 Tr ${(size * 0.03).toFixed(2)} w` : '0 Tr'} /${u.res} ${size} Tf`
      let tj: string[] = [], start = cx
      const flush = () => { if (tj.length) ops.push(`BT ${state} ${start.toFixed(2)} ${yy.toFixed(2)} Td [${tj.join(' ')}] TJ ET`); tj = [] }
      for (const g of p.glyphs) {
        const cid = u.subset.includeGlyph(g.gid)
        u.widths.set(cid, Math.round(g.w)); if (g.text && !u.unicode.has(cid)) u.unicode.set(cid, g.text)
        if (Math.abs(g.dx) > 0.5 || Math.abs(g.dy) > 0.5) { // positioned mark: draw on its own
          flush()
          ops.push(`BT ${state} ${(cx + g.dx * size / 1000).toFixed(2)} ${(yy + g.dy * size / 1000).toFixed(2)} Td <${hex4(cid)}> Tj ET`)
          cx += g.adv * size / 1000; start = cx
          continue
        }
        if (!tj.length) start = cx
        tj.push(`<${hex4(cid)}>`)
        const adj = Math.round(g.w) - g.adv
        if (Math.abs(adj) > 0.05) tj.push(adj.toFixed(1))
        cx += g.adv * size / 1000
      }
      flush()
    }
  }
  const put = (x: number, size: number, bold: boolean, line: Line, gray = false) => draw(page(), x, y, size, bold, line, gray)

  for (const b of blocks) {
    if (b.kind === 'pagebreak') { if (page().length) newPage(); continue }
    if (b.kind === 'rule') { ensure(10); y -= 4; page().push(`0.7 G 0.5 w ${M} ${y.toFixed(1)} m ${W - M} ${y.toFixed(1)} l S`); y -= 8; continue }
    if (b.kind === 'title' || b.kind === 'heading') {
      const size = b.kind === 'title' ? 17 : 12.5
      for (const l of wrapLines(b.text, W - 2 * M, size, true)) { ensure(size + 10); y -= size + 3; put(M, size, true, l) }
      y -= b.kind === 'title' ? 8 : 5; continue
    }
    if (b.kind === 'text') {
      const size = b.size ?? 10, x = M + (b.indent ?? 0), lead = size * 1.45
      for (const l of wrapLines(b.text, W - M - x, size, b.bold)) { ensure(lead + 2); y -= lead; put(x, size, Boolean(b.bold), l, b.muted) }
      y -= 3; continue
    }
    if (b.kind === 'bar') {
      ensure(18); y -= 14
      const [l] = wrapLines(b.label, 165, 9)
      if (l) put(M, 9, false, l)
      const x0 = M + 170, bw = W - M - x0, f = Math.max(0, Math.min(1, b.fraction))
      page().push(`0.85 g ${x0} ${(y - 2).toFixed(1)} ${bw} 9 re f 0.25 g ${x0} ${(y - 2).toFixed(1)} ${(bw * f).toFixed(1)} 9 re f`)
      continue
    }
    if (b.kind === 'table') {
      const total = b.columns.reduce((a, c) => a + c.width, 0), scale = (W - 2 * M) / total
      const widths = b.columns.map(c => c.width * scale)
      const drawRow = (cells: string[], bold: boolean) => {
        const wrapped = cells.map((c, i) => wrapLines(c, widths[i] - 6, 8.5, bold))
        const lines = Math.max(...wrapped.map(w => w.length))
        for (let li = 0; li < lines; li++) {
          if (y - 13 < BOTTOM) { newPage(); if (!bold) { drawHeader() } }
          y -= 12.5
          let x = M
          wrapped.forEach((w, i) => { if (w[li]) put(x + 2, 8.5, bold, w[li]); x += widths[i] })
        }
        y -= 3; page().push(`0.85 G 0.4 w ${M} ${(y + 1).toFixed(1)} m ${W - M} ${(y + 1).toFixed(1)} l S`)
      }
      const drawHeader = () => drawRow(b.columns.map(c => c.label), true)
      ensure(40); drawHeader()
      for (const r of b.rows) drawRow(r, false)
      y -= 6; continue
    }
  }
  pages.forEach((ops, i) => {
    const [foot] = wrapLines(`${meta.footer ?? meta.title} · page ${i + 1} of ${pages.length}`, W - 2 * M, 8)
    if (foot) draw(ops, M, 28, 8, false, foot, true)
  })

  // ── Serialise ──
  const objs: (string | Buffer)[] = []
  const add = (o: string | Buffer) => { objs.push(o); return objs.length }
  const stream = (dict: string, data: Buffer) => { const z = deflateSync(data); return Buffer.concat([Buffer.from(`<< ${dict} /Filter /FlateDecode /Length ${z.length} >>\nstream\n`, 'latin1'), z, Buffer.from('\nendstream', 'latin1')]) }
  add('<< /Type /Catalog /Pages 2 0 R >>')
  add('') // pages placeholder
  const fontRefs: string[] = []
  for (const [name, u] of used) {
    const f = font(name), k = 1000 / f.unitsPerEm
    let h = 7; for (const c of name + u.res) h = (h * 31 + c.charCodeAt(0)) >>> 0
    const tag = `${Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + Math.floor(h / 26 ** i) % 26)).join('')}+${name}`
    const data = Buffer.from(u.subset.encode())
    const file = add(stream(`/Length1 ${data.length}`, data))
    const bb = f.bbox
    const desc = add(`<< /Type /FontDescriptor /FontName /${tag} /Flags 4 /FontBBox [${[bb.minX, bb.minY, bb.maxX, bb.maxY].map(v => Math.round(v * k)).join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(f.ascent * k)} /Descent ${Math.round(f.descent * k)} /CapHeight ${Math.round((f.capHeight || f.ascent) * k)} /StemV 80 /FontFile2 ${file} 0 R >>`)
    const ws = [...u.widths].sort((a, b) => a[0] - b[0]).map(([cid, w]) => `${cid} [${w}]`).join(' ')
    const cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${tag} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /DW 1000 /W [${ws}] /CIDToGIDMap /Identity >>`)
    const entries = [...u.unicode].sort((a, b) => a[0] - b[0])
    const chunks: string[] = []
    for (let i = 0; i < entries.length; i += 100) {
      const part = entries.slice(i, i + 100)
      chunks.push(`${part.length} beginbfchar\n${part.map(([c, t]) => `<${hex4(c)}> ${utf16hex(t).replace('<FEFF', '<')}`).join('\n')}\nendbfchar`)
    }
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`
    const tu = add(stream('', Buffer.from(cmap, 'latin1')))
    const t0 = add(`<< /Type /Font /Subtype /Type0 /BaseFont /${tag} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`)
    fontRefs.push(`/${u.res} ${t0} 0 R`)
  }
  const resources = `<< /Font << ${fontRefs.join(' ')} >> >>`
  const kids: number[] = []
  for (const ops of pages) {
    const content = add(stream('', Buffer.from(ops.join('\n'), 'latin1')))
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${resources} /Contents ${content} 0 R >>`))
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`
  const info = add(`<< /Title ${utf16hex(clean(meta.title))} /Producer (Dungeon 404) >>`)

  const parts: Buffer[] = [Buffer.from('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n', 'latin1')]
  let size = parts[0].length
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(size)
    const body = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, 'latin1'), typeof o === 'string' ? Buffer.from(o, 'latin1') : o, Buffer.from('\nendobj\n', 'latin1')])
    parts.push(body); size += body.length
  })
  const xref = size
  parts.push(Buffer.from(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'latin1'))
  return Buffer.concat(parts)
}
