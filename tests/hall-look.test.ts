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

import { HALL_MOODS, hallMood } from '../src/lib/hall/look.ts'
test('H.A.L.L. has eight moods and each moment maps to one', () => {
  assert.deepEqual([...HALL_MOODS], ['neutral', 'amused', 'excited', 'disappointed', 'suspicious', 'shocked', 'malfunctioning', 'dramatic'])
  const s = (kind: string, expression = 'smug') => ({ kind, expression, suspense: false })
  assert.equal(hallMood(s('achievement')), 'suspicious')
  assert.equal(hallMood(s('achievement'), { revealed: true }), 'excited')
  assert.equal(hallMood(s('loot-legendary')), 'shocked')
  assert.equal(hallMood(s('boss')), 'dramatic')
  assert.equal(hallMood(s('orientation')), 'dramatic')
  assert.equal(hallMood(s('greeting')), 'amused')
  assert.equal(hallMood(s('event', 'sleepy')), 'disappointed')
  assert.equal(hallMood(s('event', 'glitch')), 'malfunctioning')
  assert.equal(hallMood(s('level'), { glitch: true }), 'malfunctioning')
  assert.equal(hallMood(s('event', 'unknown-expression')), 'neutral')
  assert.equal(hallMood(null), 'neutral')
})
