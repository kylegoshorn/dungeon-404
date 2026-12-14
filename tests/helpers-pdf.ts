// Reads back the text a Dungeon 404 PDF draws, through each embedded font's ToUnicode map,
// the same way a PDF reader's copy/search does. Lines are grouped by baseline.
import { inflateSync } from 'node:zlib'

function objects(pdf: Buffer) {
  const s = pdf.toString('latin1'), out = new Map<number, { dict: string; stream?: Buffer }>()
  for (const m of s.matchAll(/(\d+) 0 obj\n/g)) {
    const start = m.index! + m[0].length, end = s.indexOf('\nendobj', start)
    const body = s.slice(start, end), at = body.indexOf('\nstream\n')
    if (at < 0) { out.set(Number(m[1]), { dict: body }); continue }
    const raw = pdf.subarray(start + at + 8, start + body.lastIndexOf('\nendstream'))
    out.set(Number(m[1]), { dict: body.slice(0, at), stream: /FlateDecode/.test(body.slice(0, at)) ? inflateSync(raw) : raw })
  }
  return out
}

function unicodeMap(cmap: string) {
  const map = new Map<string, string>()
  for (const block of cmap.matchAll(/beginbfchar\n([\s\S]*?)endbfchar/g))
    for (const [, cid, hex] of block[1].matchAll(/<([0-9A-F]{4})> <([0-9A-F]+)>/g)) {
      const units: number[] = []
      for (let i = 0; i < hex.length; i += 4) units.push(parseInt(hex.slice(i, i + 4), 16))
      map.set(cid, String.fromCharCode(...units))
    }
  return map
}

export function pdfPages(pdf: Buffer): string[] {
  const objs = objects(pdf)
  const fontMaps = new Map<number, Map<string, string>>()
  for (const [n, o] of objs) {
    const tu = /\/Subtype \/Type0[\s\S]*\/ToUnicode (\d+) 0 R/.exec(o.dict)
    if (tu) fontMaps.set(n, unicodeMap(objs.get(Number(tu[1]))!.stream!.toString('latin1')))
  }
  const kids = /\/Kids \[([^\]]*)\]/.exec([...objs.values()].find(o => /\/Type \/Pages/.test(o.dict))!.dict)![1].match(/\d+(?= 0 R)/g)!.map(Number)
  return kids.map(k => {
    const page = objs.get(k)!.dict
    const res = new Map([...page.matchAll(/\/(F\d+) (\d+) 0 R/g)].map(m => [m[1], fontMaps.get(Number(m[2]))!]))
    const content = objs.get(Number(/\/Contents (\d+) 0 R/.exec(page)![1]))!.stream!.toString('latin1')
    const lines = new Map<string, { x: number; t: string }[]>()
    for (const bt of content.matchAll(/BT ([\s\S]*?) ET/g)) {
      const f = /\/(F\d+) [\d.]+ Tf/.exec(bt[1]), td = /([\d.-]+) ([\d.-]+) Td/.exec(bt[1])
      if (!f || !td) continue
      const map = res.get(f[1])!, hexes = [...bt[1].matchAll(/<([0-9A-F]+)>/g)].map(m => m[1])
      const t = hexes.map(h => h.match(/.{4}/g)!.map(c => map.get(c) ?? '�').join('')).join('')
      const y = Number(td[2]).toFixed(0)
      if (!lines.has(y)) lines.set(y, [])
      lines.get(y)!.push({ x: Number(td[1]), t })
    }
    return [...lines.entries()].sort((a, b) => Number(b[0]) - Number(a[0]))
      .map(([, parts]) => parts.sort((a, b) => a.x - b.x).map(p => p.t).join('')).join('\n')
  })
}

export const pdfText = (pdf: Buffer) => pdfPages(pdf).join('\n')
