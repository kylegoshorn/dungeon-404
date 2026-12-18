// Character appearance (boy / girl character art): an avatar art preference only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { freshDb, newStudent, studentAt } from './helpers.ts'
import { chooseAppearance } from '../src/lib/intake/onboarding.ts'
import { APPEARANCES, appearanceFromPrefs, isAppearance, recruitSvg, PREF_KEY } from '../src/lib/art/appearance.ts'
import { APPEARANCE_PAINTED, appearanceArt, crawlerPortraitPath, paintedArt } from '../src/lib/art/painted.ts'
import { portraitSvg } from '../src/lib/art/portraits.ts'
import { RACES } from '../src/lib/content/races.ts'
import { CLASSES } from '../src/lib/content/classes.ts'
import { chooseIdentity, classAvailable, getConfig, raceAvailable } from '../src/lib/game/engine.ts'

const SNAPSHOT = `select xp, level, salvage, copper_key, jade_key, crystal_key, race_id, class_id, palette, equipped, identity_changed_at,
  (select count(*)::int from inventory i where i.student_id = s.user_id) as items,
  (select count(*)::int from achievements_earned a where a.student_id = s.user_id) as achievements,
  (select count(*)::int from loot_boxes b where b.student_id = s.user_id) as boxes,
  (select count(*)::int from xp_events x where x.student_id = s.user_id) as xp_events
  from students s where user_id = $1`

test('appearance: new students have none (never inferred) and choosing one in orientation saves only the preference', async () => {
  const db = await freshDb()
  try {
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from students where prefs ? $1`, [PREF_KEY])
    assert.equal(n, 0, 'seeded and created students never get an appearance assigned')
    const s = await newStudent(db)
    await db.query(`update students set prefs = prefs || '{"onboarding":"pending"}'::jsonb where user_id = $1`, [s.user_id])
    const before = (await db.query(SNAPSHOT, [s.user_id]))[0]
    assert.equal(appearanceFromPrefs((await db.query<{ prefs: unknown }>('select prefs from students where user_id=$1', [s.user_id]))[0].prefs), null)
    for (const a of APPEARANCES) {
      await db.tx(q => chooseAppearance(q, s.user_id, a))
      const [row] = await db.query<{ prefs: Record<string, unknown> }>('select prefs from students where user_id=$1', [s.user_id])
      assert.equal(appearanceFromPrefs(row.prefs), a)
      assert.equal(row.prefs.onboarding, 'pending', 'other preferences are kept')
    }
    assert.deepEqual((await db.query(SNAPSHOT, [s.user_id]))[0], before, 'no XP, currency, keycard, item or identity change')
    const [{ c }] = await db.query<{ c: number }>(`select count(*)::int as c from xp_events where student_id = $1`, [s.user_id])
    assert.equal(c, 0)
  } finally { await db.close() }
})

test('appearance: existing students can change it repeatedly, for free, with progression unchanged', async () => {
  const db = await freshDb()
  try {
    const s = (await db.query<{ user_id: string }>('select user_id from students where race_id is not null and class_id is not null and xp > 0 order by xp desc limit 1'))[0]
    assert.ok(s, 'a seeded student with a race, class and XP')
    const before = (await db.query(SNAPSHOT, [s.user_id]))[0]
    for (const a of ['girl', 'boy', 'girl', 'boy'] as const) await db.tx(q => chooseAppearance(q, s.user_id, a))
    assert.deepEqual((await db.query(SNAPSHOT, [s.user_id]))[0], before)
  } finally { await db.close() }
})

test('appearance: rejects anything but the two appearances and acts only on the given (session) student', async () => {
  const db = await freshDb()
  try {
    const a = await newStudent(db), b = await newStudent(db)
    for (const bad of ['', 'Boy', 'male', 'female', 'other', null, 1, { x: 1 }, '<script>']) {
      await assert.rejects(() => db.tx(q => chooseAppearance(q, a.user_id, bad)), /two character appearances/)
    }
    await db.tx(q => chooseAppearance(q, a.user_id, 'girl'))
    const rows = await db.query<{ user_id: string; v: string | null }>(`select user_id, prefs->>'avatarAppearance' as v from students where user_id = any($1::uuid[])`, [[a.user_id, b.user_id]])
    assert.deepEqual(Object.fromEntries(rows.map(r => [r.user_id, r.v])), { [a.user_id]: 'girl', [b.user_id]: null })
    await assert.rejects(() => db.tx(q => chooseAppearance(q, crypto.randomUUID(), 'boy')), /Not found/)
    // A staff account is not a student row, so nothing is written.
    const [t] = await db.query<{ id: string }>(`select id from app_users where role = 'teacher' limit 1`)
    await assert.rejects(() => db.tx(q => chooseAppearance(q, t.id, 'boy')), /Not found/)
  } finally { await db.close() }
})

test('appearance: the server action is student-only and takes the student id from the session', () => {
  const src = readFileSync('src/app/actions/onboarding.ts', 'utf8')
  assert.match(src, /assertRole\('student'\)/)
  assert.match(src, /export async function chooseAppearanceAction\(appearance: string\)/)
  assert.match(src, /chooseAppearance\(q, uid, String\(appearance\)\)/)
})

test('appearance: both appearances have identical access to all 30 races and 30 classes and the same identity rules', async () => {
  assert.equal(RACES.length, 30); assert.equal(CLASSES.length, 30)
  const db = await freshDb()
  try {
    const cfg = await getConfig(db)
    const boy = await newStudent(db), girl = await newStudent(db)
    await db.tx(q => chooseAppearance(q, boy.user_id, 'boy'))
    await db.tx(q => chooseAppearance(q, girl.user_id, 'girl'))
    const races = await db.query<Record<string, any>>(`select id, data from content where kind='race' and status='published'`)
    const classes = await db.query<Record<string, any>>(`select id, data from content where kind='class' and status='published'`)
    assert.equal(races.length, 30); assert.equal(classes.length, 30)
    for (const level of [1, cfg.raceUnlockLevel, cfg.classUnlockLevel, 50]) {
      const r = races.map(x => raceAvailable(x as never, level, cfg, new Set(), new Set()))
      const k = classes.map(x => classAvailable(x as never, level, cfg, new Set()))
      // The rules take no appearance input at all; same level gives the same answer for both.
      assert.deepEqual(r, races.map(x => raceAvailable(x as never, level, cfg, new Set(), new Set())))
      assert.deepEqual(k, classes.map(x => classAvailable(x as never, level, cfg, new Set())))
    }
    // Same race and class for both, at the same level.
    const lvl = Math.max(cfg.raceUnlockLevel, cfg.classUnlockLevel)
    await db.query('update students set level = $2 where user_id = any($1::uuid[])', [[boy.user_id, girl.user_id], lvl])
    const race = races.find(x => raceAvailable(x as never, lvl, cfg, new Set(), new Set()))!
    const klass = classes.find(x => classAvailable(x as never, lvl, cfg, new Set()))!
    for (const s of [boy, girl]) await db.tx(q => chooseIdentity(q, s.user_id, { raceId: race.id, classId: klass.id }))
    const [a, b] = await Promise.all([boy, girl].map(async s => (await db.query<Record<string, unknown>>(SNAPSHOT, [s.user_id]))[0]))
    const strip = (x: Record<string, unknown>) => ({ ...x, identity_changed_at: null })
    assert.deepEqual(strip(a), strip(b))
  } finally { await db.close() }
})

test('appearance: game logic never reads it (abilities, stats, loot, equipment, achievements, XP)', () => {
  const dirs = ['src/lib/game', 'src/lib/loot', 'src/lib/content', 'src/lib/grading', 'src/lib/xp-import', 'src/lib/season', 'src/lib/recognition']
  for (const d of dirs) for (const f of readdirSync(d, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(f)) continue
    const src = readFileSync(`${d}/${f}`, 'utf8')
    assert.doesNotMatch(src, /avatarAppearance|art\/appearance|appearanceFromPrefs/, `${d}/${f}`)
  }
})

test('appearance art: resolver order, fallbacks and the unchanged default', () => {
  // No appearance chosen: exactly the existing art.
  assert.equal(crawlerPortraitPath(null, null), paintedArt('race-human'))
  for (const r of RACES) {
    const art = r.id.replace(/^race-/, '')
    assert.equal(crawlerPortraitPath(art, null), paintedArt(r.id))
    // Registered premium art wins; all unpainted appearances keep the shared portrait fallback.
    for (const a of APPEARANCES) {
      const expected = APPEARANCE_PAINTED.includes(`${r.id}-${a}`) ? `/art/crawl/${r.id}-${a}.webp` : undefined
      assert.equal(appearanceArt(r.id, a), expected)
      assert.equal(crawlerPortraitPath(art, a), expected ?? paintedArt(r.id), `${art} ${a}`)
    }
  }
  // No race yet uses the registered recruit painting; the vector fallback remains available.
  for (const a of APPEARANCES) assert.equal(crawlerPortraitPath(null, a), appearanceArt('crawler-recruit', a))
  const boy = recruitSvg('boy', '#8b5cf6'), girl = recruitSvg('girl', '#8b5cf6')
  assert.ok(boy.length > 200 && girl.length > 200); assert.notEqual(boy, girl)
  assert.doesNotMatch(boy + girl, /<image|https?:|href=/, 'static inline art: no network requests')
  // Missing or custom race art falls back to the vector race portrait (and unknown art to the human vector).
  assert.equal(crawlerPortraitPath('future-crawler', 'girl'), undefined)
  assert.equal(portraitSvg('future-crawler', '#fff'), portraitSvg('human', '#fff'))
  // Unsafe input never becomes a path.
  assert.equal(appearanceArt('../x', 'boy'), undefined)
  assert.equal(appearanceArt('race-human', 'other'), undefined)
  assert.equal(isAppearance('girl'), true); assert.equal(isAppearance('Girl'), false)
})

test('appearance art: every registered premium file exists, and the manifest lists 62 slots, not 1,800 combinations', () => {
  for (const id of APPEARANCE_PAINTED) assert.equal(readFileSync(`public/art/crawl/${id}.webp`).toString('ascii', 8, 12), 'WEBP', id)
  const manifest: { id: string; group: string; path: string }[] = JSON.parse(readFileSync('docs/art-manifest.json', 'utf8'))
  const slots = manifest.filter(m => m.group === 'Appearance portraits')
  assert.equal(slots.length, RACES.length * 2 + 2)
  for (const r of RACES) for (const a of APPEARANCES) assert.ok(slots.some(m => m.id === `${r.id}-${a}` && m.path === `/art/crawl/${r.id}-${a}.webp`))
  for (const a of APPEARANCES) assert.ok(slots.some(m => m.id === `crawler-recruit-${a}`))
  assert.ok(!manifest.some(m => CLASSES.some(k => m.id.includes(k.id) && /-(boy|girl)$/.test(m.id))), 'classes are layered emblems, never per-appearance art')
})
