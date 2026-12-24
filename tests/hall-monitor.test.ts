import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSegment, enqueue, greeting, orientation, speechify, sentenceCase, sentences, nameFrom, keyFor, HYPE_OPENERS, ORIENTATION, QUEUE_LIMIT, mustHear, type Segment } from '../src/lib/hall/script.ts'
import { LINES, fill } from '../src/lib/content/announcer.ts'
import * as script from '../src/lib/hall/script.ts'

const item = (id: string, kind: string, headline: string, body = 'Body text.', payload: Record<string, unknown> = {}) => ({ id, kind, headline, body, expression: 'smug', payload })

test('achievements get a dramatic reveal: drumroll, hidden name, then the name', () => {
  const s = buildSegment(item('11', 'achievement', 'NEW ACHIEVEMENT: CODE WHISPERER', 'You fixed three bugs.', { achievementId: 'code-whisperer', celebrate: true }))
  assert.equal(s.tier, 'spotlight'); assert.equal(s.suspense, true); assert.equal(s.sfx, 'drumroll')
  assert.equal(s.revealName, 'Code Whisperer')
  const r = s.lines.findIndex(l => l.reveal)
  assert.ok(r >= 2, 'the name is revealed after the build-up')
  assert.ok(s.lines.slice(0, r).every(l => !l.text.includes('Code Whisperer')), 'no spoilers before the reveal')
  assert.ok(s.lines.some(l => l.text === 'You fixed three bugs.'), 'the full announcement body is spoken')
})

test('legendary and mythic loot get a special reaction; ordinary loot stays a small toast', () => {
  const leg = buildSegment(item('12', 'loot', 'LEGENDARY ITEM: SCARF OF INFINITE LENGTH', 'Nobody has found the end.', { rarity: 'legendary' }))
  const myth = buildSegment(item('13', 'loot', 'YOU RECEIVED: THE GOLDEN LANYARD', 'Opens every door.', { rarity: 'mythic' }))
  const com = buildSegment(item('14', 'loot', 'YOU RECEIVED: SPORK', 'A spork.', { rarity: 'common' }))
  assert.equal(leg.kind, 'loot-legendary'); assert.equal(leg.tier, 'spotlight'); assert.equal(leg.sfx, 'legendary')
  assert.match(leg.lines[0].text, /legendary/i); assert.match(myth.lines[0].text, /mythic/i)
  assert.equal(com.tier, 'toast'); assert.ok(com.priority < leg.priority)
})

test('race and class choices get a stage introduction with the name', () => {
  for (const kind of ['race-chosen', 'class-chosen']) {
    const s = buildSegment(item('2' + kind, kind, 'YOU ARE NOW: PIXEL GOBLIN', 'Small, fast, and very shiny.', { raceId: 'pixel-goblin', celebrate: true }))
    assert.equal(s.tier, 'spotlight'); assert.equal(s.sfx, 'fanfare')
    assert.ok(s.lines.some(l => l.reveal && l.text === 'Pixel Goblin!'))
  }
})

test('level-ups are celebrated with an opener, the headline, the body and a quip', () => {
  const s = buildSegment(item('15', 'level', 'LEVEL UP: LEVEL 7', 'You reached level 7.', { level: 7, celebrate: true }))
  assert.equal(s.sfx, 'level'); assert.equal(s.celebrate, true)
  assert.ok(HYPE_OPENERS.includes(s.lines[0].text))
  assert.equal(s.lines[1].text, 'Level up: Level 7!')
  assert.ok(s.lines.length >= 4)
})

test('commentary is deterministic per announcement (replays say the same thing) and varies across announcements', () => {
  const a = buildSegment(item('100', 'level', 'LEVEL UP: LEVEL 3'))
  assert.deepEqual(buildSegment(item('100', 'level', 'LEVEL UP: LEVEL 3')).lines, a.lines)
  const openers = new Set(Array.from({ length: 40 }, (_, i) => buildSegment(item(String(i), 'level', 'LEVEL UP')).lines[0].text))
  assert.ok(openers.size >= 4, `expected variety, got ${openers.size}`)
})

test('every stored announcement type becomes a spoken segment', () => {
  for (const [kind, lib] of Object.entries(LINES)) {
    const vars = { xp: 25, level: 4, name: 'Sample Name', rarity: 'Rare', reason: 'bell work', floor: 2, detail: 'Detail.', blurb: 'Blurb.', intro: 'Intro.', defeat: 'Defeated.' }
    const s = buildSegment(item('9' + kind, kind, fill(lib.headline[0], vars).toUpperCase(), fill(lib.body[0], vars)))
    assert.ok(s.lines.length >= 2, kind)
    for (const l of s.lines) { assert.ok(l.say.length > 0 && l.say.length <= 260, `${kind}: ${l.say}`) }
  }
})

test('speech text is made friendly for browser voices', () => {
  assert.equal(speechify('+25 XP from H.A.L.L. & friends ★'), 'plus 25 X P from Hall and friends star')
  assert.equal(speechify('Welcome to Dungeon 404'), 'Welcome to Dungeon four oh four')
  assert.equal(sentenceCase('LEVEL UP: LEVEL 5'), 'Level up: Level 5')
  assert.equal(sentenceCase('+25 XP RECEIVED'), '+25 XP received')
  assert.equal(nameFrom('ACHIEVEMENT UNLOCKED: THE BUG-FREE WEEK'), 'The Bug-Free Week')
  assert.deepEqual(sentences('One. Two! A much longer third sentence that goes on for quite a while to exceed the merge size limit, really.'), ['One. Two!', 'A much longer third sentence that goes on for quite a while to exceed the merge size limit, really.'])
})

test('queue: priority order, no repeats, XP deposits merge, and the queue is capped', () => {
  const seg = (id: string, kind: string, headline = kind.toUpperCase(), payload = {}) => buildSegment(item(id, kind, headline, 'Body.', payload))
  let q: Segment[] = []
  q = enqueue(q, [seg('1', 'xp', '+5 XP RECEIVED'), seg('2', 'equip'), seg('3', 'level', 'LEVEL UP: LEVEL 2', { level: 2 }), seg('4', 'xp', '+10 XP RECEIVED')], new Set())
  assert.deepEqual(q.map(s => s.kind), ['level', 'xp', 'equip'])
  const xp = q.find(s => s.kind === 'xp')!
  assert.equal(xp.headline, '+15 XP RECEIVED')
  assert.match(xp.lines[0].say, /plus 15 X P/i)
  assert.equal(enqueue([], [buildSegment(item('7', 'xp', 'EXPERIENCE DEPOSITED', 'B.', { delta: 30 })), buildSegment(item('8', 'xp', 'XP TRANSFER COMPLETE', 'B.', { delta: 12 }))], new Set())[0].headline, '+42 XP RECEIVED')
  // the same level arriving again by another route (different row id) is dropped
  q = enqueue(q, [seg('99', 'level', 'LEVEL 2 ACHIEVED', { level: 2 })], new Set())
  assert.equal(q.filter(s => s.kind === 'level').length, 1)
  // already played moments never repeat
  assert.equal(enqueue([], [seg('3', 'level', 'L', { level: 2 })], new Set(['level:2'])).length, 0)
  assert.equal(keyFor(item('5', 'loot', 'X')), 'id:5')
  // cap drops the lowest priority first
  const many = Array.from({ length: 10 }, (_, i) => seg(`e${i}`, 'event'))
  q = enqueue([], [...many, seg('a', 'achievement', 'NEW ACHIEVEMENT: A', { achievementId: 'a' })], new Set())
  assert.equal(q.length, QUEUE_LIMIT); assert.equal(q[0].kind, 'achievement')
})

test('repeated cosmetic changes leave one announcement; Bell Work receipts survive everything', () => {
  const seg = (id: string, kind: string, payload = {}) => buildSegment(item(id, kind, `${kind} ${id}`, 'Body.', payload))
  let q: Segment[] = []
  for (let i = 0; i < 12; i++) q = enqueue(q, [seg(`e${i}`, 'equip'), seg(`c${i}`, 'companion'), seg(`l${i}`, 'loot')], new Set())
  assert.deepEqual(q.map(s => s.id), ['l11', 'c11', 'e11'], 'the newest of each kind')
  q = enqueue(q, [seg('b', 'bell-on-time'), seg('x', 'loot-legendary', { rarity: 'legendary' })], new Set())
  assert.deepEqual(q.map(s => s.id), ['b', 'x', 'l11', 'c11', 'e11'])
  assert.deepEqual(q.filter(mustHear).map(s => s.id), ['b'], 'Skip all keeps the Bell Work receipt'); assert.ok(mustHear(orientation('A')))
})

test('daily greetings vary by day and time, and include the crawler name; orientation covers the basics', () => {
  const days = Array.from({ length: 7 }, (_, i) => greeting('ShadowGizmo78', new Date(2026, 11, 7 + i, 9)))
  assert.ok(days.every(g => g.lines[0].text.includes('ShadowGizmo78')))
  assert.equal(new Set(days.map(g => g.lines.map(l => l.text).join('|'))).size, 7)
  assert.notEqual(greeting('A', new Date(2026, 11, 7, 8)).lines[0].text.split(',')[0], greeting('A', new Date(2026, 11, 7, 19)).lines[0].text.split(',')[0])
  assert.notEqual(greeting('A', new Date(2026, 11, 7, 8)).key, greeting('B', new Date(2026, 11, 7, 8)).key)
  const o = orientation('ShadowGizmo78')
  assert.equal(o.priority, 100); assert.equal(o.lines.length, ORIENTATION.length)
  assert.match(o.body, /gradebook/); assert.match(o.lines[0].say, /four oh four/)
})

test('dialogue stays school-appropriate and never targets students', () => {
  const banned = /\b(stupid|dumb|idiot|loser|ugly|fat|hate|shut up|kill|lazy|worst|failure|pathetic)\b/i
  const all: string[] = [...HYPE_OPENERS, ...ORIENTATION]
  for (const v of Object.values(script)) if (Array.isArray(v)) all.push(...v.filter((x): x is string => typeof x === 'string'))
  for (let i = 0; i < 60; i++) for (const kind of ['level', 'achievement', 'loot', 'race-chosen', 'xp', 'boss', 'keycard', 'objective', 'floor']) {
    all.push(...buildSegment(item(`s${i}`, kind, 'X: Y', '', { rarity: i % 2 ? 'legendary' : 'epic' })).lines.map(l => l.text))
    all.push(...greeting('Crawler', new Date(2026, 0, 1 + i, i % 24)).lines.map(l => l.text))
  }
  for (const t of all) assert.doesNotMatch(t, banned, t)
})
