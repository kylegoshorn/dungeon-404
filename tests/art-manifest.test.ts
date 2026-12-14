import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { RACES } from '../src/lib/content/races.ts'
import { CLASSES } from '../src/lib/content/classes.ts'
import { ITEMS } from '../src/lib/content/items.ts'
import { ACHIEVEMENTS } from '../src/lib/content/achievements.ts'
import { COMPANIONS, BOSSES, FLOORS } from '../src/lib/content/world.ts'

type A = { id: string; path: string; status: string; prompt?: string; negative?: string }
const manifest: A[] = JSON.parse(readFileSync('docs/art-manifest.json', 'utf8'))

test('art manifest covers every content asset exactly once', () => {
  const ids = new Set(manifest.map(a => a.id))
  assert.equal(ids.size, manifest.length, 'duplicate ids')
  for (const x of [...RACES, ...CLASSES, ...ITEMS, ...ACHIEVEMENTS, ...COMPANIONS, ...BOSSES, ...FLOORS]) assert.ok(ids.has(x.id), `missing ${x.id}`)
})

test('bundled status matches the files on disk', () => {
  for (const a of manifest.filter(a => a.path.startsWith('/art/'))) assert.equal(a.status === 'bundled', existsSync('public' + a.path), a.id)
})

test('every paintable asset has an original, family-friendly prompt', () => {
  for (const a of manifest.filter(a => a.status !== 'vector-final')) {
    assert.ok(a.prompt && a.prompt.length > 80, `${a.id} prompt`)
    assert.match(a.prompt!, /family-friendly/)
    assert.match(a.negative ?? '', /copyrighted characters/)
    assert.doesNotMatch(a.prompt!, /Dungeon Crawler Carl|Carl\b|Princess Donut/i, a.id)
  }
})
