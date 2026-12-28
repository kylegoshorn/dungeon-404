// Curriculum Pacing Calendar: the pure rules for moving lessons and for "ahead or behind". No database.
import test from 'node:test'
import assert from 'node:assert/strict'
import type { Entry } from '../src/lib/curriculum/pacing-model.ts'
import { boardOp, inDateOrder, originalOnCalendar, pace, paceText, type BoardOp } from '../src/lib/curriculum/pace-model.ts'
import { previewQuarterCalendar } from '../src/lib/curriculum/quarter-calendar-model.ts'

// Two school weeks and a half: Mon Jan 11 to Wed Jan 27, 2027.
const WEEK = ['11', '12', '13', '14', '15', '18', '19', '20', '21', '22', '25', '26', '27'].map(d => `2027-01-${d}`)
const d = (n: string | number) => `2027-01-${String(n).padStart(2, '0')}`
const entry = (id: string, date: string | null, over: Partial<Entry> = {}): Entry => ({ id, itemId: id, kind: 'lesson', origin: 'curriculum', label: id.toUpperCase(), position: 0, plannedDate: date, sameDay: false, status: 'planned', completedOn: null, publishedAt: null, ...over })
const plan = (...es: Entry[]) => es.map((e, i) => ({ ...e, position: i + 1 }))
const five = () => plan(entry('a', d(11)), entry('b', d(12)), entry('c', d(13)), entry('d', d(14)), entry('e', d(15)))
const show = (es: Entry[]) => es.filter(e => e.status !== 'skipped').map(e => `${e.label.toLowerCase()}${e.plannedDate ? Number(e.plannedDate.slice(8)) : '-'}`).join(' ')
const run = (es: Entry[], op: BoardOp, dates = WEEK, today = d(11)) => boardOp(es, dates, today, op)

test('one lesson moves to an open day; nothing else moves and its old day stays open', () => {
  const r = run(five(), { op: 'place', id: 'b', to: d(18) })
  assert.equal(show(r.entries), 'a11 c13 d14 e15 b18'); assert.equal(r.changes.length, 1)
  assert.deepEqual(r.entries.map(e => e.position), [1, 2, 3, 4, 5]); assert.deepEqual(r.entries.map(e => e.id).sort(), ['a', 'b', 'c', 'd', 'e'], 'identity is kept')
})
test('an occupied day is never replaced silently', () => assert.throws(() => run(five(), { op: 'place', id: 'b', to: d(14) }), /already has a lesson/))
test('swap: two lessons trade days, everything else stays', () => {
  const r = run(five(), { op: 'swap', id: 'b', with: 'd' }); assert.equal(show(r.entries), 'a11 d12 c13 b14 e15'); assert.equal(r.changes.length, 2)
})
test('insert later: only the lessons in between move, one place earlier', () => assert.equal(show(run(five(), { op: 'insert', id: 'b', to: d(14) }).entries), 'a11 c12 d13 b14 e15'))
test('insert earlier: the lessons in between move one school day later into the free day', () => assert.equal(show(run(five(), { op: 'insert', id: 'e', to: d(12) }).entries), 'a11 e12 b13 c14 d15'))
test('delay: the lesson and everything after it move, in order, and an open day absorbs the push', () => {
  assert.equal(show(run(five(), { op: 'delay', id: 'c', to: d(15) }).entries), 'a11 b12 c15 d18 e19')
  const gap = plan(entry('a', d(11)), entry('b', d(12)), entry('c', d(14)), entry('d', d(15)))
  assert.equal(show(run(gap, { op: 'delay', id: 'a', to: d(12) }).entries), 'a12 b13 c14 d15', 'Wednesday was open, so Thursday and Friday stay')
})
test('weekends and closed days are never used', () => {
  const closed = WEEK.filter(x => x !== d(15) && x !== d(18))
  assert.equal(show(run(five().slice(0, 4), { op: 'delay', id: 'd', to: d(19) }, closed).entries), 'a11 b12 c13 d19')
  for (const to of [d(16), d(15), '2027-03-01']) assert.throws(() => run(five().slice(0, 4), { op: 'place', id: 'b', to }, closed), /no school/)
})
test('teach again and makeup: a new day is added after the first lesson, which keeps its place', () => {
  const taught = five().map((e, i) => (i < 2 ? { ...e, status: 'completed' as const, completedOn: e.plannedDate } : e))
  const r = run(taught, { op: 'repeat', id: 'b', to: d(13), newId: 'n' }, WEEK, d(13)), copy = r.entries.find(e => e.id === 'n')!
  assert.equal(show(r.entries), 'a11 b12 repeat: b13 c14 d15 e18'); assert.equal(copy.itemId, 'b', 'the same curriculum lesson'); assert.equal(copy.origin, 'repeat'); assert.equal(copy.status, 'planned')
  assert.equal(r.entries.find(e => e.id === 'b')!.status, 'completed')
  assert.equal(show(run(five(), { op: 'add', kind: 'makeup', label: '', to: d(13), newId: 'n' }).entries), 'a11 b12 makeup day13 c14 d15 e18')
})
test('skip: keep the day open, or move the later lessons up to the next open day', () => {
  assert.equal(show(run(five(), { op: 'skip', id: 'c', close: false }).entries), 'a11 b12 d14 e15')
  assert.equal(show(run(five(), { op: 'skip', id: 'c', close: true }).entries), 'a11 b12 d13 e14')
  const r = run(five(), { op: 'skip', id: 'c', close: true }); assert.equal(r.entries.find(e => e.id === 'c')!.status, 'skipped', 'kept in the plan')
  const gap = plan(entry('a', d(11)), entry('b', d(12)), entry('c', d(14))); assert.equal(show(run(gap, { op: 'skip', id: 'a', close: true }).entries), 'b11 c14', 'a day left open on purpose stays open')
})
test('history: taught, skipped and prepared lessons never move and their day is never taken', () => {
  const es = plan(entry('a', d(11), { status: 'completed', completedOn: d(11) }), entry('b', d(12), { publishedAt: '2027-01-12T12:00:00Z' }), entry('c', d(13)), entry('d', d(14)))
  for (const op of [{ op: 'place', id: 'a', to: d(18) }, { op: 'delay', id: 'b', to: d(13) }, { op: 'swap', id: 'c', with: 'b' }, { op: 'insert', id: 'd', to: d(12) }, { op: 'skip', id: 'b', close: true }] as BoardOp[])
    assert.throws(() => run(es, op), /cannot be/, op.op)
  assert.throws(() => run(es, { op: 'place', id: 'c', to: d(11) }, WEEK, d(12)), /Past days/)
  const held = plan(entry('a', d(11)), entry('b', d(12), { publishedAt: 'x' }), entry('c', d(13)))
  assert.equal(show(run(held, { op: 'delay', id: 'a', to: d(13) }).entries), 'b12 a13 c14'); assert.equal(show(run(held, { op: 'insert', id: 'c', to: d(11) }).entries), 'c11 b12 a13', 'the push jumps over a prepared day')
})
test('two lessons on one day move together', () => {
  const es = plan(entry('a', d(11)), entry('b', d(12)), entry('b2', d(12), { sameDay: true }), entry('c', d(13)))
  assert.equal(show(run(es, { op: 'swap', id: 'b', with: 'c' }).entries), 'a11 c12 b13 b213'); assert.equal(show(run(es, { op: 'place', id: 'b2', to: d(18) }).entries), 'a11 c13 b18 b218')
})
test('a full quarter: the last lesson loses its date and is reported, never dropped', () => {
  const dates = WEEK.slice(0, 5), r = run(five(), { op: 'delay', id: 'a', to: d(12) }, dates)
  assert.equal(show(r.entries), 'a12 b13 c14 d15 e-'); assert.deepEqual(r.overflow.map(e => e.id), ['e']); assert.equal(r.entries.length, 5)
  assert.equal(show(boardOp(r.entries, dates, d(11), { op: 'place', id: 'e', to: d(11) }).entries), 'e11 a12 b13 c14 d15', 'and can be given a day later')
})
test('any sequence of changes keeps every lesson once, one block per day, history fixed and positions 1..n', () => {
  let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
  let es = plan(entry('h', d(11), { status: 'completed', completedOn: d(11) }), ...['a', 'b', 'c', 'd', 'e', 'f'].map((x, i) => entry(x, WEEK[i + 1])))
  let done = 0
  for (let n = 0; n < 3000; n++) {
    const pick = () => es[rnd(es.length)].id, to = WEEK[rnd(WEEK.length)], op = ([{ op: 'place', id: pick(), to }, { op: 'swap', id: pick(), with: pick() }, { op: 'insert', id: pick(), to }, { op: 'delay', id: pick(), to }] as BoardOp[])[rnd(4)]
    try { es = boardOp(es, WEEK, d(12), op).entries; done++ } catch { continue }
    assert.deepEqual(es.map(e => e.position), es.map((_, i) => i + 1)); assert.equal(new Set(es.map(e => e.id)).size, 7); assert.equal(es.find(e => e.id === 'h')!.plannedDate, d(11))
    const ds = es.map(e => e.plannedDate).filter(Boolean); assert.equal(new Set(ds).size, ds.length, JSON.stringify(op)); assert.deepEqual(ds, [...ds].sort()); assert.ok(ds.every(x => WEEK.includes(x!)))
  }
  assert.ok(done > 800, `only ${done} changes were possible`)
})

const guide = (es: Entry[]) => new Map(es.map(e => [e.id, e.plannedDate]))
test('pace: marked lessons count, the date alone does not; today is never late', () => {
  const es = five(), g = guide(es), taught = (n: number) => es.map((e, i) => (i < n ? { ...e, status: 'completed' as const, completedOn: e.plannedDate } : e))
  assert.equal(pace(taught(2), g, WEEK, d(13)).difference, 0, 'Wednesday morning, two taught'); assert.equal(pace(taught(3), g, WEEK, d(13)).difference, 0, 'Wednesday evening')
  assert.equal(paceText(pace(taught(0), g, WEEK, d(13))), '2 lessons behind'); assert.equal(paceText(pace(taught(4), g, WEEK, d(13))), '1 lesson ahead')
  const p = pace(taught(2), g, WEEK, d(13)); assert.deepEqual([p.total, p.completed, p.remaining, p.expectedBefore, p.expected], [5, 2, 3, 2, 3])
})
test('pace: a closure moves the original plan with it and is reported separately', () => {
  const es = five(), g = guide(es), dates = WEEK.filter(x => x !== d(12) && x !== d(13))
  const now = plan(entry('a', d(11), { status: 'completed', completedOn: d(11) }), entry('b', d(14)), entry('c', d(15)), entry('d', d(18)), entry('e', d(19)))
  const p = pace(now, g, dates, d(14)); assert.equal(p.difference, 0); assert.equal(p.closedSoFar, 2); assert.equal(p.originalFinish, d(15)); assert.equal(p.scheduledFinish, d(19)); assert.equal(p.projectedFinish, d(19))
  assert.equal(pace(now, g, dates, d(18)).difference, -2, 'after the closure, untaught lessons are a real difference')
  assert.deepEqual([...originalOnCalendar([{ id: 'x', date: d(11) }, { id: 'y', date: d(12) }, { id: 'z', date: d(12) }, { id: 'w', date: null }], dates)], [['x', d(11)], ['y', d(14)], ['z', d(14)], ['w', null]])
})
test('pace: moving a lesson later does not hide that the class is behind', () => {
  const es = five(), g = guide(es), late = run(es, { op: 'delay', id: 'a', to: d(14) }).entries
  assert.equal(pace(late, g, WEEK, d(14)).difference, -3); assert.equal(pace(late, g, WEEK, d(14)).scheduledFinish, d(20))
})
test('pace: makeup and flex days are room, repeats cost a day, skipped lessons leave the count', () => {
  const es = plan(entry('a', d(11), { status: 'completed', completedOn: d(11) }), entry('b', d(12)), entry('m', d(13), { kind: 'makeup' }), entry('c', d(14)), entry('d', d(15))), g = guide(es)
  const p = pace(es, g, WEEK, d(13)); assert.equal(p.total, 4); assert.equal(p.difference, -1); assert.equal(p.projectedFinish, d(15), 'the makeup day takes the late lesson')
  const again = run(es.map(e => (e.id === 'b' ? { ...e, status: 'completed' as const, completedOn: d(12) } : e)), { op: 'repeat', id: 'b', to: d(13), newId: 'n' }).entries
  assert.equal(pace(again, g, WEEK, d(13)).total, 4, 'a repeat is not a new lesson'); assert.equal(pace(again, g, WEEK, d(18)).difference, -2)
  const skipped = run(es, { op: 'skip', id: 'b', close: false }).entries, s = pace(skipped, g, WEEK, d(13)); assert.deepEqual([s.total, s.skipped, s.difference], [3, 1, 0])
})
test('a new day off on the calendar does not pull later lessons into days left open on purpose', () => {
  const es = plan(entry('a', d(12)), entry('b', d(13)), entry('c', d(15)), entry('e', d(19))), r = previewQuarterCalendar(es, WEEK, WEEK.filter(x => x !== d(12)), d(11))
  assert.deepEqual(r.changes.map(c => [c.id, c.after]), [['a', d(13)], ['b', d(14)]], 'Thursday was open; Friday and next Tuesday stay')
})
test('order follows the dates; a lesson without a date stays after the one before it', () => assert.equal(show(inDateOrder(plan(entry('a', d(13)), entry('u', null), entry('b', d(11)), entry('c', d(14))))), 'b11 a13 u- c14'))

test('use a flex day: the lesson takes it, the flex day leaves the plan, nothing else moves', () => {
  const es = plan(entry('a', d(11)), entry('b', d(12)), entry('f', d(14), { kind: 'flex' }), entry('c', d(15)), entry('u', null)), r = run(es, { op: 'use', id: 'u', to: d(14) })
  assert.deepEqual(r.changes.map(c => [c.id, c.after]).filter(([i]) => i === 'u'), [['u', d(14)]]); assert.equal(r.entries.find(e => e.id === 'f')!.status, 'skipped'); assert.deepEqual(['a', 'b', 'c'].map(i => r.entries.find(e => e.id === i)!.plannedDate), [d(11), d(12), d(15)])
  assert.throws(() => run(es, { op: 'use', id: 'u', to: d(15) }), /not a makeup, flex or review day/); assert.throws(() => run(es, { op: 'use', id: 'u', to: d(13) }), /not a makeup/)
})
