// SPRINT 1 PREPARATION · the rules alone, without a database. Run: node --experimental-strip-types --test tests/prepared/achievements/*.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHAPTER, chapterRows } from './chapter.ts'
import { PERMANENT_TEXT } from './permanent.ts'
import { ACHIEVEMENTS } from '../../../src/lib/content/achievements.ts'
import { BELL_ACHIEVEMENTS } from '../../../src/lib/bell-work/recognition.ts'
import { chapterState, duties, expectedChecks, fairTarget, isSteady, permanentProgress, PERMANENT, QUARTERLY, quarterlyId, quarterlyProgress, steadyTargets, weeks, type Check, type Evidence, type Grade, type Mark, type Plan, type Progress, type Quarter } from './rules.ts'
import { WEEKS } from './world.ts'

const LEVELS = [0, 40, 85, 130, 175, 225, 275, 325, 375, 425, 475, 525, 575, 625, 675, 725, 775, 825, 875, 925]
const plan = (checksPerWeek = 3): Plan => ({ checksPerWeek, levels: LEVELS })
const quarter = (lastWeek = 9, of = WEEKS): Quarter => ({ id: 'abcdef01-0000-4000-8000-000000000000', days: of.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: of[lastWeek - 1].at(-1)! })
const blank = (grade: Grade): Evidence => ({ grade, joined: '2026-09-01', onboarding: null, reasons: [], marks: {}, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: [] })
/** A student who does everything on every day of the given weeks. */
function student(grade: Grade, perWeek = 3, until = 9, correct = 3, of = WEEKS): Evidence {
  const e = blank(grade)
  for (const w of of.slice(0, until)) {
    if (grade !== '6th') for (const date of w) e.bell.push({ date, required: true, answer: 'on time', held: false, technical: false, makeup: false })
    for (const date of w.slice(0, perWeek)) e.checks.push({ date, answered: true, correct, questions: 3 })
  }
  e.lifetime = { bellAnswers: e.bell.length, bellOnTime: e.bell.length, checks: e.checks.length, typing: 0 }
  e.finds = 9; e.xp = 700; e.bosses = [3, 6, 9].map(week => ({ week, defeatedOn: of[week - 1]?.at(-1) ?? null }))
  return e
}
const mark = (e: Evidence, week: number, m: Mark, of = WEEKS) => { // away for a whole week: the work of those days was not done
  for (const d of of[week - 1]) e.marks[d] = m
  for (const b of e.bell) if (of[week - 1].includes(b.date)) b.answer = null
  for (const c of e.checks) if (of[week - 1].includes(c.date)) { c.answered = false; c.correct = 0 }
  return e
}
const got = (list: { id: string; earned: boolean }[]) => list.filter(p => p.earned).map(p => p.id.replace(/^ach-ch-.{8}-/, ''))
const one = (list: Progress[], key: string) => list.find(p => p.id.endsWith(key))!

test('inventory: exactly 13 permanent and 12 quarterly badges, same twelve in every grade', () => {
  for (const g of ['6th', '7th', '8th'] as Grade[]) {
    assert.deepEqual(permanentProgress(blank(g), quarter(), plan()).map(p => p.id), [...PERMANENT])
    assert.deepEqual(quarterlyProgress(blank(g), quarter(), plan()).map(p => p.id.slice(16)), [...QUARTERLY])
  }
  assert.deepEqual(CHAPTER.map(c => c.key), [...QUARTERLY])
})

test('texts and identifiers fit the existing content rules', () => {
  const id = '12345678-1111-4111-8111-111111111111', rows = chapterRows(id, 'Quarter 3: A Fictional Name That Is Long')
  assert.equal(new Set(rows.map(r => r.name)).size, 12)
  for (const r of rows) {
    assert.match(r.id, /^[a-z0-9][a-z0-9-]{1,63}$/); assert.equal(r.id, quarterlyId(id, r.key))
    assert.ok(r.name.length <= 90 && r.condition.length <= 200 && r.announce.length <= 300 && r.description.length <= 600, r.key)
    assert.doesNotMatch(`${r.condition} ${r.description} ${r.announce}`, /[<>]|undefined|NaN/)
    if (r.title) { assert.match(r.title.id, /^title-ch-/); assert.ok(r.title.name.endsWith('· Quarter 3')) }
  }
  assert.equal(rows.filter(r => r.title).length, 4)
  assert.equal(CHAPTER.find(c => c.key === 'signal-strength')!.requirement(1), 'Take part in 1 lesson check this quarter. Right or wrong, every one you answer counts.')
})

test('the thirteen keep their names; grade 6 never reads about Bell Work, nobody reads about approval or grades', () => {
  assert.deepEqual(Object.keys(PERMANENT_TEXT), [...PERMANENT])
  for (const [id, x] of Object.entries(PERMANENT_TEXT)) {
    const now = [...ACHIEVEMENTS, ...BELL_ACHIEVEMENTS].find(a => a.id === id)!
    assert.deepEqual([x.name, x.rarity, x.color], [now.name, now.rarity, now.color], id)
    for (const g of ['6th', '7th', '8th'] as Grade[]) for (const text of [x.requirement(g, 3), x.done(g)]) { assert.ok(text.length <= 200); assert.doesNotMatch(text, /approved|credit|grade|undefined/i, id); if (g === '6th') assert.doesNotMatch(text, /Bell Work/, id) }
  }
})

test('nobody starts with a badge, and progress is never above the target', () => {
  for (const g of ['6th', '7th', '8th'] as Grade[]) for (const until of [1, 5, 9]) {
    const none = [...permanentProgress(blank(g), quarter(until), plan()), ...quarterlyProgress(blank(g), quarter(until), plan())]
    assert.deepEqual(got(none), []); assert.ok(none.every(p => p.have === 0), g)
    for (const p of [...permanentProgress(student(g, 3, until), quarter(until), plan()), ...quarterlyProgress(student(g, 3, until), quarter(until), plan())]) {
      assert.ok(p.have <= p.target && p.target >= 1, p.id); assert.equal(p.earned, p.offered && p.have === p.target, p.id)
    }
  }
})

test('a student who takes part all quarter earns all twelve in every grade', () => {
  for (const g of ['6th', '7th', '8th'] as Grade[]) for (const n of [1, 2, 3, 4, 5]) assert.equal(got(quarterlyProgress(student(g, n), quarter(), plan(n))).length, 12, `${g} with ${n} a week`)
})

test('usual targets are the proposed numbers', () => {
  const list = quarterlyProgress(student('8th'), quarter(), plan())
  assert.deepEqual(list.map(p => p.target), CHAPTER.map(c => c.usual))
})

test('fewer lesson checks lower the targets and more never raise the badge out of reach', () => {
  assert.deepEqual([1, 3, 5].map(n => fairTarget(12, 4, n * 9)), [4, 12, 20])
  assert.deepEqual([1, 3, 5].map(n => fairTarget(40, 8, n * 9, 3)), [13, 40, 67])
  assert.equal(fairTarget(12, 4, 2), 2, 'two possible checks can never require more than two')
  assert.equal(fairTarget(40, 8, 1, 3), 3)
  assert.deepEqual([1, 2, 3, 4, 7, 8, 9].map(steadyTargets), [[1, 1], [1, 2], [1, 2], [2, 3], [3, 5], [3, 6], [3, 6]])
  // Fewer checks held than planned: the plan says five a week, the class held two.
  const e = student('8th', 2)
  assert.equal(expectedChecks(weeks(e, quarter()), plan(5)), 18)
  assert.equal(got(quarterlyProgress(e, quarter(), plan(5))).length, 12)
})

test('a target never rises during the quarter', () => {
  for (const away of [[], [4, 5], [1], [9]]) for (const held of [1, 2, 3]) {
    let before = Infinity
    for (let w = 1; w <= 9; w++) {
      const e = student('7th', held, w); for (const a of away) if (a <= w) mark(e, a, 'excused')
      const t = quarterlyProgress(e, quarter(w), plan(3)).reduce((n, p) => n + p.target, 0)
      assert.ok(t <= before, `week ${w}, away ${away}, ${held} held`); before = t
    }
  }
})

for (const m of ['absent', 'excused'] as Mark[]) test(`two weeks ${m}: no badge is lost and nothing has to be caught up`, () => {
  for (const g of ['6th', '7th', '8th'] as Grade[]) {
    const e = mark(mark(student(g), 4, m), 5, m), q = quarterlyProgress(e, quarter(), plan())
    assert.equal(got(q).length, 12, g)
    assert.equal(one(q, 'full-diagnostics').target, 9); assert.equal(one(q, 'well-informed').target, 31)
    const p = permanentProgress(e, quarter(), plan())
    for (const id of ['ach-bell-full-week', 'ach-bell-world-complete', 'ach-bell-quarter-complete']) assert.ok(one(p, id).earned, `${g} ${id}`)
  }
})

test('one day away does not break a steady or full week; skipping work does', () => {
  const e = student('8th', 3, 1), day = WEEKS[0][1]
  e.bell[1].answer = null; e.checks[1].answered = false
  assert.equal(isSteady(weeks(e, quarter(1))[0]), false, 'two missed pieces while present')
  assert.equal(one(permanentProgress(e, quarter(1), plan()), 'full-week').earned, false)
  for (const m of ['absent', 'excused'] as Mark[]) {
    e.marks[day] = m
    assert.equal(isSteady(weeks(e, quarter(1))[0]), true, m)
    assert.equal(one(permanentProgress(e, quarter(1), plan()), 'full-week').earned, true, m)
  }
  delete e.marks[day]; e.checks[1].answered = true
  assert.equal(isSteady(weeks(e, quarter(1))[0]), true, 'one missed piece is fine for a steady week')
  assert.equal(one(permanentProgress(e, quarter(1), plan()), 'full-week').earned, false, 'but not for a full week')
})

test('a goal that can no longer be reached this quarter says so instead of showing a hopeless bar', () => {
  const e = student('8th', 3, 5), p = (w = 5) => permanentProgress(e, quarter(w), plan())
  assert.deepEqual([one(p(), 'quarter-complete').closed, one(p(), 'world-complete').closed], [false, false])
  e.bell[0].answer = null; assert.deepEqual([one(p(), 'quarter-complete').closed, one(p(), 'world-complete').closed], [true, false], 'the next world is a new chance')
  e.marks[e.bell[0].date] = 'excused'; assert.equal(one(p(), 'quarter-complete').closed, false, 'an excused day closes nothing')
})

test('grade 6 may miss one lesson check in the quarter, because a check cannot be handed in late', () => {
  const e = student('6th'), p = () => one(permanentProgress(e, quarter(), plan()), 'quarter-complete')
  e.checks[4].answered = false; assert.deepEqual([p().earned, p().closed], [true, false])
  e.checks[20].answered = false; assert.deepEqual([p().earned, p().closed], [false, true])
  const eight = student('8th'); eight.bell[4].answer = 'late'; assert.equal(one(permanentProgress(eight, quarter(), plan()), 'quarter-complete').earned, true, 'late Bell Work completes the day')
})

test('a held answer does not fill a week, a technical problem does not break one', () => {
  const full = (change: (b: Evidence['bell'][number]) => void) => { const e = student('7th', 3, 1); change(e.bell[2]); return one(permanentProgress(e, quarter(1), plan()), 'full-week').earned }
  assert.equal(full(() => {}), true); assert.equal(full(b => { b.held = true }), false, 'open flag or approved zero')
  assert.equal(full(b => { b.answer = null }), false); assert.equal(full(b => { b.answer = null; b.technical = true }), true, 'the iPad failed, not the student')
})

test('a week that is not over is never judged', () => {
  const e = student('8th', 3, 1), q: Quarter = { ...quarter(1), through: WEEKS[0][2] }
  assert.equal(weeks(e, q)[0].finished, false)
  assert.equal(one(quarterlyProgress(e, q, plan()), 'steady-week').earned, false)
})

test('a student nobody marked absent but who left no trace all week is treated as away', () => {
  const e = student('8th'); mark(e, 6, 'present'); for (const d of WEEKS[5]) delete e.marks[d]
  assert.equal(weeks(e, quarter())[5].away, true)
  e.marks[WEEKS[5][0]] = 'present'
  assert.equal(weeks(e, quarter())[5].away, false, 'marked present: the missing work counts')
})

test('closures and shortened quarters: targets follow the class days that exist', () => {
  const closed = WEEKS.map((w, i) => (i === 3 ? [] : i === 4 ? w.slice(0, 2) : w))
  const e = student('8th', 2, 9, 3, closed), q = quarter(9, closed)
  assert.ok(!q.days.some(d => d.week === 4), 'a week without class does not exist')
  assert.equal(got(quarterlyProgress(e, q, plan(2))).length, 12)
  const short = WEEKS.slice(0, 5), s = student('6th', 3, 5, 3, short); s.xp = 330; s.finds = 3; s.bosses = [{ week: 3, defeatedOn: WEEKS[2][4] }, { week: 6, defeatedOn: null }, { week: 9, defeatedOn: null }]
  const list = quarterlyProgress(s, quarter(5, short), plan())
  assert.equal(got(list).length, 12, 'five weeks are enough for all twelve')
  assert.equal(one(list, 'clean-sweep').target, 1, 'bosses of weeks that never happened are not required')
  assert.deepEqual([one(list, 'fresh-finds').target, one(list, 'express-elevator').target], [3, 3])
})

test('joining late lowers the targets and older bosses are not required', () => {
  const e = student('7th'); e.joined = WEEKS[4][0]
  e.bell = e.bell.filter(b => b.date >= e.joined); e.checks = e.checks.filter(c => c.date >= e.joined); e.xp = 280; e.finds = 3
  const list = quarterlyProgress(e, quarter(), plan())
  assert.equal(got(list).length, 12); assert.equal(one(list, 'clean-sweep').target, 2); assert.equal(one(list, 'full-diagnostics').target, 7)
  // Even if an old list still names the student for earlier days, that work is not owed.
  e.checks.unshift({ date: WEEKS[0][0], answered: false, correct: 0, questions: 3 }); e.bell.unshift({ date: WEEKS[0][0], required: true, answer: null, held: false, technical: false, makeup: false })
  assert.equal(weeks(e, quarter())[0].due, 0); assert.ok(duties(e, quarter()).every(d => d.date >= e.joined))
})

test('an activity the grade does not offer is never a miss', () => {
  const p = permanentProgress(student('7th'), quarter(), plan())
  for (const id of ['keyboard-gladiator', 'home-row-hero', 'mini-challenge-master']) assert.deepEqual([one(p, id).offered, one(p, id).earned], [false, false])
  const none = student('8th'); none.bosses = []
  const q = quarterlyProgress(none, quarter(), plan())
  assert.deepEqual([one(q, 'first-boss-down').offered, one(q, 'clean-sweep').offered, got(q).length], [false, false, 10])
  const nothing = blank('6th'); for (const d of quarter().days) nothing.marks[d.date] = 'present'
  assert.ok(weeks(nothing, quarter()).every(w => !w.away && w.due === 0 && !isSteady(w)), 'weeks without any work are neutral')
})

test('grade 6 earns the six opening badges through lesson checks, without Bell Work', () => {
  const six = permanentProgress(student('6th'), quarter(), plan()), eight = permanentProgress(student('8th'), quarter(), plan())
  const open = PERMANENT.slice(7, 12)
  assert.deepEqual(got(six).filter(id => open.includes(id as never)), [...open]); assert.deepEqual(got(eight).filter(id => open.includes(id as never)), [...open])
  assert.deepEqual([1, 3, 5].map(n => one(permanentProgress(blank('6th'), quarter(), plan(n)), 'on-time-streak').target), [2, 6, 10])
  assert.ok(duties(student('6th'), quarter()).every(d => d.opening), 'every lesson check is an opening in grade 6')
  // Same week in the quarter for the same effort: both reach "Before the Bell" at the end of week 2.
  for (const g of ['6th', '8th'] as Grade[]) assert.deepEqual([1, 2].map(w => one(permanentProgress(student(g, 3, w), quarter(w), plan()), 'on-time-streak').earned), [false, true], g)
})

test('catching up after an absence: a makeup in grades 7 and 8, verified objectives in grade 6', () => {
  const day = WEEKS[1][2], e = student('8th'), b = e.bell.find(x => x.date === day)!
  b.answer = 'makeup submitted'; b.makeup = true
  const done = (x: Evidence) => one(permanentProgress(x, quarter(), plan()), 'makeup-recovery').earned
  assert.equal(done(e), false, 'late work without an absence is not a recovery'); e.marks[day] = 'absent'; assert.equal(done(e), true)
  delete e.marks[day]; b.technical = true; assert.equal(done(e), true, 'a technical problem also counts'); b.held = true; assert.equal(done(e), false)
  const six = student('6th'); six.marks[day] = 'absent'
  six.objectives = [{ week: 2, category: 'Project', optional: false, status: 'complete', verifiedOn: WEEKS[1][4] }, { week: 2, category: 'Quiz', optional: true, status: null, verifiedOn: null }]
  assert.equal(done(six), true); six.objectives[0].verifiedOn = WEEKS[1][0]; assert.equal(done(six), false, 'finished before the absence')
  six.objectives[0] = { ...six.objectives[0], status: null, verifiedOn: null }; assert.equal(done(six), false)
})

test('typing and mini-challenge badges come from verified objectives, excused ones are left out', () => {
  const e = student('6th'), typing = (week: number, status: 'complete' | 'excused' | null) => ({ week, category: 'Typing practice', optional: false, status, verifiedOn: status ? WEEKS[week - 1][4] : null })
  e.objectives = [typing(1, 'complete'), typing(2, null)]; e.lifetime.typing = 1
  const p = () => permanentProgress(e, quarter(), plan())
  assert.deepEqual([one(p(), 'keyboard-gladiator').earned, one(p(), 'home-row-hero').target, one(p(), 'home-row-hero').earned], [true, 2, false])
  e.objectives[1] = typing(2, 'excused'); assert.equal(one(p(), 'home-row-hero').offered, false)
  e.objectives[1] = typing(2, 'complete'); assert.equal(one(p(), 'home-row-hero').earned, true)
  const mini = (status: 'complete' | 'excused' | null, optional = false) => ({ week: 3, category: 'Mini-challenge', optional, status, verifiedOn: null })
  e.objectives = [mini('complete'), mini(null)]; assert.equal(one(p(), 'mini-challenge-master').earned, false)
  e.objectives = [mini('complete'), mini('complete'), mini('excused'), mini(null, true)]; assert.equal(one(p(), 'mini-challenge-master').earned, true)
  assert.equal(one(permanentProgress(e, quarter(2), plan()), 'mini-challenge-master').earned, false, 'not before the week is over')
})

test('three different days are needed for the two repeated recognitions', () => {
  const e = blank('8th'), add = (date: string) => e.reasons.push({ reason: 'Helping a classmate', date })
  add(WEEKS[0][0]); add(WEEKS[0][0]); add(WEEKS[0][0]); add(WEEKS[0][1])
  const p = () => one(permanentProgress(e, quarter(), plan()), 'helpful-crawler')
  assert.deepEqual([p().have, p().earned], [2, false]); add(WEEKS[0][2]); assert.equal(p().earned, true)
  assert.equal(one(permanentProgress(e, quarter(), plan()), 'focused-like-a-laser').have, 0)
})

test('a chapter starts only at a quarter that began after the approval', () => {
  const now = { id: 'a', createdAt: '2027-01-05T06:00:00.000Z' }, next = { id: 'b', createdAt: '2027-03-22T06:00:00.000Z' }, later = { id: 'c', createdAt: '2027-06-01T06:00:00.000Z' }
  const approval = { approvedAt: '2027-02-01T12:00:00.000Z', seasonId: null }
  assert.deepEqual([chapterState(null, now), chapterState(null, next)], ['off', 'off'], 'a deployment alone starts nothing')
  assert.equal(chapterState(approval, now), 'off', 'never the running quarter'); assert.equal(chapterState(approval, next), 'bind')
  const bound = { ...approval, seasonId: 'b' }
  assert.deepEqual([now, next, later].map(s => chapterState(bound, s)), ['off', 'active', 'off'], 'and only that one quarter')
})
