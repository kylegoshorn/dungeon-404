// The artwork production tools: queue, compatibility, preview labels, and the local Center. The importer: art-importer.test.ts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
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
import { filesOf, sameOutfit, visibleOutfit, type Outfit } from '../src/lib/art/stage/outfit.ts'
import { sized } from '../src/lib/art/sizes.ts'
import { stagedArt, start, webpFacts } from '../tools/art-center/server.ts'
import { FACES, LOOKS, REVEALS, REVEAL_MS, SEASON_BOARDS } from '../src/lib/art/production/boards.ts'
import { AURAS, PLATFORMS } from '../src/lib/art/stage/effects.ts'
import { REVEAL } from '../src/lib/loot/reveal.ts'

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
  const worn = (p: string) => QUEUE.filter(j => j.type === 'equipped' && j.portrait === p).map(j => j.item).sort(); assert.equal(worn('race-human-boy').length, 9); assert.deepEqual(worn('race-human-girl'), worn('race-human-boy'), 'both human characters get the same equipment')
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

test('review boards: only pieces that exist, seasons stay plans, and loot ideas are never longer than today', () => {
  const art = (f: string) => readdirSync(path.join(ROOT, 'public/art/crawl')).includes(f + '.webp'), aura = new Set(AURAS.map(a => a.key)), stand = new Set(PLATFORMS.map(p => p.key))
  for (const [r, o] of Object.entries(LOOKS)) {
    for (const id of [o.background, o.frame, o.companion, o.artifact, o.headwear]) if (id) assert.ok(live.has(id), `${r}: ${id}`)
    assert.ok(aura.has(o.aura) && stand.has(o.platform), r)
  }
  for (const [family, race] of Object.entries(FACES)) for (const l of ['boy', 'girl']) assert.equal(compatOf(`race-${race}-${l}`)?.family, family)
  assert.deepEqual(Object.keys(SEASON_BOARDS), EXPANSIONS.map(e => e.key))
  for (const e of EXPANSIONS) { const b = SEASON_BOARDS[e.key]; assert.ok(compatOf(`race-${b.race}-${b.look}`) && e.concepts.some(c => c.art === b.signature) && aura.has(b.aura) && stand.has(b.platform), e.key); for (const c of e.concepts) assert.ok(!live.has(c.art)) }
  for (const r of REVEALS) for (const id of [r.chest, r.platform, r.aura, r.item]) if (id) assert.ok(art(id), id)
  for (const [k, ms] of Object.entries(REVEAL_MS.signal)) assert.equal(ms, REVEAL[k as keyof typeof REVEAL].signalMs)
  const used = (readdirSync(path.join(ROOT, 'src'), { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f) && readFileSync(path.join(ROOT, 'src', f), 'utf8').includes('production/boards')); assert.deepEqual(used, [], 'the website never loads the boards')
})
test('a decision about a proposal is written down and changes nothing else', async t => {
  const work = mkdtempSync(path.join(tmpdir(), 'art-boards-')), before = process.env.ART_WORK; t.after(() => rmSync(work, { recursive: true, force: true }))
  assert.equal(before, undefined, 'this test starts its own Center')
  mkdirSync(path.join(work, 'proposals')); cpSync(path.join(ROOT, 'public/art/crawl/item-banana-for-scale.webp'), path.join(work, 'proposals/item-banana-for-scale.webp'))
  const row = (id: string, file: string) => ({ id, name: id, kind: 'item', slot: 'tool', rarity: 'common', verdict: 'first', why: 'x', proposal: { kind: 'repaint', file, size: 384 } })
  writeFileSync(path.join(work, 'audit.json'), JSON.stringify({ items: [row('item-banana-for-scale', 'item-banana-for-scale.webp'), row('item-gone', 'item-gone.webp'), row('item-escape', '../status.json')] })); writeFileSync(path.join(work, 'status.json'), '{}')
  const code = `const { start } = await import(${JSON.stringify(path.join(ROOT, 'tools/art-center/server.ts'))}); const { server, token, url } = await start({ port: 0, app: false })
const post = async (b, h = {}) => { const r = await fetch(url + '/decide', { method: 'POST', headers: { origin: url, 'x-art-token': token, ...h }, body: JSON.stringify(b) }); return [r.status, r.status === 403 ? null : (await r.json()).ok] }
const ok = { ids: ['item-banana-for-scale'], choice: 'yes', by: 'Test' }, data = await (await fetch(url + '/data.json')).json()
console.log(JSON.stringify({ offered: data.reviewed.filter(r => r.proposal).map(r => r.id), noToken: await post(ok, { 'x-art-token': 'x' }), noName: await post({ ...ok, by: ' ' }), badChoice: await post({ ...ok, choice: 'constructor' }), gone: await post({ ...ok, ids: ['item-gone'] }), good: await post(ok), picture: (await fetch(url + '/proposals/item-banana-for-scale.webp')).status, outside: (await fetch(url + '/proposals/..%2fstatus.json')).status })); server.close()`
  const out = JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', code], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ART_WORK: work, NODE_ENV: 'test' } })) as Record<string, unknown>
  assert.deepEqual(out, { offered: ['item-banana-for-scale'], noToken: [403, null], noName: [400, false], badChoice: [400, false], gone: [400, false], good: [200, true], picture: 200, outside: 404 })
  const saved = JSON.parse(readFileSync(path.join(work, 'decisions.json'), 'utf8')) as Record<string, { choice: string; by: string }>
  assert.deepEqual(Object.keys(saved), ['item-banana-for-scale']); assert.equal(saved['item-banana-for-scale'].by, 'Test'); assert.equal(readFileSync(path.join(work, 'status.json'), 'utf8'), '{}')
})
test('a worn piece keeps its wide canvas on every page', () => {
  // `.workspace img { max-width: 100% }` surrounds all student pages. Without this rule every fitted hat would float above the head.
  assert.match(readFileSync(path.join(ROOT, 'src/components/character-stage.css'), 'utf8'), /\.cst \.cst-item \{ max-width: none; \}/)
})
test('nobody sees a character half dressed: fitted pictures appear together, whatever arrives first', () => {
  const LIST = { 'race-human-boy': { bare: true as const, items: { cap: { front: true as const }, crown: { front: true as const }, cape: { front: true as const, back: true as const } } } }
  const lost: string[] = [], wear = (hat: string | null, cape = false, portrait = 'race-human-boy'): Outfit => {
    const c = compose({ portrait, headwear: hat ? { id: hat, name: hat } : null, accessory: cape ? { id: 'cape', name: 'cape' } : null, art: () => undefined, equipped: LIST, usable: s => !lost.includes(s), layout: 'hero' })
    return { at: portrait, portrait: c.body ?? `/art/${portrait}.webp`, full: c.body, worn: c.placed.map(p => ({ ...p, file: p.src })) } }
  const NORMAL = '/art/t/race-human-boy.webp', see = (o: Outfit) => [o.portrait, ...o.worn.map(w => w.file)]
  // Without equipment nothing waits, even before the first picture is here.
  const bare = wear(null); assert.deepEqual(visibleOutfit(bare, null, [], NORMAL), { now: bare, waits: false, complete: true })
  // With a hat: every order of arrival shows the normal portrait until the last file, then everything at once.
  const both = wear('cap', true), files = filesOf(both); assert.equal(files.length, 4); assert.ok(files[0].endsWith('/body.webp'))
  for (let have = 0; have < 16; have++) { const v = visibleOutfit(both, null, files.filter((_, i) => have >> i & 1), NORMAL); assert.equal(v.complete, have === 15); assert.deepEqual(see(v.now), have === 15 ? files : [NORMAL]) }
  // Another hat: the old one stays until the new one is here. Taking it off: the hat stays until the whole portrait is here.
  const crown = wear('crown', true); assert.deepEqual(see(visibleOutfit(crown, both, files, NORMAL).now), files); assert.deepEqual(see(visibleOutfit(crown, both, [...files, ...filesOf(crown)], NORMAL).now), filesOf(crown))
  assert.deepEqual(see(visibleOutfit(bare, both, files, NORMAL).now), files); assert.deepEqual(see(visibleOutfit(bare, both, [...files, bare.portrait!], NORMAL).now), [bare.portrait])
  // The hat never arrives: the composition makes it a badge, and the normal portrait comes back. The cape stays fitted.
  lost.push(files.find(f => f.endsWith('/cap.webp'))!); const without = wear('cap', true); assert.ok(!filesOf(without).some(f => f.includes('cap.webp') || f.includes('body'))); assert.equal(without.worn.length, 2)
  assert.deepEqual(see(visibleOutfit(without, null, [], NORMAL).now), [NORMAL])
  // Another character never wears the old character's pictures for a moment.
  const other = wear('cap', false, 'race-robot-boy'); assert.deepEqual(see(visibleOutfit({ ...other, worn: both.worn }, both, files, '/art/t/race-robot-boy.webp').now), ['/art/t/race-robot-boy.webp'])
  assert.ok(sameOutfit(both, { ...both })); assert.ok(!sameOutfit(both, crown)); assert.ok(!sameOutfit(null, both))
})
test('the character scene never catches a tap, and in a narrow window a fitted hat gets room below the buttons', () => {
  assert.match(readFileSync(path.join(ROOT, 'src/components/character-stage.css'), 'utf8'), /\.cst > \.cst-scene \{ pointer-events: none; \}/)
  const css = readFileSync(path.join(ROOT, 'src/app/crawler/cinematic.css'), 'utf8'), narrow = css.slice(css.indexOf('@media (max-width: 700px)')), rules = [...narrow.slice(0, narrow.indexOf('\n}')).matchAll(/^.*\.cx-hero:has\(.*$/gm)].map(m => m[0].trim())
  assert.equal(rules.length, 3); for (const r of rules) { assert.match(r, /^\.cx-hero:has\(\.cst-head\[data-src\*='/); assert.match(r, /\{ padding-top: [^;]+; \}$/, 'room above the character, nothing else') }
})
test('only the three tall Slime hats get more room in landscape', () => {
  const all = readFileSync(path.join(ROOT, 'src/app/crawler/cinematic.css'), 'utf8'), css = all.slice(0, all.indexOf('@media (max-width: 700px)')), rules = [...css.matchAll(/^.*\.cx-hero:has\(.*$/gm)].map(m => m[0].trim())
  assert.match(css, /@media \(orientation: landscape\) \{\n {2}\.cx-hero:has\([^\n]*\n {2}\.cx-hero:has\([^\n]*\n\}/); assert.equal(rules.length, 2, 'both rules stand inside the landscape block')
  for (const r of rules) { assert.match(r, /\[data-src\*='\/race-slime-'\]/); assert.match(r, /\{ padding-top: (16|40)px; \}$/, 'room above the character, nothing else') }
  const named = rules.flatMap(r => [...r.matchAll(/\[data-src\$='\/(item-[a-z-]+)\.webp'\]/g)].map(m => m[1])).sort()
  assert.deepEqual(named, ['item-pirate-hat-of-legal-sailing', 'item-the-thinking-cap', 'item-viking-helmet-of-indoor-voice'])
  for (const id of named) assert.ok(QUEUE.some(j => j.name === `race-slime-boy__${id}`), `${id} is a fitted hat of the Slime`)
  // The rule finds a hat by the address that the stage writes into data-src.
  assert.equal(equippedFiles('race-slime-boy', 'item-the-thinking-cap', { 'race-slime-boy': { items: { 'item-the-thinking-cap': { front: true } } } })?.front, '/art/equipped/race-slime-boy/item-the-thinking-cap.webp')
})
