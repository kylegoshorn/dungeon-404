/** A small stand-in for one device (iPad or teacher computer): its own cookies, real pages and real server actions. */
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'

type Action = { id: string; page: string }
const manifest = JSON.parse(readFileSync('.next/server/server-reference-manifest.json', 'utf8')).node as Record<string, { exportedName?: string; filename?: string; workers: Record<string, unknown> }>
export function action(name: string, file: string): Action {
  const hit = Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename?.endsWith(`actions/${file}.ts`))
  if (!hit) throw Error(`Action ${name} is not in the build`)
  const pages = Object.keys(hit[1].workers).filter(p => !p.includes('['))
  const page = pages.find(p => p === 'app/page' || p === 'app/join/page' || p === 'app/crawler/page') ?? pages[0]
  return { id: hit[0], page: page.replace(/^app/, '').replace(/\/page$/, '') || '/' }
}

/** One entry per request: what it was, how long it took, and whether the site itself failed (HTTP 500 or no answer). */
export const log: { kind: string; ms: number; status: number }[] = []

/** The value an action returned, from the framework's reply format. */
function reply(buf: Buffer): unknown {
  const rows = new Map<string, unknown>(); let at = 0
  while (at < buf.length) {
    const colon = buf.indexOf(58, at); if (colon < 0) break
    const id = buf.subarray(at, colon).toString()
    if (buf[colon + 1] === 84) { // T<hex length>,<text>
      const comma = buf.indexOf(44, colon), n = parseInt(buf.subarray(colon + 2, comma).toString(), 16)
      rows.set(id, buf.subarray(comma + 1, comma + 1 + n).toString()); at = comma + 1 + n; continue
    }
    let end = buf.indexOf(10, colon); if (end < 0) end = buf.length
    try { rows.set(id, JSON.parse(buf.subarray(colon + 1, end).toString())) } catch { /* not a plain value */ }
    at = end + 1
  }
  const read = (v: unknown): unknown => typeof v === 'string' ? (/^\$[0-9a-f]+$/.test(v) && rows.has(v.slice(1)) ? read(rows.get(v.slice(1))) : v === '$undefined' ? undefined : v.startsWith('$$') ? v.slice(1) : v.startsWith('$D') ? v.slice(2) : v)
    : Array.isArray(v) ? v.map(read) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, read(x)])) : v
  const head = rows.get('0') as { a?: string } | undefined
  return head?.a ? read(rows.get(head.a.replace('$@', ''))) : undefined
}

export class Device {
  cookies = new Map<string, string>()
  base: string
  constructor(base: string) { this.base = base }
  /** The same device answered by the other copy of the website, as a host may do for any request. */
  via(base: string) { const d = new Device(base); d.cookies = this.cookies; return d }
  copy() { const d = new Device(this.base); d.cookies = new Map(this.cookies); return d }

  private async send(kind: string, path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers)
    if (this.cookies.size) headers.set('cookie', [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '))
    headers.set('x-forwarded-for', '203.0.113.7') // the whole school shares one address (a documentation address)
    const t = performance.now()
    let res: Response, body: Buffer
    try { res = await fetch(this.base + path, { ...init, headers, redirect: 'manual' }); body = Buffer.from(await res.arrayBuffer()) }
    catch (e) { log.push({ kind, ms: performance.now() - t, status: 0 }); throw e }
    log.push({ kind, ms: performance.now() - t, status: res.status })
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(';'), i = pair.indexOf('='), name = pair.slice(0, i).trim(), value = pair.slice(i + 1)
      if (!value || attrs.some(a => /max-age=0/i.test(a)) || attrs.some(a => /expires=Thu, 01 Jan 1970/i.test(a))) this.cookies.delete(name); else this.cookies.set(name, value)
    }
    return { res, body }
  }
  async get(kind: string, path: string) { const { res, body } = await this.send(kind, path); return { status: res.status, location: res.headers.get('location'), text: body.toString() } }
  async json<T>(kind: string, path: string) { const r = await this.get(kind, path); return { status: r.status, data: (r.text.startsWith('{') ? JSON.parse(r.text) : null) as T } }
  private async post(kind: string, a: Action, body: BodyInit, type?: string) {
    const { res, body: out } = await this.send(kind, a.page, { method: 'POST', body, headers: { 'next-action': a.id, accept: 'text/x-component', origin: this.base, ...(type ? { 'content-type': type } : {}) } })
    return { status: res.status, redirect: res.headers.get('x-action-redirect')?.split(';')[0] ?? null, value: reply(out) }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async call(kind: string, a: Action, ...args: unknown[]): Promise<any> { return (await this.post(kind, a, JSON.stringify(args), 'text/plain;charset=UTF-8')).value }
  async form(kind: string, a: Action, fields: Record<string, string>) {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) f.append(`_1_${k}`, v)
    f.append('0', '[{},"$K1"]')
    return this.post(kind, a, f)
  }
}
