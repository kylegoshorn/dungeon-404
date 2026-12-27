// Premium look and collections: composition order, anchors with fallbacks, switches, catalog preservation, permanent
// completion, and the guard that keeps every unreleased item out of loot, crafting, grants, rewards and lists.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { freshDb, newStudent, uuid } from './helpers.ts'
import { chooseLook, craft, equip, getConfig, grantBox, grantContent, openBox, awardAchievement, DEFAULT_OWNED, GameError } from '../src/lib/game/engine.ts'
import { normalizeConfig, DEFAULT_CONFIG } from '../src/lib/game/config.ts'
import { DEFAULT_PREMIUM, normalizePremium, premiumFlags } from '../src/lib/premium/flags.ts'
import { compose, LAYERS, zOf, portraitBox } from '../src/lib/art/stage/compose.ts'
import { anchorsFor, portraitId } from '../src/lib/art/stage/anchors.ts'
import { CANVAS, EQUIPPED, FLOATING, equippedFiles, type EquippedArt } from '../src/lib/art/stage/equipped.ts'
import { sized } from '../src/lib/art/sizes.ts'
import { THUMBS } from '../src/lib/art/thumbs.ts'
import { paintedArt, crawlerPortraitPath } from '../src/lib/art/painted.ts'
import { LOOKS, effectOf } from '../src/lib/art/customize.ts'
import { CORE_SETS } from '../src/lib/collections/core.ts'
import { EXPANSIONS, effectiveStatus, isAvailable, normalizeCollections, releasedCollections } from '../src/lib/collections/seasonal.ts'
import { COMPLETED_PREF, progressOf } from '../src/lib/collections/progress.ts'
import { LOOT_KINDS, libraryRows } from '../src/lib/content/library.ts'

const PORTRAITS = readdirSync('public/art/crawl').filter(f => /^(race|crawler)-.+\.webp$/.test(f)).map(f => f.slice(0, -5))
const ITEMS = libraryRows().filter(r => (LOOT_KINDS as readonly string[]).includes(r.kind))
const it = (id: string, slot: string) => ({ id, name: id, slot })
type Db = Awaited<ReturnType<typeof freshDb>>
const setConfig = (db: Db, patch: object) => db.query('update settings set config = config || $1::jsonb where id = 1', [JSON.stringify(patch)])

const HAT = 'item-viking-helmet-of-indoor-voice', CAPE = 'item-cape-of-the-overachiever', SWORD = 'item-sword-of-refactoring', HEART = 'item-heart-of-the-dungeon'
/** Made-up entries: they show what happens once paintings exist. Nothing here is shipped. */
const SAMPLE: EquippedArt = { 'race-robot-boy': { bare: true, items: { [HAT]: { front: true }, [CAPE]: { front: true, back: true }, [SWORD]: { front: true } } } }
const outfit = { headwear: it(HAT, 'headwear'), accessory: it(CAPE, 'accessory'), tool: it(SWORD, 'tool'), artifact: it(HEART, 'artifact'), companion: it('comp-pet-rock', 'companion') }
const anyArt = (id: string) => `/art/crawl/${id}.webp`

test('equipment layers draw back to front in one fixed order', () => {
  assert.deepEqual([...LAYERS], ['background', 'aura', 'platform', 'back', 'portrait', 'body', 'head', 'hand', 'floating', 'companion', 'frame', 'foreground', 'badges'])
  const c = compose({ portrait: 'race-robot-boy', ...outfit, art: anyArt, equipped: SAMPLE })
  assert.deepEqual(c.placed.map(p => p.layer), ['back', 'body', 'head', 'hand', 'floating', 'companion'])
  assert.ok(zOf('back') < zOf('portrait') && zOf('portrait') < zOf('body') && zOf('body') < zOf('head')); assert.equal(c.badges.length, 0)
  assert.equal(c.body, '/art/equipped/race-robot-boy/body.webp', 'the portrait without its own cap is used under painted headwear')
  // Painted pieces share one canvas that lines up with the portrait: nothing is scaled or moved for one item.
  const painted = c.placed.filter(p => p.src.startsWith('/art/equipped/')); assert.equal(painted.length, 4)
  for (const p of painted) assert.deepEqual([p.left, p.top, p.width], [painted[0].left, painted[0].top, painted[0].width])
  assert.ok(Math.abs(painted[0].left - (c.portrait.left + CANVAS.left * c.portrait.width)) < 0.02)
  assert.equal(compose({ portrait: 'race-robot-boy', accessory: outfit.accessory, art: anyArt, equipped: SAMPLE }).body, undefined, 'only headwear replaces the portrait')
})

test('every portrait has an anchor decision, and every anchor stays on the picture', () => {
  assert.ok(PORTRAITS.length >= 90)
  for (const id of PORTRAITS) {
    const a = anchorsFor(id)
    assert.ok(a, `${id} has no anchors`)
    for (const k of ['head', 'face', 'neck', 'back'] as const) if (a[k]) for (const [n, max] of [[a[k].x, 100], [a[k].y, 100], [a[k].w, 100]] as const) assert.ok(n > 0 && n < max, `${id} ${k}`)
  }
  assert.equal(anchorsFor('race-crabfolk-boy')!.head, null, 'a crab wears no hat, on purpose')
  assert.deepEqual(anchorsFor('race-slime-boy-champion'), anchorsFor('race-slime-girl'), 'evolution stages share the race pose')
  for (const bad of ['race-studio-made', 'constructor', '__proto__', '']) assert.equal(anchorsFor(bad), null)
  assert.equal(portraitId('/art/crawl/t/race-robot-boy.webp'), 'race-robot-boy'); assert.equal(portraitId(null), null)
})

test('an inventory picture is never placed on a character as worn or held equipment', () => {
  for (const r of ITEMS.filter(r => r.kind === 'item')) for (const p of [...PORTRAITS, null]) {
    const c = compose({ portrait: p, [r.slot!]: r, art: anyArt })
    // Painted on the character OR a badge, never both and never twice. A cape is one piece in two layers, each at most once: one behind the body, one in front.
    assert.equal(new Set(c.placed.map(x => x.item.id)).size + c.badges.length, 1, `${r.id} on ${p} is shown exactly once`)
    assert.equal(new Set(c.placed.map(x => x.layer)).size, c.placed.length, `${r.id} on ${p}: no layer twice`); assert.ok(c.placed.length <= 2 && (c.placed.length < 2 || c.placed.some(x => x.layer === 'back')), `${r.id} on ${p}: at most front and back`)
    for (const x of c.placed) assert.ok(x.layer === 'floating' ? FLOATING.includes(x.item.id) : x.src.startsWith('/art/equipped/'), `${r.id} on ${p}: inventory art on the body`)
  }
  for (const id of FLOATING) assert.equal(ITEMS.find(r => r.id === id)?.slot, 'artifact', `${id} is a live artifact`)
  assert.ok(FLOATING.length <= 8, 'hovering stays special')
})

test('a piece without its own painting, or whose picture did not arrive, is a badge and the character stays whole', () => {
  const badges = (o: object) => { const c = compose({ portrait: 'race-robot-boy', ...outfit, art: anyArt, equipped: SAMPLE, ...o }); return [c.badges.map(b => b.slot), c.body] }
  const all = ['headwear', 'accessory', 'tool']
  assert.deepEqual(badges({ equipped: {} }), [all, undefined], 'no painting for anybody')
  // As shipped, whatever the list holds today: a badge exactly for the pieces that have no painting for this character.
  const own = EQUIPPED['race-robot-boy']?.items ?? {}; assert.deepEqual(badges({ equipped: undefined })[0], all.filter(slot => !own[(outfit as unknown as Record<string, { id: string }>)[slot].id]), 'as shipped')
  assert.deepEqual(badges({ portrait: 'race-robot-girl' }), [all, undefined], 'painted for another body')
  assert.deepEqual(badges({ portrait: null }), [all, undefined], 'drawn portrait')
  assert.deepEqual(badges({ usable: (s: string) => !s.endsWith('/body.webp') }), [['headwear'], undefined], 'no painted hat over the old cap')
  assert.deepEqual(badges({ usable: (s: string) => !s.endsWith('-back.webp') })[0], ['accessory'], 'never half a cape')
  assert.deepEqual(badges({ usable: () => false }), [[...all, 'artifact'], undefined])
  for (const bad of ['constructor', '__proto__', '']) { assert.equal(equippedFiles(bad, HAT, SAMPLE), null); assert.equal(equippedFiles('race-robot-boy', bad, SAMPLE), null) }
})

test('equipping never moves the character', () => {
  for (const p of PORTRAITS) for (const layout of ['card', 'hero'] as const) assert.deepEqual(compose({ portrait: p, ...outfit, art: anyArt, equipped: SAMPLE, layout }).portrait, portraitBox(anchorsFor(p), layout))
})

test('every registered equipped painting is a real file for a live item and a real portrait', () => {
  for (const [p, own] of Object.entries(EQUIPPED)) {
    assert.ok(PORTRAITS.includes(p), p)
    for (const id of Object.keys(own.items)) {
      const item = ITEMS.find(r => r.id === id); assert.ok(item, id)
      if (item.slot === 'headwear') assert.ok(own.bare, `${p}: painted headwear needs the portrait without its own cap`)
      const f = equippedFiles(p, id)!; assert.ok(f.front || f.back, id)
      for (const x of [f.front, f.back, f.body]) if (x) assert.ok(existsSync('public' + x), x)
    }
  }
})

test('grids load the small copies, one active character loads the full painting', () => {
  assert.equal(sized('/art/crawl/race-robot-boy.webp', 120), '/art/crawl/t/race-robot-boy.webp')
  assert.equal(sized('/art/crawl/race-robot-boy.webp', 340), '/art/crawl/race-robot-boy.webp')
  assert.equal(sized('/art/crawl/not-there.webp', 50), '/art/crawl/not-there.webp'); assert.equal(sized(undefined, 50), undefined)
  for (const id of THUMBS) { assert.ok(existsSync(`public/art/crawl/t/${id}.webp`), id); assert.ok(statSync(`public/art/crawl/t/${id}.webp`).size < 60_000, `${id} is a small file`) }
  assert.equal(readdirSync('public/art/crawl/t').length, THUMBS.length)
  assert.ok(crawlerPortraitPath('robot', 'boy') && paintedArt('item-rubber-chicken-of-mild-surprise') !== '')
})

test('no filter and no layout animation on character, aura, platform, equipment, gallery or loot layers', () => {
  const css = ['src/components/character-stage.css', 'src/components/painted.css', 'src/app/crawler/collection/collection.css', 'src/app/teacher/collections/collections.css', 'src/app/crawler/loot/reveal.css', 'src/components/game-art.css', 'src/app/crawler/inventory/looks.css'].map(f => [f, readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')] as const)
  for (const [f, text] of css) assert.doesNotMatch(text, /(^|[;{\s])(-webkit-)?(backdrop-)?filter:(?!\s*none\s*;)/, f)
  const cine = readFileSync('src/app/crawler/cinematic.css', 'utf8')
  assert.doesNotMatch(cine, /drop-shadow/); assert.doesNotMatch(cine, /\.cx-(portrait|companion|crate|loot)[^{}]*\{[^}]*[;{\s]filter:/)
  const stage = css[0][1]
  for (const [, body] of stage.matchAll(/@keyframes [\w-]+ \{([\s\S]*?\})\s*\}/g)) for (const [, p] of body.matchAll(/([a-z-]+):/g)) assert.ok(['transform', 'opacity'].includes(p), p)
  assert.match(stage, /prefers-reduced-motion: no-preference/); assert.match(stage, /html:not\(\[data-motion='reduce'\]\) \.cst\[data-live='yes'\]/)
  assert.equal((stage.match(/animation:/g) ?? []).length, 4, 'all four animations sit inside the motion-allowed block')
})

test('switches: safe defaults, damaged values, and off means the approved look', () => {
  assert.deepEqual(DEFAULT_CONFIG.premium, { fitted: true, loot: true, gallery: true, auras: false, platforms: false })
  assert.deepEqual(normalizePremium({ fitted: false, auras: 'yes', other: 1 }), { ...DEFAULT_PREMIUM, fitted: false })
  for (const bad of [null, 7, 'x', []]) assert.deepEqual(normalizePremium(bad), DEFAULT_PREMIUM)
  const was = process.env.NEXT_PUBLIC_PREMIUM
  try { process.env.NEXT_PUBLIC_PREMIUM = 'off'; assert.ok(Object.values(premiumFlags({ premium: { ...DEFAULT_PREMIUM, auras: true } })).every(v => v === false)); assert.ok(paintedArt('race-robot-boy') ?? true) }
  finally { if (was === undefined) delete process.env.NEXT_PUBLIC_PREMIUM; else process.env.NEXT_PUBLIC_PREMIUM = was }
  assert.equal(effectOf({ crawlerAura: 'ember-glow' }, 'aura', false).key, 'none'); assert.equal(effectOf({ crawlerAura: 'ember-glow' }, 'aura', true).key, 'ember-glow'); assert.equal(effectOf({ crawlerAura: '__proto__' }, 'aura', true).key, 'none')
})

test('auras and platforms need the switch and the level, and touch nothing else', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    await db.query('update students set level = 20 where user_id = $1', [s.user_id])
    await assert.rejects(db.tx(q => chooseLook(q, s.user_id, 'aura', 'data-stream')), GameError)
    await setConfig(db, { premium: { auras: true } })
    await db.tx(q => chooseLook(q, s.user_id, 'aura', 'data-stream'))
    await assert.rejects(db.tx(q => chooseLook(q, s.user_id, 'platform', 'server-dais')), /not opened/)
    await db.query('update students set level = 1 where user_id = $1', [s.user_id])
    await assert.rejects(db.tx(q => chooseLook(q, s.user_id, 'aura', 'legendary-radiance')), /unlocks at level 16/)
    const [r] = await db.query<{ prefs: Record<string, unknown>; n: number }>('select prefs, (select count(*)::int from inventory where student_id = user_id) as n from students where user_id = $1', [s.user_id])
    assert.equal(r.prefs.crawlerAura, 'data-stream'); assert.equal(r.n, 0)
  } finally { await db.close() }
  for (const k of ['aura', 'platform'] as const) assert.ok(!ITEMS.some(i => LOOKS[k].some(l => i.id.endsWith(l.key))), 'never a catalog item')
})

test('the catalog is untouched: same ids, and the eight core collections cover each one exactly once', () => {
  const all = CORE_SETS.flatMap(s => s.ids)
  assert.equal(new Set(all).size, all.length); assert.deepEqual([...all].sort(), ITEMS.map(i => i.id).sort())
  assert.ok(!ITEMS.some(i => 'collection' in i.data), 'no live item belongs to an expansion')
  const mapping = readFileSync('docs/premium-collections/CATALOG.md', 'utf8')
  for (const i of ITEMS) assert.ok(mapping.includes(`\`${i.id}\``), i.id)
})

test('expansions start hidden, open only on their day, and damaged settings keep them closed', () => {
  assert.equal(EXPANSIONS.length, 5); assert.deepEqual(releasedCollections(DEFAULT_CONFIG), [])
  const cfg = (s: object) => normalizeConfig({ collections: { 'frozen-firewall': s } }), at = (d: string) => new Date(d)
  assert.equal(effectiveStatus(cfg({ status: 'released', releaseOn: '2027-03-01' }), 'frozen-firewall', at('2027-03-01T04:30:00Z')), 'preview', 'still February in Indiana')
  assert.equal(effectiveStatus(cfg({ status: 'released', releaseOn: '2027-03-01' }), 'frozen-firewall', at('2027-03-01T13:00:00Z')), 'released')
  for (const bad of [{ status: 'released', releaseOn: 'soon' }, { status: 'released', releaseOn: 5 }, { status: 'open' }, 7, null]) assert.equal(cfg(bad as object).collections['frozen-firewall'].status, 'hidden')
  assert.ok(!('made-up' in normalizeCollections({ 'made-up': { status: 'released' } })))
  assert.equal(isAvailable({ data: { collection: 'made-up' } }, DEFAULT_CONFIG), false); assert.equal(isAvailable({ data: { collection: 5 } }, DEFAULT_CONFIG), false)
  assert.equal(isAvailable({ data: {} }, DEFAULT_CONFIG), true); assert.equal(isAvailable({ data: null }, DEFAULT_CONFIG), true)
})

test('an unreleased item cannot be looted, crafted or rewarded; releasing opens it; closing keeps what was earned', async () => {
  const db = await freshDb()
  try {
    // A pool of exactly two items, one of them unreleased, so a leak would show at once.
    await db.query(`update content set status = 'retired' where kind in ('item','companion','title','frame','background')`)
    await db.query(`insert into content(id, kind, name, rarity, slot, description, data, status, origin) values
      ('item-test-future','item','Future Thing','common','tool','x','{"collection":"neon-awakening","lootable":true}','published','library'),
      ('item-test-now','item','Present Thing','common','tool','x','{"lootable":true}','published','library'),
      ('ach-test-future','achievement','Test','common',null,'x','{"reward":"item-test-future","trigger":{"type":"teacher"}}','published','library')`)
    const s = await newStudent(db)
    await db.query('update students set salvage = 9999 where user_id = $1', [s.user_id])
    const loot = async (n: number, tag: string) => { const got = new Set<string>(); for (let i = 0; i < n; i++) { const box = await db.tx(q => grantBox(q, s.user_id, 'box-standard', 'test', `${tag}-${i}`)); got.add(String((await db.tx(q => openBox(q, s.user_id, box!))).item!.id)) } return got }
    for (const state of [undefined, { status: 'preview', releaseOn: null }, { status: 'released', releaseOn: '2099-01-01' }]) {
      if (state) await setConfig(db, { collections: { 'neon-awakening': state } })
      assert.deepEqual([...await loot(12, uuid())], ['item-test-now'])
      await assert.rejects(db.tx(q => craft(q, s.user_id, 'item-test-future')), /not open yet/)
      assert.equal(await db.tx(q => grantContent(q, s.user_id, 'item-test-future', 'event:x')), null)
    }
    await db.tx(q => awardAchievement(q, s.user_id, 'ach-test-future', null))
    const owns = async () => (await db.query('select 1 from inventory where student_id = $1 and content_id = $2', [s.user_id, 'item-test-future'])).length === 1
    assert.equal(await owns(), false, 'an achievement reward does not leak it either')
    await setConfig(db, { collections: { 'neon-awakening': { status: 'released', releaseOn: null } } })
    await db.tx(q => craft(q, s.user_id, 'item-test-future')); assert.equal(await owns(), true)
    const done = async () => (await db.query<{ prefs: Record<string, Record<string, string>> }>('select prefs from students where user_id = $1', [s.user_id]))[0].prefs
    assert.ok((await done())[COMPLETED_PREF]['neon-awakening'], 'all one of one collected')
    await setConfig(db, { collections: { 'neon-awakening': { status: 'hidden', releaseOn: null } } })
    assert.equal(await owns(), true); await db.tx(q => equip(q, s.user_id, 'tool', 'item-test-future'))
    // A later addition to the same collection does not take the completion away.
    await db.query(`insert into content(id, kind, name, rarity, slot, description, data, status, origin) values ('item-test-later','item','Later','common','tool','x','{"collection":"neon-awakening"}','published','library')`)
    const p = progressOf({ key: 'neon-awakening', name: '', tagline: '', ids: ['item-test-future', 'item-test-later'] }, new Set(['item-test-future']), new Set(['item-test-future', 'item-test-later']), await done())
    assert.deepEqual([p.owned, p.total, p.complete], [1, 2, true])
  } finally { await db.close() }
})

test('completing a core collection is recorded once, gives nothing, and only owned items can be worn', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db), frames = CORE_SETS.find(c => c.key === 'frames')!.ids.filter(id => !DEFAULT_OWNED.includes(id))
    const row = async () => (await db.query<{ prefs: Record<string, Record<string, string>>; xp: number; salvage: number; boxes: number }>('select prefs, xp, salvage, (select count(*)::int from loot_boxes where student_id = user_id) as boxes from students where user_id = $1', [s.user_id]))[0]
    await assert.rejects(db.tx(q => equip(q, s.user_id, 'frame', frames[0])), /do not own/)
    await db.query(`update students set prefs = prefs || '{"keepMe":1}'::jsonb where user_id = $1`, [s.user_id])
    for (const id of frames.slice(0, -1)) await db.tx(q => grantContent(q, s.user_id, id, 'test'))
    assert.equal((await row()).prefs[COMPLETED_PREF], undefined)
    await db.tx(q => grantContent(q, s.user_id, frames.at(-1)!, 'test'))
    const first = await row(), on = first.prefs[COMPLETED_PREF].frames
    assert.ok(Date.parse(on)); assert.equal(first.prefs.keepMe as unknown, 1); assert.deepEqual([first.xp, first.salvage, first.boxes], [0, 0, 0])
    await db.tx(q => grantContent(q, s.user_id, frames[0], 'test'))
    assert.equal((await row()).prefs[COMPLETED_PREF].frames, on, 'the first date stays')
    await db.tx(q => equip(q, s.user_id, 'frame', frames[0]))
    assert.equal((await db.query<{ equipped: Record<string, string> }>('select equipped from students where user_id = $1', [s.user_id]))[0].equipped.frame, frames[0], 'saved on the server, so every device shows it')
    assert.ok((await getConfig(db)).premium.fitted)
  } finally { await db.close() }
})

test('every list and grant that offers collectibles applies the release rule', () => {
  const read = (f: string) => readFileSync(f, 'utf8')
  for (const f of ['src/app/crawler/codex/page.tsx', 'src/app/crawler/collection/page.tsx', 'src/lib/crawler-data.ts', 'src/app/teacher/events/page.tsx', 'src/app/teacher/student/[id]/page.tsx', 'src/app/teacher/studio/new/page.tsx', 'src/app/teacher/studio/[id]/page.tsx']) assert.match(read(f), /availableSql\(/, f)
  assert.equal(read('src/app/actions/teacher.ts').match(/!isAvailable\(/g)?.length, 2, 'teacher grant and event reward')
  assert.match(read('src/app/actions/studio.ts'), /c\.data\.collection = was\.collection/)
  assert.doesNotMatch(read('src/lib/seed.ts') + read('src/lib/content/items.ts'), /collection:\s*'/)
})

test('small swatches and companions never download the large painting', () => {
  for (const id of ['world-boot-sector', 'world-code-caverns']) assert.equal(sized(`/art/crawl/${id}.webp`, 120), `/art/crawl/t/${id}.webp`)
  for (const r of ITEMS.filter(r => r.kind === 'companion')) { const p = paintedArt(r.id); if (p) assert.ok(sized(p, 72).includes("/t/") || statSync("public" + p).size < 30_000, `${r.id} is small in a grid`) }
  assert.match(readFileSync('src/app/crawler/inventory/looks.tsx', 'utf8'), /url\(\$\{sized\(image, 120\)\}\)/)
})
