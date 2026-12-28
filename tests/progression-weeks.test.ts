// PROGRESSION PLANNING · automatic weeks without a database. Run: node --experimental-strip-types --test tests/prepared/progression/*.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adventureState, adventureWeeks, dueWeekEvents, mondayOf, previewOverride, worldOf, worldPlan, type Override, type QuarterCalendar } from './prepared/progression/weeks.ts'
import { Q3 } from './prepared/progression/curriculum.ts'
import { addDays, datesInRange } from '../src/lib/calendar/academic-model.ts'
import { generateWeeks, schoolDate, validateCalendar } from '../src/lib/season/calendar.ts'



/** A fictional spring quarter with a full break week. The real dates of Quarter 4 are not in the repository. */
const Q4: QuarterCalendar = { start: '2027-03-11', end: '2027-05-21', closed: [...datesInRange('2027-03-29', '2027-04-02')] }
const week = (q: QuarterCalendar, d: string) => adventureState(q, d).week
/** A ledger that is run on every given day, the way a page view or an hourly job would. */
function play(q: (day: string) => QuarterCalendar, days: string[], override: (day: string) => Override = () => null) {
  const ledger: string[] = [], log: { day: string; key: string; announce: boolean }[] = []
  for (const day of days) for (const e of dueWeekEvents(q(day), day, ledger, override(day))) { ledger.push(e.key); log.push({ day, key: e.key, announce: e.announce }) }
  return { ledger, log, opening: (n: number) => log.filter(e => e.key === `week-${n}-opening`) }
}
const days = (a: string, b: string) => datesInRange(a, b)

test('every Monday with class opens the next week; the first week opens with the quarter', () => {
  const w = adventureWeeks(Q3)
  assert.equal(w.flatMap(x => x.days).length, 44); assert.equal(w.length, 10)
  assert.deepEqual(w.map(x => x.days.length), [4, 5, 4, 5, 4, 5, 4, 5, 5, 3])
  assert.equal(w[0].opens, '2027-01-05'); assert.ok(w.slice(1).every(x => mondayOf(x.opens) === x.opens))
  assert.deepEqual([week(Q3, '2027-01-04'), week(Q3, '2027-01-05'), week(Q3, '2027-01-10'), week(Q3, '2027-01-11')], [0, 1, 1, 2])
  assert.equal(week(Q3, '2027-01-18'), 3, 'a Monday holiday still starts its shortened week')
})

test('the day changes at midnight in Indianapolis, in winter and in summer time', () => {
  assert.equal(week(Q3, schoolDate(new Date('2027-01-11T04:59:59Z'))), 1); assert.equal(week(Q3, schoolDate(new Date('2027-01-11T05:00:00Z'))), 2)
  // Clocks change on 14 March 2027. Monday 15 March starts one hour earlier in UTC.
  assert.equal(schoolDate(new Date('2027-03-15T03:59:59Z')), '2027-03-14'); assert.equal(week(Q4, schoolDate(new Date('2027-03-15T04:00:00Z'))), 2)
})

test('a full break week does not use up an adventure week', () => {
  const before = week(Q4, '2027-03-28'), during = adventureState(Q4, '2027-03-31'), after = week(Q4, '2027-04-05')
  assert.deepEqual([before, during.week, during.resting, after], [3, 3, true, 4])
  assert.deepEqual(during.next, { number: 4, opens: '2027-04-05' })
  const free = { ...Q4, closed: [] }; assert.equal(adventureWeeks(free).length, adventureWeeks(Q4).length + 1)
})

test('a shortened week advances normally, even with a single class day', () => {
  const one = { ...Q3, closed: [...Q3.closed, '2027-01-25', '2027-01-26', '2027-01-28', '2027-01-29'] }
  assert.deepEqual(adventureWeeks(one)[3].days, ['2027-01-27']); assert.equal(week(one, '2027-01-27'), 4); assert.equal(week(one, '2027-02-01'), 5)
})

test('running once, a hundred times a day, or not at all for weeks gives the same ledger', () => {
  const all = days(Q3.start, addDays(Q3.end, 5)), daily = play(() => Q3, all).ledger.sort()
  assert.deepEqual(play(() => Q3, all.flatMap(d => Array(100).fill(d))).ledger.sort(), daily)
  assert.deepEqual(play(() => Q3, ['2027-01-20', '2027-03-15']).ledger.sort(), daily)
  assert.equal(new Set(daily).size, daily.length); assert.equal(daily.length, 21, '10 openings, 10 closings, 1 finale')
})

test('after a long pause only the current week is announced', () => {
  const late = dueWeekEvents(Q3, '2027-02-09', [])
  assert.deepEqual(late.filter(e => e.type === 'opening').map(e => [e.week, e.announce]), [[1, false], [2, false], [3, false], [4, false], [5, false], [6, true]])
})

test('a snow week after its opening: the week is not repeated, not skipped and not paid twice', () => {
  // Week 5 opened on Monday 1 February. That morning the whole week is closed.
  const snow = { ...Q3, closed: [...Q3.closed, ...datesInRange('2027-02-01', '2027-02-05')] }
  const p = play(d => (d < '2027-02-01' ? Q3 : snow), ['2027-01-31', '2027-02-01', '2027-02-04', '2027-02-08', '2027-02-15'])
  // The opening was given while the old calendar was still valid.
  const early = play(d => (d <= '2027-02-01' ? Q3 : snow), days('2027-01-05', '2027-02-16'))
  assert.equal(early.opening(5).length, 1); assert.equal(early.opening(5)[0].day, '2027-02-01')
  assert.equal(adventureState(snow, '2027-02-08', 5).week, 5, 'the same week goes on after the snow'); assert.equal(early.opening(6)[0].day, '2027-02-15')
  assert.equal(p.opening(5)[0].day, '2027-02-08', 'closed before anyone looked: it simply opens a week later')
})

test('a calendar correction never takes an opened week back and never opens one twice', () => {
  const later = { ...Q3, closed: [...Q3.closed, ...datesInRange('2027-01-11', '2027-01-15')] }
  assert.equal(adventureState(later, '2027-02-09').week, 5); assert.equal(adventureState(later, '2027-02-09', 6).week, 6, 'week 6 was already open')
  const p = play(d => (d < '2027-02-09' ? Q3 : later), days(Q3.start, addDays(Q3.end, 3)))
  assert.equal(new Set(p.ledger).size, p.ledger.length); assert.equal(p.ledger.filter(k => k.endsWith('opening')).length, 9)
  // A closure that is removed again: the missing week is opened once, silently or loudly, never lost.
  const back = play(d => (d < '2027-02-09' ? later : Q3), days(Q3.start, addDays(Q3.end, 3)))
  assert.equal(back.ledger.filter(k => k.endsWith('opening')).length, 10)
})

test('override: ends by itself, opens every later week exactly once and loses nothing', () => {
  const hold: Override = { mode: 'hold', week: 5, until: '2027-02-12' }
  const view = previewOverride(Q3, '2027-02-04', 5, hold!)
  assert.deepEqual(view, { from: 5, shows: 5, until: '2027-02-12', afterwards: 7, opensAfterwards: [6, 7] })
  const p = play(() => Q3, days(Q3.start, addDays(Q3.end, 3)), d => (d >= '2027-02-04' ? hold : null))
  assert.equal(p.opening(6)[0].day, '2027-02-13'); assert.deepEqual([p.opening(6).length, p.opening(7).length], [1, 1])
  assert.deepEqual([...p.ledger].sort(), play(() => Q3, days(Q3.start, addDays(Q3.end, 3))).ledger.sort(), 'the same quarter in the end')
  // Showing an earlier week changes the display only.
  const look: Override = { mode: 'set', week: 2, until: '2027-02-12' }
  assert.equal(adventureState(Q3, '2027-02-09', 6, look).week, 2); assert.equal(adventureState(Q3, '2027-02-13', 6, look).week, 6)
  assert.deepEqual(play(() => Q3, days(Q3.start, addDays(Q3.end, 3)), () => look).ledger.sort(), [...p.ledger].sort())
})

test('an unsafe override is refused before it is saved', () => {
  const bad = (o: Partial<NonNullable<Override>>, message: RegExp) => assert.throws(() => previewOverride(Q3, '2027-02-04', 5, { mode: 'set', week: 6, until: '2027-02-12', ...o }), message)
  bad({ week: 0 }, /1 to 10/); bad({ week: 11 }, /1 to 10/); bad({ until: '2027-02-01' }, /end date/); bad({ until: '2027-03-09' }, /next week/); bad({ mode: 'hold', week: 4 }, /current week/)
  assert.throws(() => previewOverride(Q3, '2027-03-20', 10, { mode: 'set', week: 1, until: '2027-03-21' }), /not running/)
})

test('before, after and between quarters nothing advances', () => {
  assert.deepEqual(dueWeekEvents(Q3, '2027-01-04', []), []); assert.equal(adventureState(Q3, '2027-03-11').phase, 'finished')
  assert.equal(adventureState(Q3, '2027-06-01', 10).week, 10); assert.equal(adventureState(Q3, '2027-03-11').next, null)
  assert.throws(() => adventureWeeks({ start: '2027-03-10', end: '2027-01-05', closed: [] }))
})

test('three worlds over any quarter length, always with the nine existing scenes', () => {
  for (let n = 3; n <= 14; n++) {
    const weeks = Array.from({ length: n }, (_, i) => ({ number: i + 1, opens: addDays('2027-01-04', 7 * i), days: [addDays('2027-01-04', 7 * i)] })), p = worldPlan(weeks)
    assert.deepEqual(p.flatMap(w => w.weeks), weeks.map(w => w.number)); assert.equal(p.length, 3)
    assert.ok(p.every((w, i) => w.weeks.length >= 1 && w.scenes.every(s => s >= 3 * i + 1 && s <= 3 * i + 3) && w.scenes.at(-1) === 3 * i + 3), String(n))
  }
  assert.deepEqual(worldPlan(adventureWeeks(Q3)).map(w => w.weeks.length), [3, 3, 4])
  const short = adventureWeeks({ start: '2027-01-05', end: '2027-01-15', closed: [] }); assert.equal(worldPlan(short).length, 1, 'two weeks are one world, not three empty ones')
  assert.equal(worldOf(worldPlan(adventureWeeks(Q3)), 7).name, 'Nexus Heights')
})

test('a world ends in the week of the class\'s own Boss Battle day', () => {
  const list = adventureWeeks(Q3), day = (n: number) => list.flatMap(w => w.days)[n - 1]
  // Boss days of the documented pacing guide, by class day of the quarter (flex days of grades 7 and 8 included).
  assert.deepEqual(worldPlan(list, [day(13), day(24), day(44)]).map(w => w.bossWeek), [3, 6, 10], 'grade 6')
  assert.deepEqual(worldPlan(list, [day(13), day(29), day(44)]).map(w => w.bossWeek), [3, 7, 10], 'grade 7')
  assert.deepEqual(worldPlan(list, [day(8), day(24), day(44)]).map(w => w.bossWeek), [2, 6, 10], 'grade 8')
  assert.deepEqual(worldPlan(list, ['2027-02-09', '2027-01-22', null]).map(w => w.bossWeek), [3, 6, 10], 'boss days in the wrong order are ignored')
})

test('today\'s calendar works differently: this is what the build has to change', () => {
  const now = generateWeeks(Q3.start, Q3.closed)
  assert.equal(now.length, 9); assert.notEqual(mondayOf(now[1].start), now[1].start, 'week 2 starts on a Tuesday')
  assert.ok(now[8].end > Q3.end, 'the ninth block of five days ends after the quarter')
  const config = { weeks: adventureWeeks(Q3).map(w => ({ start: w.days[0], end: w.days.at(-1)! })), holidays: Q3.closed, paused: false, override: null, floorOverrides: {}, bossOverrides: {} }
  assert.throws(() => validateCalendar(config), /nine/)
})
