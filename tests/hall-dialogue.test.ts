import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as bank from '../src/lib/hall/lines.ts'
import { buildSegment, greeting, HYPE_OPENERS } from '../src/lib/hall/script.ts'

const flatten = (v: unknown): string[] => typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(flatten) : v && typeof v === 'object' ? Object.values(v).flatMap(flatten) : []
const all = flatten(Object.values(bank))
const banned = /\b(stupid|dumb|idiot|loser|ugly|fat|hate|shut up|kill|lazy|worst|failure|pathetic|weird|nerd|slow learner|bad at)\b/i

test('H.A.L.L. has at least 200 distinct new announcements across every required category', () => {
  assert.ok(new Set(all).size >= 200, `only ${new Set(all).size} lines`)
  for (const k of ['level', 'achievement', 'objective', 'improvement', 'loot', 'loot-rare', 'loot-epic', 'loot-legendary', 'boss', 'keycard', 'floor', 'xp'])
    assert.ok((bank.MORE_QUIPS[k] ?? []).length >= 3, k)
  assert.ok(bank.MORE_GREETING_DAY[5].length >= 5, 'Fridays')
  assert.ok(bank.RETURNING.short.length + bank.RETURNING.long.length >= 10, 'returning crawlers')
  assert.ok(bank.RARE.length >= 12, 'rare events')
})

test('every new line is school-appropriate and never aimed at a student', () => {
  for (const t of all) assert.doesNotMatch(t, banned, t)
  for (const t of all) assert.ok(t.length <= 220, `too long to caption: ${t}`)
})

test('returning crawlers get a welcome-back opening, chosen on the device', () => {
  const d = new Date(2026, 11, 11, 9)
  const plain = greeting('NovaFox12', d), back = greeting('NovaFox12', d, { daysAway: 4 }), longAway = greeting('NovaFox12', d, { daysAway: 12 })
  assert.ok(bank.RETURNING.short.map(s => s.replace('{name}', 'NovaFox12')).includes(back.lines[0].text))
  assert.ok(bank.RETURNING.long.map(s => s.replace('{name}', 'NovaFox12')).includes(longAway.lines[0].text))
  assert.ok(!bank.RETURNING.short.concat(bank.RETURNING.long).map(s => s.replace('{name}', 'NovaFox12')).includes(plain.lines[0].text))
  assert.equal(back.key, plain.key, 'still one check-in per day')
})

test('rare lines appear occasionally and replay identically; rarity picks its own commentary', () => {
  const segs = Array.from({ length: 400 }, (_, i) => buildSegment({ id: `r${i}`, kind: 'level', headline: 'LEVEL UP: LEVEL 3', body: '' }))
  const rare = segs.filter(s => s.lines.some(l => bank.RARE.includes(l.text)))
  assert.ok(rare.length > 4 && rare.length < 40, `rare count ${rare.length}`)
  const again = buildSegment({ id: rare[0].id, kind: 'level', headline: 'LEVEL UP: LEVEL 3', body: '' })
  assert.deepEqual(again.lines.map(l => l.text), rare[0].lines.map(l => l.text))
  const rareLoot = Array.from({ length: 30 }, (_, i) => buildSegment({ id: `l${i}`, kind: 'loot', headline: 'RARE ITEM: X', body: '', payload: { rarity: 'rare' } }))
  assert.ok(rareLoot.some(s => s.lines.some(l => bank.MORE_QUIPS['loot-rare'].includes(l.text))))
  assert.ok(HYPE_OPENERS.length >= 14)
})
