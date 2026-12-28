// PROGRESSION PLANNING · available XP, goals and the class battle without a database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bellWeek, bookings, progress, RULES, typingMinutes, weeklyGoal, xpFor, xpView, type Kind, type Opportunity, type Result, type Results } from './prepared/progression/available.ts'
import { battle, classStrength, PROPOSED, victoryKey, type Member } from './prepared/progression/boss.ts'

const op = (id: string, kind: Kind, week: number, max: number, more: Partial<Opportunity> = {}): Opportunity => ({ id, kind, week, max, ...more })
const got = (points: number): Result => ({ status: 'graded', points }), PENDING: Result = { status: 'pending' }, EXCUSED: Result = { status: 'excused' }
const bell = (week: number) => [1, 2, 3, 4, 5].map(d => op(`b${week}${d}`, 'bell', week, 5))

test('the confirmed XP rules', () => {
  assert.equal(xpFor(op('a', 'assignment', 1, 10), 10), 10); assert.equal(xpFor(op('a', 'assignment', 1, 10), 7), 7)
  assert.equal(xpFor(op('p', 'project', 1, 50), 43), 43); assert.equal(xpFor(op('m', 'mini-challenge', 1, 20), 20), 20)
  assert.equal(xpFor(op('a', 'assignment', 1, 10), 8.5), 9, 'half points round up'); assert.equal(xpFor(op('a', 'assignment', 1, 10), 11), 11, 'extra credit is one XP per point too')
  assert.deepEqual([10, 9.9, 0].map(x => xpFor(op('x', 'exit', 1, 10), x)), [10, 0, 0], 'exit tickets: 10 XP for 100 percent'); assert.equal(xpFor(op('x', 'exit', 1, 4), 4), 10, 'whatever its own number of points')
  assert.equal(xpFor(op('t', 'typing', 1, 25), 25), 25); assert.deepEqual([0, 3, 5, 6].map(bellWeek), [0, 15, 25, 25])
  assert.deepEqual([1, 3, 4, 5].map(typingMinutes), [3, 9, 12, 15]); assert.equal(RULES.typingWeek, RULES.bellWeekCap, 'a normal week is worth the same in every grade')
})

test('ungraded work is open, never failed', () => {
  const all = [op('a', 'assignment', 1, 10), op('p', 'project', 1, 50)]
  assert.deepEqual(progress(all, {}), { available: 0, earned: 0, pending: 60, percent: null, strength: null })
  assert.deepEqual(progress(all, { a: got(9), p: PENDING }), { available: 10, earned: 9, pending: 50, percent: 90, strength: .9 })
  assert.equal(progress(all, { a: got(9), p: got(0) }).percent, 15, 'only a real zero is a zero')
})

test('excused, absent and withdrawn work leaves the calculation completely', () => {
  const all = [op('a', 'assignment', 1, 10), op('p', 'project', 1, 50), op('c', 'assignment', 1, 30, { cancelled: true })]
  assert.deepEqual(progress(all, { a: got(10), p: EXCUSED, c: got(0) }), { available: 10, earned: 10, pending: 0, percent: 100, strength: 1 })
  assert.equal(weeklyGoal(all, { a: EXCUSED, p: EXCUSED }, 1, .7).offered, false, 'a week that is excused completely has no goal, not a missed one')
})

test('weekly goal: smaller weeks have smaller goals, and a late grade never takes it back', () => {
  const all = [...bell(1), op('p', 'project', 1, 50)], r: Results = Object.fromEntries(bell(1).map(o => [o.id, got(5)]))
  assert.deepEqual(weeklyGoal(all, { ...r, p: PENDING }, 1, .7), { power: 33, target: 70, reached: false, settled: false, offered: true })
  assert.equal(weeklyGoal(all, { ...r, p: got(30) }, 1, .7).reached, true)
  assert.deepEqual(weeklyGoal(bell(1).slice(0, 3), r, 1, .7), { power: 100, target: 70, reached: true, settled: true, offered: true }, 'three class days: only what was offered counts')
  for (let earned = 0; earned <= 50; earned++) { // reached with open work stays reached for every possible later grade
    const x = [op('a', 'assignment', 1, 50), op('b', 'assignment', 1, 10)]
    if (weeklyGoal(x, { a: got(earned) }, 1, .7).reached) for (let late = 0; late <= 10; late++) assert.ok(weeklyGoal(x, { a: got(earned), b: got(late) }, 1, .7).reached)
  }
})

test('weekly goal: a week without any class work has no goal, so it is neither reached nor missed', () => {
  assert.deepEqual(weeklyGoal([], {}, 1, .7), { power: 0, target: 70, reached: false, settled: true, offered: false })
  const all = [op('a', 'assignment', 1, 10)]; assert.equal(weeklyGoal(all, { a: EXCUSED }, 1, .7).offered, false, 'everything excused')
})

test('weekly goal: exit tickets below 100 percent bring no XP but do count for the goal', () => {
  const all = [op('a', 'assignment', 1, 10), ...[1, 2, 3, 4, 5].map(i => op(`x${i}`, 'exit', 1, 10))], r: Results = { a: got(9), x1: got(10), x2: got(8), x3: got(8), x4: got(9), x5: got(8) }
  assert.equal(progress(all, r).percent, 32, 'the honest share of XP'); assert.deepEqual([weeklyGoal(all, r, 1, .7).power, weeklyGoal(all, r, 1, .7).reached], [86, true])
})

test('total, classroom and bonus XP are kept apart', () => {
  const all = [op('a', 'assignment', 1, 10), op('b', 'assignment', 2, 20), op('e', 'assignment', 2, 0)], v = xpView({ total: 145, all, results: { a: got(8), b: got(20), e: got(5) }, week: 2, module: [1, 2, 3], goalShare: .7 })
  assert.deepEqual([v.total, v.classroom.earned, v.bonus, v.classroom.percent], [145, 28, 117, 93], 'pure extra credit is bonus and cannot push the share above 100')
  assert.deepEqual([v.week.earned, v.module.available, v.quarter.available], [20, 30, 30])
})

test('grade corrections book only the difference, and running twice books nothing', () => {
  const all = [op('a', 'assignment', 1, 10), op('p', 'project', 1, 50)], booked: Record<string, number> = {}
  const run = (r: Results) => { const b = bookings(all, r, booked); for (const x of b) booked[x.id] = x.to; return b.map(x => x.delta) }
  assert.deepEqual(run({ a: got(7) }), [7]); assert.deepEqual(run({ a: got(7) }), []); assert.deepEqual(run({ a: got(9), p: got(40) }), [2, 40])
  assert.deepEqual(run({ a: got(9), p: got(35) }), [-5]); assert.deepEqual(run({ a: got(9), p: PENDING }), [], 'a reopened grade costs nothing'); assert.deepEqual(run({ a: got(9), p: EXCUSED }), [], 'excused later costs nothing either')
  assert.equal(Object.values(booked).reduce((n, x) => n + x, 0), 44); assert.equal(progress(all, { a: got(9), p: EXCUSED }).available, 10, 'but it leaves the share')
})

// ---------------------------------------------------------------- the class battle
const people = (n: number, results: (i: number) => Results): Member[] => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, results: results(i) }))
test('the same effort hits equally hard in every grade, whatever the points are worth', () => {
  const six = [1, 2, 3].flatMap(w => [op(`a${w}`, 'assignment', w, 30), op(`t${w}`, 'typing', w, 25)]), eight = [1, 2, 3].flatMap(w => [...bell(w), op(`a${w}`, 'assignment', w, 10), ...[1, 2, 3, 4].map(d => op(`x${w}${d}`, 'exit', w, 10))])
  for (const share of [1, .84, .7, .5, .2]) {
    const of = (all: Opportunity[]) => battle(all, people(20, () => Object.fromEntries(all.map(o => [o.id, got(o.max * share)]))), [1, 2, 3], { week: 3 })
    const [a, b] = [of(six), of(eight)]; assert.deepEqual([a.health, a.beaten], [b.health, b.beaten], String(share)); assert.equal(a.beaten, share >= .7)
  }
})

test('the size of the class and one missing student do not decide the battle', () => {
  const all = [1, 2, 3].map(w => op(`a${w}`, 'assignment', w, 10)), good = (n: number) => people(n, () => ({ a1: got(8), a2: got(8), a3: got(8) }))
  assert.deepEqual(battle(all, good(6), [1, 2, 3], { week: 3 }).beaten, battle(all, good(28), [1, 2, 3], { week: 3 }).beaten)
  assert.equal(battle(all, [...good(20), { id: 'away', results: { a1: EXCUSED, a2: EXCUSED, a3: EXCUSED } }], [1, 2, 3], { week: 3 }).beaten, true)
  assert.equal(battle(all, [...good(20), { id: 'struggling', results: { a1: got(0), a2: got(0), a3: got(1) } }], [1, 2, 3], { week: 3 }).beaten, true, 'today one open objective of one student blocks the whole grade')
  assert.equal(classStrength(all, [{ id: 'new', results: {} }], 1).counted, 0)
  // Half the class is excused or not graded yet: the others decide, and the health is exactly the same as without them.
  const away = people(10, i => (i % 2 ? { a1: EXCUSED, a2: EXCUSED, a3: EXCUSED } : {})), half = battle(all, [...good(10), ...away], [1, 2, 3], { week: 2 })
  assert.equal(half.health, battle(all, good(10), [1, 2, 3], { week: 2 }).health); assert.equal(half.weeks[0].counted, 10); assert.ok(Math.abs(half.weeks[0].strength! - .8) < 1e-9)
})

test('health falls week by week, the boss waits for its week, and open grades wait too', () => {
  const all = [1, 2, 3].map(w => op(`a${w}`, 'assignment', w, 10)), m = people(10, () => ({ a1: got(10), a2: got(10), a3: got(10) }))
  const health = [1, 2, 3].map(week => battle(all, m, [1, 2, 3], { week })); assert.deepEqual(health.map(b => b.beaten), [false, false, true]); assert.deepEqual(health.map(b => b.health), [60, 20, 0])
  const waiting = battle(all, people(10, () => ({ a1: got(10), a2: got(10) })), [1, 2, 3], { week: 3 }); assert.deepEqual([waiting.health, waiting.weeks[2].strength, waiting.weeks[2].waiting], [20, null, 1])
  // Four and five weeks: even perfect weeks cannot finish the boss before its own week.
  for (const n of [2, 3, 4, 5]) { const weeks = Array.from({ length: n }, (_, i) => i + 1), x = weeks.map(w => op(`a${w}`, 'assignment', w, 10)), b = battle(x, people(10, () => Object.fromEntries(x.map(o => [o.id, got(10)]))), weeks, { week: n - 1 }); assert.equal(b.beaten, false); assert.ok(b.health >= 1) }
})

test('one weak week can be made up, two cannot, and a recorded victory is never taken back', () => {
  const all = [1, 2, 3].map(w => op(`a${w}`, 'assignment', w, 10)), at = (...s: number[]) => battle(all, people(12, () => Object.fromEntries(s.map((x, i) => [`a${i + 1}`, got(x)]))), [1, 2, 3], { week: 3 })
  assert.equal(at(5, 9, 9).beaten, true); assert.equal(at(5, 5, 10).beaten, false); assert.equal(at(5, 5, 10).health, 9)
  const corrected = battle(all, people(12, () => ({ a1: got(1), a2: got(1), a3: got(1) })), [1, 2, 3], { week: 3 }, PROPOSED, true); assert.deepEqual([corrected.beaten, corrected.health], [true, 0])
})

test('weeks without class work and withdrawn work do not make the boss stronger', () => {
  const all = [op('a1', 'assignment', 1, 10), op('a2', 'assignment', 2, 10, { cancelled: true }), op('a3', 'assignment', 3, 10)], m = people(10, () => ({ a1: got(8), a3: got(8) }))
  const b = battle(all, m, [1, 2, 3], { week: 3 }); assert.deepEqual([b.weeks.map(w => w.week), b.beaten], [[1, 3], true])
  assert.equal(battle([], m, [1, 2, 3], { week: 3 }).beaten, false, 'no work, no victory by accident'); assert.notEqual(victoryKey('a', 1), victoryKey('b', 1))
})

test('a week to come counts before its work is published, a past week without work does not, and nobody wins before the boss day', () => {
  const all = [1, 2, 3].map(w => op(`a${w}`, 'assignment', w, 10)), who = people(10, () => ({ a1: got(8), a2: got(8), a3: got(8) })), at = (work: Opportunity[], week: number, bossDay?: boolean) => battle(work, who, [1, 2, 3], { week, bossDay })
  assert.equal(at(all.slice(0, 2), 2).health, at(all, 2).health, 'publishing next week\'s work does not move the health'); assert.equal(at(all, 2).beaten, false)
  assert.deepEqual([at(all, 3, false).beaten, at(all, 3, false).health], [false, 1]); assert.equal(at(all, 3, true).beaten, true); assert.equal(at(all, 4, false).beaten, true, 'the boss week is over')
  assert.equal(at([all[0], all[2]], 3).weeks.length, 2, 'week 2 offered nothing'); assert.equal(at([all[0], all[2]], 3).beaten, true); assert.equal(at([], 3).beaten, false, 'no work at all is no victory')
})
test('late grades can still finish a boss after its week', () => {
  const all = [1, 2].map(w => op(`p${w}`, 'project', w, 50)), who = (r: Result) => people(8, () => ({ p1: got(35), p2: r }))
  assert.equal(battle(all, who(PENDING), [1, 2], { week: 4 }).beaten, false); assert.equal(battle(all, who(got(40)), [1, 2], { week: 4 }).beaten, true)
})
