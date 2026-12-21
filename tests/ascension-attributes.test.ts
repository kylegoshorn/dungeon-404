import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allocateAttributes, emptyAllocation, reconcileAttributeLevel, unspentPoints } from '../src/lib/ascension/attributes.ts'

test('existing levels and multiple-level gains produce three points per level after one', () => {
  const start = { highestLevel: 1, allocated: emptyAllocation() }
  const lvl10 = reconcileAttributeLevel(start, 10)
  assert.equal(unspentPoints(lvl10), 27)
  assert.equal(unspentPoints(reconcileAttributeLevel(lvl10, 15)), 42)
})

test('XP corrections retain earned points and regain cannot award them twice', () => {
  const earned = reconcileAttributeLevel({ highestLevel: 1, allocated: emptyAllocation() }, 5)
  const spent = allocateAttributes(earned, { ...emptyAllocation(), str: 4, wis: 2 })
  const corrected = reconcileAttributeLevel(spent, 3)
  assert.equal(unspentPoints(corrected), 6)
  assert.deepEqual(reconcileAttributeLevel(corrected, 5), corrected)
  assert.equal(unspentPoints(reconcileAttributeLevel(corrected, 6)), 9)
})

test('allocation rejects overspending, negatives, fractional values, unknown keys and no-op', () => {
  const state = reconcileAttributeLevel({ highestLevel: 1, allocated: emptyAllocation() }, 2)
  assert.throws(() => allocateAttributes(state, { ...emptyAllocation(), str: 4 }))
  assert.throws(() => allocateAttributes(state, { ...emptyAllocation(), str: -1 }))
  assert.throws(() => allocateAttributes(state, { ...emptyAllocation(), str: 0.5 }))
  assert.throws(() => allocateAttributes(state, { ...emptyAllocation(), extra: 1 } as never))
  assert.throws(() => allocateAttributes(state, emptyAllocation()))
  assert.equal(unspentPoints(allocateAttributes(state, { ...emptyAllocation(), cha: 3 })), 0)
})
