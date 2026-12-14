// Minimal, dependency-free PDF writer for printable teacher reports (US Letter, Helvetica).
// Text flows across pages; long answers wrap and continue. Characters outside WinAnsi are replaced.
export type Block =
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string; size?: number; bold?: boolean; indent?: number; muted?: boolean }
  | { kind: 'table'; columns: { label: string; width: number }[]; rows: string[][] }
  | { kind: 'rule' }
  | { kind: 'pagebreak' }
  | { kind: 'bar'; label: string; fraction: number }

const W = 612, H = 792, M = 48, BOTTOM = 56
// Helvetica average glyph widths (per 1000 em) for wrapping. Good enough for layout; never clips text.
const narrow = new Set([...'iljtfrI.,;:\'!|()[] '])
const wide = new Set([...'mwMW@%'])
const charW = (c: string, size: number, bold: boolean) => (narrow.has(c) ? 280 : wide.has(c) ? 850 : /[A-Z0-9]/.test(c) ? 650 : 540) * size / 1000 * (bold ? 1.06 : 1)
const textW = (s: string, size: number, bold = false) => [...s].reduce((a, c) => a + charW(c, size, bold), 0)

function latin1(s: string) {
  return s.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/·/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?')
}
const pdfStr = (s: string) => `(${latin1(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')})`

export function wrap(text: string, width: number, size: number, bold = false): string[] {
  const out: string[] = []
  for (const para of latin1(String(text ?? '')).split('\n')) {
    let line = ''
    for (const word of para.split(/(\s+)/)) {
      if (!word) continue
      const next = line + word
      if (textW(next, size, bold) <= width || !line.trim()) {
        if (textW(next, size, bold) > width) { // a single very long token: hard-split it
          let chunk = ''
          for (const ch of next) { if (textW(chunk + ch, size, bold) > width) { out.push(chunk); chunk = '' } chunk += ch }
          line = chunk
        } else line = next
      } else { out.push(line.trimEnd()); line = word.trimStart() }
    }
    out.push(line.trimEnd())
  }
  return out
}

export function writePdf(blocks: Block[], meta: { title: string; footer?: string }): Buffer {
  const pages: string[][] = [[]]
  let y = H - M
  const page = () => pages[pages.length - 1]
  const newPage = () => { pages.push([]); y = H - M }
  const ensure = (h: number) => { if (y - h < BOTTOM) newPage() }
  const put = (x: number, size: number, bold: boolean, s: string, gray = false) =>
    page().push(`BT ${gray ? '0.35 g ' : '0 g '}/${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td ${pdfStr(s)} Tj ET`)

  for (const b of blocks) {
    if (b.kind === 'pagebreak') { if (page().length) newPage(); continue }
    if (b.kind === 'rule') { ensure(10); y -= 4; page().push(`0.7 G 0.5 w ${M} ${y.toFixed(1)} m ${W - M} ${y.toFixed(1)} l S`); y -= 8; continue }
    if (b.kind === 'title' || b.kind === 'heading') {
      const size = b.kind === 'title' ? 17 : 12.5
      for (const l of wrap(b.text, W - 2 * M, size, true)) { ensure(size + 10); y -= size + 2; put(M, size, true, l) }
      y -= b.kind === 'title' ? 8 : 5; continue
    }
    if (b.kind === 'text') {
      const size = b.size ?? 10, x = M + (b.indent ?? 0)
      for (const l of wrap(b.text, W - M - x, size, b.bold)) { ensure(size + 4); y -= size + 3; put(x, size, Boolean(b.bold), l, b.muted) }
      y -= 3; continue
    }
    if (b.kind === 'bar') {
      ensure(18); y -= 14
      put(M, 9, false, b.label)
      const x0 = M + 170, bw = W - M - x0, f = Math.max(0, Math.min(1, b.fraction))
      page().push(`0.85 g ${x0} ${(y - 2).toFixed(1)} ${bw} 9 re f 0.25 g ${x0} ${(y - 2).toFixed(1)} ${(bw * f).toFixed(1)} 9 re f`)
      continue
    }
    if (b.kind === 'table') {
      const total = b.columns.reduce((a, c) => a + c.width, 0), scale = (W - 2 * M) / total
      const widths = b.columns.map(c => c.width * scale)
      const drawRow = (cells: string[], bold: boolean) => {
        const wrapped = cells.map((c, i) => wrap(c, widths[i] - 6, 8.5, bold))
        const lines = Math.max(...wrapped.map(w => w.length))
        for (let li = 0; li < lines; li++) {
          if (y - 12 < BOTTOM) { newPage(); if (!bold) { drawHeader() } }
          y -= 11.5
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

  const objs: string[] = []
  const add = (s: string) => { objs.push(s); return objs.length }
  add('<< /Type /Catalog /Pages 2 0 R >>')
  add('') // pages placeholder
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
  const kids: number[] = []
  pages.forEach((ops, i) => {
    const foot = `BT 0.4 g /F1 8 Tf ${M} 28 Td ${pdfStr(`${meta.footer ?? meta.title} - page ${i + 1} of ${pages.length}`)} Tj ET`
    const stream = [...ops, foot].join('\n')
    const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`)
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`))
  })
  objs[1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`
  const info = add(`<< /Title ${pdfStr(meta.title)} /Producer (Dungeon 404) >>`)
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets: number[] = []
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(out, 'latin1')
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
