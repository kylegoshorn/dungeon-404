import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REVEAL, revealPlan, revealLine } from '../src/lib/loot/reveal.ts'

test('every rarity has a reveal plan with commentary', () => {
  for (const [r, p] of Object.entries(REVEAL)) {
    assert.ok(p.lines.length >= 3, `${r} lines`)
    for (const l of p.lines) assert.ok(!l.includes('{'), `${r} line has an unfilled template`)
  }
  assert.equal(revealPlan('nonsense'), REVEAL.common)
})

test('suspense is short and grows with rarity; legendary is clearly special', () => {
  const order = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const
  for (let i = 1; i < order.length; i++) assert.ok(REVEAL[order[i]].signalMs >= REVEAL[order[i - 1]].signalMs)
  for (const p of Object.values(REVEAL)) assert.ok(p.signalMs <= 1000, 'no long waits')
  const L = REVEAL.legendary
  assert.ok(L.fx.rays && L.fx.foil && L.confetti > REVEAL.epic.confetti && L.sfx === 'legendary')
  assert.ok(!REVEAL.common.fx.rays && !REVEAL.rare.fx.foil)
})

test('no purchase or pressure language in reveal text', () => {
  const text = Object.values(REVEAL).flatMap(p => [p.signalText, ...p.lines]).join(' ').toLowerCase()
  for (const w of ['buy', 'purchase', 'spend', 'hurry', 'limited time', 'last chance', 'almost got', 'so close', 'try again']) assert.ok(!text.includes(w), w)
})

test('caption choice is deterministic per item', () => {
  assert.equal(revealLine('epic', 'item-x'), revealLine('epic', 'item-x'))
})
