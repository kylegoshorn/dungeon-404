import { test } from 'node:test'
import assert from 'node:assert/strict'
import { transmissionLook } from '../src/lib/hall/look.ts'

test('each major H.A.L.L. moment gets a distinct presentation', () => {
  assert.equal(transmissionLook({ kind: 'level', tier: 'spotlight' }).style, 'level')
  assert.equal(transmissionLook({ kind: 'achievement', tier: 'spotlight' }).style, 'achievement')
  assert.equal(transmissionLook({ kind: 'loot-legendary', tier: 'spotlight', rarity: 'legendary' }).style, 'legendary')
  assert.equal(transmissionLook({ kind: 'loot', tier: 'toast', rarity: 'mythic' }).style, 'legendary')
  assert.equal(transmissionLook({ kind: 'race-chosen', tier: 'spotlight' }).style, 'identity')
  assert.equal(transmissionLook({ kind: 'floor', tier: 'stage' }).style, 'world')
  assert.equal(transmissionLook({ kind: 'xp', tier: 'toast' }).style, 'standard')
  const styles = new Set(['level', 'achievement', 'loot-legendary'].map(kind => transmissionLook({ kind, tier: 'spotlight' }).label))
  assert.equal(styles.size, 3)
})
