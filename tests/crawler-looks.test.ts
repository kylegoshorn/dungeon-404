// Portrait borders and crawler backgrounds: unlocked by level, saved safely, and completely outside the loot economy.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { freshDb, newStudent, uuid } from './helpers.ts'
import { awardXp, chooseLook, equip, setPalette, GameError } from '../src/lib/game/engine.ts'
import { BORDERS, SCENES, borderOf, sceneOf, looksAfter } from '../src/lib/art/customize.ts'

const row = async (db: Awaited<ReturnType<typeof freshDb>>, id: string) => (await db.query<{ prefs: Record<string, unknown>; palette: string; equipped: Record<string, string>; xp: number; salvage: number; inv: number; boxes: number }>(
  'select prefs,palette,equipped,xp,salvage,(select count(*)::int from inventory where student_id=user_id) as inv,(select count(*)::int from loot_boxes where student_id=user_id) as boxes from students where user_id=$1', [id]))[0]

test('looks unlock by level and leave ownership, preferences, loot and XP alone', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    assert.equal(borderOf((await row(db, s.user_id)).prefs).key, 'standard'); assert.equal(sceneOf(null).key, 'world')
    await db.tx(q => chooseLook(q, s.user_id, 'border', 'standard'))
    await assert.rejects(db.tx(q => chooseLook(q, s.user_id, 'border', 'cyber-cyan')), /unlocks at level 2/)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 180, actorId: null, requestId: uuid() })) // level 5
    await db.query("update students set prefs = prefs || '{\"appearance\":\"girl\",\"keepMe\":7}'::jsonb where user_id=$1", [s.user_id])
    await db.tx(q => setPalette(q, s.user_id, 'gold')); await db.tx(q => equip(q, s.user_id, 'frame', 'frame-standard-issue'))
    const before = await row(db, s.user_id)
    await db.tx(q => chooseLook(q, s.user_id, 'border', 'toxic-emerald')); await db.tx(q => chooseLook(q, s.user_id, 'scene', 'code-caverns'))
    const after = await row(db, s.user_id)
    assert.equal(borderOf(after.prefs).name, 'Toxic Emerald'); assert.equal(sceneOf(after.prefs).name, 'Code Caverns')
    const { portraitBorder: _b, crawlerScene: _s, ...rest } = after.prefs
    assert.deepEqual({ ...after, prefs: { ...rest, portraitBorder: before.prefs.portraitBorder } }, before, 'nothing else about the student changed')
    for (const [k, v] of [['border', 'inferno'], ['scene', 'the-void'], ['border', 'nope'], ['toString', 'x'], ['border', '__proto__']]) await assert.rejects(db.tx(q => chooseLook(q, s.user_id, k as never, v)), GameError)
    // A downward XP correction never strips a look the student is wearing.
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: -170, actorId: null }))
    assert.equal(borderOf((await row(db, s.user_id)).prefs).key, 'toxic-emerald')
    await assert.rejects(db.tx(q => chooseLook(q, s.user_id, 'border', 'cyber-cyan')), /level 2/)
    // Never in the loot pool: no content row carries these names, so no drop rate, duplicate or craft cost can involve them.
    const names = [...BORDERS.slice(1), ...SCENES.slice(1)].map(l => l.name)
    const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from content where name in (select jsonb_array_elements_text($1::jsonb)) and kind in ('frame','background')", [JSON.stringify(names)])
    assert.equal(n, 0)
  } finally { await db.close() }
})

test('the six borders and five named backgrounds exist, start free, and use bundled art', () => {
  assert.deepEqual(BORDERS.map(b => b.name), ['Standard', 'Cyber Cyan', 'Toxic Emerald', 'Solar Gold', 'Void Purple', 'Inferno'])
  assert.deepEqual(SCENES.slice(1).map(b => b.name).sort(), ['Code Caverns', 'Dragon’s Vault', 'Forgotten Server Room', 'Glitch City', 'The Void'].sort())
  assert.equal(BORDERS[0].level, 1); assert.equal(SCENES[0].level, 1)
  for (const sc of SCENES) if (sc.image) assert.ok(existsSync('public' + sc.image), sc.image)
  assert.equal(looksAfter(20).length, 0); assert.ok(looksAfter(1).every(l => l.at > 1))
})
