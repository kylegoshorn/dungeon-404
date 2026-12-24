import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { RACES } from '../src/lib/content/races.ts'
import { ATTRIBUTE_KEYS } from '../src/lib/ascension/attributes.ts'
import { RACE_ATTRIBUTES, RACE_ATTRIBUTE_TOTAL, attributeSum, raceBase, raceTraits } from '../src/lib/ascension/race-attributes.ts'

test('every race in the catalog has its own balanced distribution of exactly 30 points', () => {
  assert.deepEqual(Object.keys(RACE_ATTRIBUTES).sort(), RACES.map(r => r.id).sort(), 'the manifest and the catalog list the same races')
  const seen = new Map<string, string>()
  for (const r of RACES) {
    const v = RACE_ATTRIBUTES[r.id]
    assert.deepEqual(Object.keys(v), [...ATTRIBUTE_KEYS])
    assert.equal(attributeSum(v), RACE_ATTRIBUTE_TOTAL, r.id)
    for (const k of ATTRIBUTE_KEYS) assert.ok(Number.isInteger(v[k]) && v[k] >= 2 && v[k] <= 9, `${r.id} ${k}`)
    const key = JSON.stringify(v); assert.ok(!seen.has(key), `${r.id} repeats ${seen.get(key)}`); seen.set(key, r.id)
  }
  assert.equal(seen.size, 30)
})
test('the approved examples, strengths and fallbacks', () => {
  const row = (id: string) => ATTRIBUTE_KEYS.map(k => raceBase(id)![k]).join(' ')
  assert.equal(row('race-human'), '5 5 5 5 5 5'); assert.equal(row('race-miniature-dragon'), '8 4 7 4 3 4'); assert.equal(row('race-catfolk'), '3 9 4 4 4 6')
  assert.equal(row('race-skeleton'), '5 4 8 5 6 2'); assert.equal(row('race-goblin'), '3 8 3 8 4 4'); assert.equal(row('race-slime'), '3 4 9 4 7 3')
  assert.deepEqual(raceTraits('race-human'), { strengths: [], weaknesses: [] })
  assert.deepEqual(raceTraits('race-catfolk').strengths, ['dex', 'cha'])
  assert.equal(raceBase(null), null); assert.equal(attributeSum(raceBase('race-added-in-the-studio')!), 30); assert.equal(attributeSum(raceBase('constructor')!), 30)
  raceBase('race-human')!.str = 99; assert.equal(raceBase('race-human')!.str, 5, 'callers get a copy')
})
test('attributes are recreational: no rule for XP, Bell Work, loot, grades or permissions reads them', () => {
  const files = ['src/lib/game', 'src/lib/loot', 'src/lib/bell-work', 'src/lib/grading', 'src/lib/recognition', 'src/lib/xp-import', 'src/lib/season', 'src/lib/security'].flatMap(d => (readdirSync(d, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f)).map(f => `${d}/${f}`)).concat('src/lib/auth.ts', 'src/lib/access.ts')
  assert.ok(files.length > 30)
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /race-attributes|raceBase|RACE_ATTRIBUTES/, f)
})
