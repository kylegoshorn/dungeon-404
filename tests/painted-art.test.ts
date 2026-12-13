import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { paintedArt } from '../src/lib/art/painted.ts'
import { RACES } from '../src/lib/content/races.ts'
import { CLASSES } from '../src/lib/content/classes.ts'
import { FLOORS } from '../src/lib/content/world.ts'

test('every starter species, class and floor resolves to its own bundled WebP', () => {
  const entries = [...RACES, ...CLASSES, ...FLOORS]
  const paths = entries.map(({id}) => paintedArt(id))
  assert.equal(new Set(paths).size, 69)
  for (const path of paths) {
    assert.ok(path)
    const bytes = readFileSync(new URL('../public' + path, import.meta.url))
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  }
})
test('custom content uses the existing vector fallback', () => {
  assert.equal(paintedArt('race-future-crawler'), undefined)
  assert.equal(paintedArt('../asset'), undefined)
})
