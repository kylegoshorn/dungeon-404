import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WORLDS, BRAND, weekForFloor, worldForWeek, worldForFloor, weekInWorld, isMajorBossWeek, locationLabel, sceneForFloor } from '../src/lib/worlds.ts'
import { WORLD_GROUPS } from '../src/lib/cfu/model.ts'
import { DEFAULT_CONFIG, levelFromXp } from '../src/lib/game/config.ts'

test('nine weeks map into three worlds of three, reusing the CFU world names', () => {
  const expected = ['Boot Sector', 'Boot Sector', 'Boot Sector', 'Code Caverns', 'Code Caverns', 'Code Caverns', 'Nexus Heights', 'Nexus Heights', 'Nexus Heights']
  assert.deepEqual(Array.from({ length: 9 }, (_, i) => worldForWeek(i + 1).name), expected)
  assert.deepEqual(WORLDS.map(w => w.name), [...WORLD_GROUPS])
  assert.deepEqual(WORLDS.map(w => w.weeks), [[1, 2, 3], [4, 5, 6], [7, 8, 9]])
  assert.deepEqual(Array.from({ length: 9 }, (_, i) => weekInWorld(i + 1)), [1, 2, 3, 1, 2, 3, 1, 2, 3])
})

test('major boss encounters fall at the end of weeks 3, 6 and 9 only', () => {
  assert.deepEqual(Array.from({ length: 9 }, (_, i) => i + 1).filter(isMajorBossWeek), [3, 6, 9])
  assert.deepEqual(WORLDS.map(w => w.bossWeek), [3, 6, 9])
})

test('stored floor numbers outside 1–9 are clamped, never crash', () => {
  assert.equal(weekForFloor(0), 1); assert.equal(weekForFloor(14), 9); assert.equal(weekForFloor(Number.NaN), 1)
  assert.equal(worldForFloor(99).name, 'Nexus Heights')
  assert.equal(locationLabel(5), 'World 2 · Code Caverns · Week 5')
  assert.equal(sceneForFloor(4), '/art/crawl/floor-4.webp')
})

test('XP levels are untouched by the world presentation (20 levels, same thresholds)', () => {
  const t = DEFAULT_CONFIG.levelThresholds
  assert.deepEqual(t, [0, 45, 90, 135, 180, 225, 275, 325, 375, 425, 475, 525, 590, 655, 720, 785, 850, 930, 1010, 1090])
  assert.equal(levelFromXp(0, t), 1)
  assert.equal(levelFromXp(t[19], t), 20)
  assert.equal(levelFromXp(t[4], t), 5)
})

test('OASIS branding', () => {
  assert.equal(BRAND.presenter, 'THE OASIS PRESENTS'); assert.equal(BRAND.title, 'DUNGEON 404')
  assert.equal(BRAND.subtitle, 'THE CLASSROOM CRAWL'); assert.equal(BRAND.tagline, 'Education is mandatory. Escape not found.')
  assert.match(BRAND.premise, /Glimmerdyne/); assert.match(BRAND.premise, /H\.A\.L\.L\. Monitor/)
})
