// The Artwork Production Center: a local tool for Kyle's own computer. `npm run art:center`, then open the address it prints.
//
// It is not part of the website: it lives outside src/app and public/, the website build never includes it, it has no
// database and no student data, and it listens on this computer only (127.0.0.1). It refuses to start on a server.
import { spawn } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { build } from 'esbuild'
import { LOOT_KINDS, libraryRows } from '../../src/lib/content/library.ts'
import { EXPANSIONS } from '../../src/lib/collections/seasonal.ts'
import { PORTRAIT_IDS } from '../../src/lib/art/production/compat.ts'
import { QUEUE, jobOf, statusOf, type Entry } from '../../src/lib/art/production/queue.ts'
import { EQUIPPED, type EquippedArt } from '../../src/lib/art/stage/equipped.ts'
import { CHOICES, type Decision, type Reviewed } from '../../src/lib/art/production/boards.ts'

const ROOT = path.resolve(import.meta.dirname, '../..'), WORK = process.env.ART_WORK ?? path.join(ROOT, 'art-production'), APP = path.join(WORK, 'app'), PUBLIC = path.join(ROOT, 'public')
const MAX = 25 * 1024 * 1024, TYPES: Record<string, string> = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

/** Size and transparency from the first bytes of a WebP. */
export function webpFacts(file: string) {
  if (!existsSync(file)) return null
  const b = readFileSync(file), kind = b.toString('latin1', 12, 16), kb = Math.round(b.length / 102.4) / 10
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null
  if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), kb, transparent: !!(b[20] & 16) }
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { width: 1 + (n & 0x3fff), height: 1 + ((n >> 14) & 0x3fff), kb, transparent: !!((n >>> 28) & 1) } }
  return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, kb, transparent: false }
}
const json = <T>(f: string, none: T): T => { try { return JSON.parse(readFileSync(path.join(WORK, f), 'utf8')) as T } catch { return none } }
const saved = () => json<Record<string, Entry & { files?: Record<string, string> }>>('status.json', {})
/** Checked paintings that are not in the game yet, in the shape the renderer reads. */
export function stagedArt(all: Record<string, Entry & { files?: Record<string, string> }>): EquippedArt {
  const out: Record<string, { bare?: true; items: Record<string, { front?: true; back?: true }> }> = {}
  for (const [name, e] of Object.entries(all)) {
    const j = jobOf(name)
    if (j?.type !== 'equipped' || !e.files || !['validated', 'approved'].includes(e.status)) continue
    for (const rel of Object.keys(e.files)) {
      const m = /^equipped\/([a-z0-9-]+)\/([a-z0-9-]+)\.webp$/.exec(rel); if (!m) continue
      const p = out[m[1]] ??= { items: {} }
      if (m[2] === 'body') p.bare = true
      else (p.items[j.item] ??= {})[m[2].endsWith('-back') ? 'back' : 'front'] = true
    }
  }
  return out
}
/** The review of all collectibles (scripts/premium/art-audit.py), with only those proposals whose picture is really there. */
const reviewed = () => { const a = json<{ items: Reviewed[]; portraits?: Reviewed[] }>('audit.json', { items: [] }); return [...a.items, ...a.portraits ?? []].map(({ proposal, ...r }): Reviewed => ({ ...r, ...(proposal && /^[a-z0-9-]+\.webp$/.test(proposal.file) && inside(path.join(WORK, 'proposals'), proposal.file) ? { proposal } : {}) })) }
const decisions = () => json<Record<string, Decision>>('decisions.json', {})
/** Writes down an answer about a proposal. It never touches the game: a yes is a note for the person who makes the change. */
function decide(ids: string[], choice: string, by: string, note: string) {
  const known = new Set(reviewed().filter(r => r.proposal).map(r => r.id)), who = by.trim().slice(0, 40), why = note.trim().slice(0, 300)
  if (!Object.hasOwn(CHOICES, choice) || !ids.length || ids.some(i => !known.has(i))) return { ok: false, text: 'Unknown choice or picture.' }
  if (!who) return { ok: false, text: 'Write who decides.' }
  const all = { ...decisions() }, at = new Date().toISOString().slice(0, 16) + 'Z'
  for (const i of ids) all[i] = { choice: choice as Decision['choice'], by: who, ...(why ? { note: why } : {}), at }
  const f = path.join(WORK, 'decisions.json'); writeFileSync(f + '.new', JSON.stringify(Object.fromEntries(Object.entries(all).sort(([a], [b]) => a < b ? -1 : 1)), null, 1) + '\n'); renameSync(f + '.new', f)
  return { ok: true, text: `Saved for ${ids.length} ${ids.length === 1 ? 'picture' : 'pictures'}. The game was not changed.` }
}
const art = (id: string) => { const f = `art/crawl/${id}.webp`, x = webpFacts(path.join(PUBLIC, f)); return x && { ...x, file: `public/${f}`, thumb: existsSync(path.join(PUBLIC, `art/crawl/t/${id}.webp`)) } }
export function data() {
  const all = saved()
  return {
    items: libraryRows().filter(r => (LOOT_KINDS as readonly string[]).includes(r.kind)).map(({ id, kind, name, slot, rarity, data: { art: a, glyph, color } }) => ({ id, kind, name, slot, rarity, data: { art: a, glyph, color }, facts: art(id), fitted: [...Object.entries(EQUIPPED)].filter(([, p]) => Object.hasOwn(p.items, id)).map(([p]) => p) })),
    portraits: PORTRAIT_IDS.map(id => ({ id, facts: art(id) })),
    seasons: EXPANSIONS.map(e => ({ key: e.key, name: e.name, image: `/art/crawl/season-${e.key}.webp`, concepts: e.concepts })),
    jobs: QUEUE.map(j => ({ ...j, state: current(j.name, statusOf(j, all)), look: existsSync(path.join(WORK, 'staging', j.name, 'look.jpg')) })),
    staged: stagedArt(all), report: json<unknown>('reports/validation.json', null), reviewed: reviewed(), decisions: decisions(),
  }
}

/** A picture that was uploaded and not prepared yet is waiting for its check. */
function current(name: string, e: Entry): Entry {
  const f = path.join(WORK, 'inbox', name + '.png')
  if (!existsSync(f) || !(['ready', 'needs-correction'] as string[]).includes(e.status) || (e.at && statSync(f).mtimeMs < Date.parse(e.at) + 60_000)) return e
  return { ...e, status: 'awaiting-validation' }
}
/** Never follows a path or link out of `base`. */
function inside(base: string, rel: string) {
  const f = path.join(base, path.normalize('/' + rel))
  try { const real = realpathSync(f); return real.startsWith(realpathSync(base) + path.sep) && statSync(real).isFile() ? real : null } catch { return null }
}
function find(p: string) {
  if (p.startsWith('/app/')) return inside(APP, p.slice(5))
  if (p.startsWith('/look/')) { const n = p.slice(6).replace(/\.jpg$/, ''); return jobOf(n) ? inside(path.join(WORK, 'staging', n), 'look.jpg') : null }
  if (p.startsWith('/staged/')) { const n = p.slice(8).replace(/\.webp$/, ''), e = saved()[n]; return jobOf(n)?.type === 'object' && e?.files && ['validated', 'approved'].includes(e.status) ? inside(path.join(WORK, 'staging', n), `art/crawl/${n}.webp`) : null }
  if (p.startsWith('/proposals/')) return inside(path.join(WORK, 'proposals'), p.slice(11))
  if (p.startsWith('/art/equipped/')) for (const [n, e] of Object.entries(saved())) if (e.files && Object.hasOwn(e.files, p.slice(5)) && !e.integrated && ['validated', 'approved'].includes(e.status)) { const f = inside(path.join(WORK, 'staging', n), p); if (f) return f }
  return p.startsWith('/art/') ? inside(path.join(PUBLIC, 'art'), p.slice(5)) : null
}
async function body(req: IncomingMessage, max: number) {
  const parts: Buffer[] = []; let n = 0
  for await (const c of req) { n += (c as Buffer).length; if (n > max) throw Object.assign(Error('This file is larger than 25 MB.'), { code: 413 }); parts.push(c as Buffer) }
  return Buffer.concat(parts)
}
let queue: Promise<unknown> = Promise.resolve()
/** The importer does all checks; it runs one at a time, without a shell. */
function importer(args: string[]) {
  const go = () => new Promise<{ ok: boolean; text: string }>(done => {
    const c = spawn(process.env.PYTHON ?? 'python3', [path.join(ROOT, 'scripts/premium/equip-import.py'), ...args], { cwd: ROOT, env: { ...process.env, ART_WORK: WORK, PYTHONDONTWRITEBYTECODE: '1' } }); let text = ''
    c.stdout.on('data', d => { text += d }); c.stderr.on('data', d => { text += d })
    c.on('error', () => done({ ok: false, text: 'Python 3 was not found. See docs/art-production/ART_CENTER.md.' }))
    c.on('close', code => done({ ok: code === 0, text: /No module named '(PIL|numpy)'/.test(text) ? 'The importer needs Pillow and NumPy. See docs/art-production/ART_CENTER.md.' : text.trim() }))
  })
  const r = queue.then(go); queue = r.catch(() => {}); return r
}
const COMMANDS = new Set(['check', 'import', 'approve', 'reject', 'integrate'])

export async function start({ port = 4040, app = true } = {}) {
  if (process.env.VERCEL || process.env.NODE_ENV === 'production' || process.env.DATABASE_URL) throw Error('The Artwork Production Center is a local tool. It does not start on a server, in production mode, or next to a database.')
  mkdirSync(APP, { recursive: true }); mkdirSync(path.join(WORK, 'inbox'), { recursive: true })
  if (app) await build({ entryPoints: [path.join(import.meta.dirname, 'main.tsx')], outfile: path.join(APP, 'main.js'), bundle: true, external: ['/art/*'], format: 'esm', target: ['es2022'], jsx: 'automatic', tsconfig: path.join(ROOT, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_PREMIUM': 'undefined', 'process.env.NEXT_PUBLIC_PREMIUM_ARTWORK': 'undefined' }, logLevel: 'error', loader: { '.woff2': 'file' } })
  const token = randomBytes(24).toString('hex'), hosts = () => { const p = (server.address() as { port: number }).port; return [`127.0.0.1:${p}`, `localhost:${p}`] }
  const HEAD = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" }
  const send = (res: ServerResponse, code: number, type: string, b: string | Buffer) => { res.writeHead(code, { ...HEAD, 'Content-Type': type }); res.end(b) }
  const reply = (res: ServerResponse, code: number, o: unknown) => send(res, code, 'application/json', JSON.stringify(o))
  const server = createServer(async (req, res) => {
    try {
      // Another website must not be able to reach this tool through the browser: right address, right origin, right token.
      if (!hosts().includes(req.headers.host ?? '')) return send(res, 403, 'text/plain', 'Forbidden')
      const url = new URL(req.url ?? '/', 'http://' + req.headers.host), p = url.pathname
      if (req.method === 'GET') {
        if (p === '/') return send(res, 200, 'text/html; charset=utf-8', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="art-token" content="${token}"><title>Artwork Production Center</title><link rel="stylesheet" href="/app/main.css"></head><body><div id="root"></div><script type="module" src="/app/main.js"></script></body></html>`)
        if (p === '/data.json') return reply(res, 200, data())
        let f: string | null = null; try { f = find(decodeURIComponent(p)) } catch { /* a broken address */ }
        return f ? send(res, 200, TYPES[path.extname(f)] ?? 'application/octet-stream', readFileSync(f)) : send(res, 404, 'text/plain', 'Not found')
      }
      const given = Buffer.from(String(req.headers['x-art-token'] ?? '')), want = Buffer.from(token)
      if (req.method !== 'POST' || !hosts().some(h => req.headers.origin === 'http://' + h) || given.length !== want.length || !timingSafeEqual(given, want)) return send(res, 403, 'text/plain', 'Forbidden')
      if (p === '/upload') {
        const name = url.searchParams.get('name') ?? ''
        if (!jobOf(name)) return reply(res, 400, { ok: false, text: `“${name.slice(0, 120)}” is not a file name from the queue. Rename the file exactly as shown.` })
        const b = await body(req, MAX), f = path.join(WORK, 'inbox', name + '.png'); writeFileSync(f + '.new', b); renameSync(f + '.new', f); return reply(res, 200, { ok: true, text: 'Saved' })
      }
      if (p === '/decide') {
        const q = JSON.parse((await body(req, 20_000)).toString()) as { ids?: unknown; choice?: unknown; by?: unknown; note?: unknown }, r = decide(Array.isArray(q.ids) ? q.ids.map(String).slice(0, 200) : [], String(q.choice), String(q.by ?? ''), String(q.note ?? ''))
        return reply(res, r.ok ? 200 : 400, r)
      }
      if (p === '/run') {
        const q = JSON.parse((await body(req, 20_000)).toString()) as { do?: unknown; names?: unknown; by?: unknown; why?: unknown; accept?: unknown }, names = Array.isArray(q.names) ? q.names.map(String) : []
        if (!COMMANDS.has(String(q.do)) || !names.length || names.length > 40 || names.some(n => !jobOf(n))) return reply(res, 400, { ok: false, text: 'Unknown command or picture.' })
        const cmd = String(q.do), files = names.map(n => path.join(WORK, 'inbox', n + '.png'))
        if (cmd === 'check' || cmd === 'import') return reply(res, 200, files.some(f => !existsSync(f)) ? { ok: false, text: 'Upload the picture first.' } : await importer([cmd, ...files]))
        if (cmd === 'integrate') return reply(res, 200, await importer([cmd, ...names]))
        const said = String((cmd === 'approve' ? q.by : q.why) ?? '').trim().slice(0, 300)
        if (names.length !== 1 || !said) return reply(res, 400, { ok: false, text: cmd === 'approve' ? 'Write who approves it.' : 'Write what has to change.' })
        return reply(res, 200, await importer(cmd === 'approve' ? [cmd, names[0], `--by=${said}`, ...(q.accept === true ? ['--accept-warnings'] : [])] : [cmd, names[0], `--why=${said}`]))
      }
      return send(res, 404, 'text/plain', 'Not found')
    } catch (e) { const code = (e as { code?: number }).code === 413 ? 413 : 400; if (!res.headersSent) reply(res, code, { ok: false, text: code === 413 ? (e as Error).message : 'That did not work.' }); else res.end() }
  })
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok) })
  return { server, token, url: `http://127.0.0.1:${(server.address() as { port: number }).port}` }
}
if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const { url } = await start({ port: Number(process.env.ART_PORT ?? 4040) }).catch(e => { console.error((e as { code?: string }).code === 'EADDRINUSE' ? 'The Artwork Production Center is already open. Go to http://127.0.0.1:4040' : (e as Error).message); process.exit(1) })
  console.log(`\nArtwork Production Center: open ${url}\nOnly this computer can see it. Press Control-C to stop.\n${readdirSync(path.join(WORK, 'inbox')).length} pictures in the inbox.`)
}
