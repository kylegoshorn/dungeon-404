// The artwork production tools: queue, compatibility, preview labels, and the local Center. The importer: art-importer.test.ts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { LOOT_KINDS, libraryRows } from '../src/lib/content/library.ts'
import { EXPANSIONS } from '../src/lib/collections/seasonal.ts'
import { compatOf, PORTRAIT_IDS, SAME_HEAD } from '../src/lib/art/production/compat.ts'
import { QUEUE, VIKING, statusOf } from '../src/lib/art/production/queue.ts'
import { labelFor, withStaged, type PreviewItem } from '../src/lib/art/production/preview.ts'
import { EQUIPPED, equippedFiles } from '../src/lib/art/stage/equipped.ts'
import { compose } from '../src/lib/art/stage/compose.ts'
import { sized } from '../src/lib/art/sizes.ts'
import { stagedArt, start, webpFacts } from '../tools/art-center/server.ts'

const ROOT = path.resolve(import.meta.dirname, '..'), rows = libraryRows(), live = new Map(rows.map(r => [r.id, r]))
const HELMET = 'race-human-boy__' + VIKING

test('queue: every fitted painting names a live item, a full portrait and a body that can wear it', () => {
  assert.equal(new Set(QUEUE.map(j => j.name)).size, QUEUE.length); assert.equal(new Set(QUEUE.map(j => j.destination)).size, QUEUE.length)
  assert.deepEqual(QUEUE.filter(j => j.priority === 1).map(j => j.type === 'equipped' && j.portrait), ['race-human-boy', 'race-robot-boy', 'race-raccoonfolk-boy', 'race-slime-boy'])
  for (const j of QUEUE) {
    assert.equal(j.file, j.name + '.png'); assert.ok(j.criteria.length && j.restrictions && j.width >= 1024)
    if (j.ready) { assert.ok(j.prompt.length > 200, j.name); assert.doesNotMatch(j.prompt, /undefined|null/) }
    if (j.type !== 'equipped') continue
    const r = live.get(j.item)!; assert.ok(r, j.item); assert.equal(r.slot, j.slot === 'back' ? 'accessory' : 'headwear'); assert.equal(j.rarity, r.rarity)
    const c = compatOf(j.portrait)!; assert.notEqual(c.fit[j.slot], 'badge', j.name); assert.notEqual(c.look, 'shared'); assert.equal(c.shares, null, 'no painting is ordered twice for a shared head')
  }
  const helmet = live.get(VIKING)!; assert.deepEqual([helmet.name, helmet.rarity, helmet.slot], ['Viking Helmet of Indoor Voice', 'rare', 'headwear'])
})
test('queue: planned seasonal pictures are not items, and the 177 collectibles are unchanged', () => {
  assert.equal(rows.filter(r => (LOOT_KINDS as readonly string[]).includes(r.kind)).length, 177)
  const season = QUEUE.filter(j => j.type === 'object' && j.season); assert.equal(season.length, EXPANSIONS.length * 7)
  for (const j of season) { assert.equal(live.has(j.item), false, j.item); assert.match(j.note ?? '', /Preview only/) }
  assert.equal(rows.some(r => (r.data as { collection?: string }).collection), false)
})
test('queue: the written documents match the source', () => { execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scripts/premium/art-production.ts', '--check'], { cwd: ROOT, stdio: 'pipe' }) })

test('compatibility: all 96 portraits have a row, a picture and an honest verdict', () => {
  const files = readdirSync(path.join(ROOT, 'public/art/crawl')).filter(f => /^(race-|crawler-recruit)/.test(f)).map(f => f.replace('.webp', '')).sort()
  assert.deepEqual([...PORTRAIT_IDS].sort(), files); assert.equal(files.length, 96)
  for (const p of PORTRAIT_IDS) assert.ok(compatOf(p)?.note, p)
  for (const bad of ['', 'constructor', 'race-constructor-boy', '__proto__', 'race-dog-boy', '../race-human-boy']) assert.equal(compatOf(bad), null, bad)
  const plan = JSON.parse(readFileSync(path.join(ROOT, 'scripts/premium/equip-pilot.json'), 'utf8')) as { characters: { portrait: string; also: string[] }[] }
  assert.deepEqual(Object.fromEntries(plan.characters.flatMap(c => c.also.map(a => [a, c.portrait]))), SAME_HEAD, 'the importer and the matrix share the same portraits')
})

test('preview labels never call unfinished work finished, and staged paintings never enter the game', () => {
  const item = (id: string) => { const r = live.get(id)!; return { ...r, data: r.data } as PreviewItem }, o = { queued: QUEUE.map(j => j.name), painted: () => true }
  assert.equal(labelFor(item(VIKING), 'headwear', 'race-human-boy', o), Object.hasOwn(EQUIPPED, 'race-human-boy') ? 'approved' : 'unfinished')
  assert.equal(labelFor(item(VIKING), 'headwear', 'race-crabfolk-boy', o), 'badge')
  assert.equal(labelFor({ ...item(VIKING), concept: true }, 'headwear', 'race-human-boy', o), 'concept')
  const staged = { 'race-crabfolk-boy': { bare: true as const, items: { [VIKING]: { front: true as const } } } }, before = JSON.stringify(EQUIPPED)
  assert.equal(labelFor(item(VIKING), 'headwear', 'race-crabfolk-boy', { ...o, staged }), 'validated')
  assert.ok(equippedFiles('race-crabfolk-boy', VIKING, withStaged(staged))); assert.equal(equippedFiles('race-crabfolk-boy', VIKING), null); assert.equal(JSON.stringify(EQUIPPED), before)
  assert.equal(sized('/art/equipped/race-human-boy/body.webp', 100), '/art/equipped/race-human-boy/t/body.webp'); assert.equal(sized('/art/equipped/race-human-boy/body.webp', 340), '/art/equipped/race-human-boy/body.webp')
})
test('a lost layer of a painted set falls back to the badge and the whole original portrait', () => {
  const hat = live.get(VIKING)!, equipped = { 'race-human-boy': { bare: true as const, items: { [VIKING]: { front: true as const } } } }, at = '/art/equipped/race-human-boy/'
  const go = (lost: string) => compose({ portrait: 'race-human-boy', headwear: hat, art: () => undefined, equipped, usable: s => s !== lost })
  assert.equal(go('').body, at + 'body.webp'); assert.equal(go('').badges.length, 0)
  for (const f of ['body.webp', VIKING + '.webp']) { const c = go(at + f); assert.equal(c.body, undefined, f); assert.equal(c.placed.length, 0); assert.equal(c.badges.length, 1) }
})

test('the Center is a local tool: not in the website, not on a server, not reachable from another site', async t => {
  const src = (d: string): string[] => readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? src(`${d}/${e.name}`) : [`${d}/${e.name}`])
  for (const f of src('src')) if (/\.(ts|tsx|mjs)$/.test(f)) assert.doesNotMatch(readFileSync(path.join(ROOT, f), 'utf8'), /tools\/art-center/, f)
  assert.equal(src('public').some(f => /art-center|art-production/.test(f)), false)
  for (const [k, v] of [['NODE_ENV', 'production'], ['VERCEL', '1'], ['DATABASE_URL', 'x']] as const) {
    const env: Record<string, string | undefined> = process.env, old = env[k]; env[k] = v; try { await assert.rejects(start({ port: 0, app: false }), /local tool/) } finally { if (old === undefined) delete env[k]; else env[k] = old }
  }
  // Its work folder is a temporary one, in a process of its own.
  const work = mkdtempSync(path.join(tmpdir(), 'art-center-')); t.after(() => rmSync(work, { recursive: true, force: true })); cpSync(path.join(ROOT, 'art-production/queue.json'), path.join(work, 'queue.json'))
  writeFileSync(path.join(work, 'run.mjs'), `const m=await import(${JSON.stringify(path.join(ROOT, 'tools/art-center/server.ts'))});const s=await m.start({port:0,app:false});console.log(JSON.stringify({url:s.url,token:s.token}))`)
  const env: Record<string, string | undefined> = { ...process.env, ART_WORK: work }; delete env.DATABASE_URL; delete env.NODE_ENV
  const child = execFile(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(work, 'run.mjs')], { env: env as NodeJS.ProcessEnv }); t.after(() => { child.kill() })
  const { url, token } = JSON.parse(await new Promise<string>((ok, no) => { child.stdout!.once('data', d => ok(String(d))); child.once('exit', () => no(Error('did not start'))) })) as { url: string; token: string }
  const u = new URL(url); assert.equal(u.hostname, '127.0.0.1')
  const ask = (method: string, p: string, headers: Record<string, string> = {}, body?: string) => new Promise<{ code: number; text: string }>((ok, no) => { const r = request({ host: u.hostname, port: u.port, method, path: p, headers: { Host: u.host, ...headers } }, s => { let b = ''; s.on('data', d => { b += d }); s.on('end', () => ok({ code: s.statusCode!, text: b })) }); r.on('error', no); r.end(body) })
  const own = { Origin: url, 'x-art-token': token }, helmet = `/upload?name=${HELMET}`
  assert.equal((await ask('GET', '/')).code, 200); assert.equal((await ask('GET', '/data.json')).code, 200); assert.equal((await ask('GET', '/art/crawl/race-human-boy.webp')).code, 200)
  assert.equal((await ask('GET', '/data.json', { Host: 'evil.example' })).code, 403, 'another host name (DNS rebinding)')
  assert.equal((await ask('POST', helmet, { ...own, Origin: 'https://evil.example' }, 'x')).code, 403); assert.equal((await ask('POST', helmet, { Origin: url }, 'x')).code, 403, 'no token'); assert.equal((await ask('POST', helmet, { ...own, 'x-art-token': 'x'.repeat(48) }, 'x')).code, 403)
  symlinkSync(path.join(ROOT, 'package.json'), path.join(work, 'app/link.js'))
  for (const p of ['/art/../../package.json', '/art/%2e%2e/%2e%2e/package.json', '/art/..%2f..%2fpackage.json', '/app/link.js', '/look/..%2f..%2fx.jpg', '/look/constructor.jpg', '/art/crawl', '/%']) assert.equal((await ask('GET', p)).code, 404, p)
  for (const n of ['../x', 'race-human-boy', '', 'constructor', HELMET + '%00']) assert.equal((await ask('POST', '/upload?name=' + n, own, 'x')).code, 400, n)
  const run = (o: object) => ask('POST', '/run', own, JSON.stringify(o))
  assert.equal((await run({ do: 'rm', names: [HELMET] })).code, 400); assert.equal((await run({ do: 'check', names: ['--help'] })).code, 400); assert.equal((await run({ do: 'approve', names: [HELMET] })).code, 400)
  assert.match((await run({ do: 'import', names: [HELMET] })).text, /Upload the picture first/)
  assert.deepEqual(readdirSync(path.join(work, 'inbox')), [])
})
test('the Center reads file facts, and shows only checked paintings', () => {
  assert.deepEqual(webpFacts(path.join(ROOT, 'public/art/crawl/race-human-boy.webp')) && [webpFacts(path.join(ROOT, 'public/art/crawl/race-human-boy.webp'))!.width, webpFacts(path.join(ROOT, 'public/art/crawl/race-human-boy.webp'))!.transparent], [768, true])
  assert.equal(webpFacts(path.join(ROOT, 'package.json')), null)
  const files = { [`equipped/race-human-boy/${VIKING}.webp`]: 'x', 'equipped/race-human-boy/body.webp': 'x', 'equipped/race-human-boy/t/body.webp': 'x' }
  assert.deepEqual(stagedArt({ [HELMET]: { status: 'validated', files } }), { 'race-human-boy': { bare: true, items: { [VIKING]: { front: true } } } })
  assert.deepEqual(stagedArt({ [HELMET]: { status: 'needs-correction', files }, unknown: { status: 'approved', files } }), {})
  assert.equal(statusOf(QUEUE[0], {}).status, 'ready')
})

