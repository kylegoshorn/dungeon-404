// SPRINT 1 PREPARATION · the rules alone, without a database. Run: node --experimental-strip-types --test tests/prepared/achievements/*.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHAPTER, chapterRows } from './chapter.ts'
import { PERMANENT_TEXT } from './permanent.ts'
import { ACHIEVEMENTS } from '../../../src/lib/content/achievements.ts'
import { BELL_ACHIEVEMENTS } from '../../../src/lib/bell-work/recognition.ts'
import { DEFAULT_CONFIG } from '../../../src/lib/game/config.ts'
import { chapterState, duties, isSteady, permanentProgress, PERMANENT, QUARTERLY, quarterlyId, quarterlyProgress, settled, steadyTargets, weeks, type Evidence, type Grade, type Mark, type Plan, type Progress, type Quarter } from './rules.ts'
import { WEEKS } from './world.ts'

const plan: Plan = { levels: DEFAULT_CONFIG.levelThresholds }, GRADES: Grade[] = ['6th', '7th', '8th'], LAST = WEEKS.length
const quarter = (lastWeek = LAST, of = WEEKS): Quarter => ({ id: 'abcdef01-0000-4000-8000-000000000000', days: of.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: of[lastWeek - 1].at(-1)! })
const blank = (grade: Grade): Evidence => ({ grade, joined: '2026-09-01', onboarding: null, reasons: [], marks: {}, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: [] })
const typing = (week: number, status: 'complete' | 'excused' | null, of = WEEKS) => ({ week, category: 'Typing practice', optional: false, status, verifiedOn: status ? of[week - 1].at(-1)! : null })
/** A student who does everything on every day of the given weeks. */
function student(grade: Grade, perWeek = 3, until = LAST, correct = 3, of = WEEKS): Evidence {
  const e = blank(grade)
  for (const [i, w] of of.slice(0, until).entries()) {
    if (!w.length) continue
    if (grade !== '6th') for (const date of w) e.bell.push({ date, required: true, answer: 'on time', held: false, technical: false, makeup: false })
    else e.objectives.push(typing(i + 1, 'complete', of))
    for (const date of w.slice(0, perWeek)) e.checks.push({ date, answered: true, correct, questions: 3 })
  }
  e.lifetime = { bellAnswers: e.bell.length, bellOnTime: e.bell.length, checks: e.checks.length, typing: e.objectives.length }
  e.finds = 9; e.xp = 700; e.bosses = ([1, 2, 3] as const).map(module => ({ module, defeatedOn: of[[2, 5, of.length - 1][module - 1]]?.at(-1) ?? null }))
  return e
}
const mark = (e: Evidence, week: number, m: Mark, of = WEEKS) => { // away for a whole week: the work of those days was not done
  for (const d of of[week - 1]) e.marks[d] = m
  for (const b of e.bell) if (of[week - 1].includes(b.date)) b.answer = null
  for (const c of e.checks) if (of[week - 1].includes(c.date)) { c.answered = false; c.correct = 0 }
  for (const o of e.objectives) if (o.week === week && o.category === 'Typing practice') { o.status = null; o.verifiedOn = null }
  return e
}
const got = (list: { id: string; earned: boolean }[]) => list.filter(p => p.earned).map(p => p.id.replace(/^ach-ch-.{8}-/, ''))
const one = (list: Progress[], key: string) => list.find(p => p.id.endsWith(key))!
const perm = (e: Evidence, q = quarter()) => permanentProgress(e, q, plan), quart = (e: Evidence, q = quarter()) => quarterlyProgress(e, q, plan)

test('inventory: exactly 13 permanent and 12 quarterly badges, same twelve in every grade', () => {
  for (const g of GRADES) {
    assert.deepEqual(perm(blank(g)).map(p => p.id), [...PERMANENT])
    assert.deepEqual(quart(blank(g)).map(p => p.id.slice(16)), [...QUARTERLY])
  }
  assert.deepEqual(CHAPTER.map(c => c.key), [...QUARTERLY])
})

test('texts and identifiers fit the existing content rules', () => {
  const id = '12345678-1111-4111-8111-111111111111', rows = chapterRows(id, 'Quarter 4: A Fictional Name That Is Long')
  assert.equal(new Set(rows.map(r => r.name)).size, 12)
  for (const r of rows) {
    assert.match(r.id, /^[a-z0-9][a-z0-9-]{1,63}$/); assert.equal(r.id, quarterlyId(id, r.key))
    assert.ok(r.name.length <= 90 && r.condition.length <= 200 && r.announce.length <= 300 && r.description.length <= 600, r.key)
    for (const g of GRADES) for (const n of [1, 5, 8, 12, 20]) { const text = r.requirement(n, g); assert.ok(text.length <= 200, `${r.key} ${text.length}`); assert.doesNotMatch(text, /[<>]|undefined|NaN/); if (g === '6th') assert.doesNotMatch(text, /Bell Work/) }
    if (r.title) { assert.match(r.title.id, /^title-ch-/); assert.ok(r.title.name.endsWith('· Quarter 4')) }
  }
  assert.equal(rows.filter(r => r.title).length, 4)
  assert.equal(CHAPTER.find(c => c.key === 'signal-strength')!.requirement(1), 'Take part in 1 lesson check this quarter, right or wrong.')
})

test('the thirteen keep their names; grade 6 never reads about Bell Work, nobody reads about approval or grades', () => {
  assert.deepEqual(Object.keys(PERMANENT_TEXT), [...PERMANENT])
  for (const [id, x] of Object.entries(PERMANENT_TEXT)) {
    const now = [...ACHIEVEMENTS, ...BELL_ACHIEVEMENTS].find(a => a.id === id)!
    assert.deepEqual([x.name, x.rarity, x.color], [now.name, now.rarity, now.color], id)
    for (const g of GRADES) for (const text of [x.requirement(g, 3), x.done(g)]) { assert.ok(text.length <= 200); assert.doesNotMatch(text, /approved|credit|grade|undefined/i, id); if (g === '6th') assert.doesNotMatch(text, /Bell Work/, id); else if (!/keyboard|home-row/.test(id)) assert.doesNotMatch(text, /typing/i, id) }
  }
})

test('nobody starts with a badge, and a bar is full exactly when the badge is earned', () => {
  for (const g of GRADES) for (const until of [1, 5, LAST]) {
    const none = [...perm(blank(g), quarter(until)), ...quart(blank(g), quarter(until))]
    assert.deepEqual(got(none), []); assert.ok(none.every(p => p.have === 0), g)
    for (const p of [...perm(student(g, 3, until), quarter(until)), ...quart(student(g, 3, until), quarter(until))]) {
      assert.ok(p.have <= p.target, p.id); if (p.share) { assert.equal(p.earned, until === LAST, p.id); continue }
      assert.ok(p.target >= 1); assert.equal(p.earned, p.offered && p.have === p.target, p.id)
    }
  }
})

test('a student who takes part all quarter earns all twelve in every grade, with any number of lesson checks', () => {
  for (const g of GRADES) for (const n of [1, 2, 3, 5]) assert.equal(got(quart(student(g, n))).length, 12, `${g} with ${n} a week`)
})

test('no fixed number of lesson checks is assumed: two in the whole quarter, or none at all', () => {
  const e = student('6th'), all = e.checks; e.checks = [all[0], all[9]]
  assert.deepEqual(['systems-check', 'signal-strength', 'good-answer'].map(k => one(quart(e), k).target), [1, 2, 3]); assert.equal(got(quart(e)).length, 10)
  assert.deepEqual(['full-diagnostics', 'well-informed'].map(k => one(quart(e), k).offered), [false, false], 'too few for a badge about the whole quarter: not offered, not missed')
  e.checks = []; const none = quart(e)
  assert.equal(none.filter(p => !p.offered).length, 5); assert.equal(got(none).length, 7, 'weekly typing alone still makes steady weeks')
  assert.ok(quart(e, quarter(4)).every(p => p.offered), 'nothing is called "not offered" before the quarter is over')
})

test('goals: the stated number, or at the end a share of what was really held; they never rise', () => {
  assert.deepEqual([40, 7, 5, 4, 1].map(n => settled(5, .75, n, true)), [5, 5, 4, 3, 1]); assert.equal(settled(5, .75, 1, false), 5)
  assert.deepEqual([1, 2, 3, 4, 7, 8, 9, 10].map(steadyTargets), [[1, 1], [1, 2], [1, 2], [2, 3], [3, 5], [3, 6], [3, 7], [3, 8]])
  for (const g of GRADES) for (const away of [[], [4, 5], [1], [10]]) for (const held of [1, 2, 3]) {
    let before = Infinity
    for (let w = 1; w <= LAST; w++) {
      const e = student(g, held, w); for (const a of away) if (a <= w) mark(e, a, 'excused')
      const t = quart(e, quarter(w)).filter(p => !p.share).concat(perm(e, quarter(w)).filter(p => p.id === 'ach-home-row-hero')).reduce((n, p) => n + p.target, 0); assert.ok(t <= before, `${g} week ${w}, away ${away}, ${held} held`); before = t
    }
  }
})

test('share badges are decided on the last class day, and only by checks held while the student was in class', () => {
  const e = student('8th', 2), key = 'full-diagnostics', total = e.checks.length
  assert.equal(one(quart(e, quarter(LAST - 1)), key).earned, false); assert.equal(one(quart(e), key).earned, true)
  const missed = Math.floor(total / 10); for (let i = 0; i < missed; i++) { e.checks[i].answered = false; e.checks[i].correct = 0 }
  assert.equal(one(quart(e), key).earned, true, 'one in ten may be missed'); e.checks[missed].answered = false; e.checks[missed].correct = 0; assert.equal(one(quart(e), key).earned, false)
  for (const c of [e.checks[0], e.checks[missed]]) e.marks[c.date] = 'absent'; assert.equal(one(quart(e), key).earned, true, 'an absence is not a miss')
  const few = student('8th', 1, 5); few.checks[2].answered = false; assert.equal(one(quart(few), key).earned, true, 'five held: one miss is always fine'); few.checks[3].answered = false; assert.equal(one(quart(few), key).earned, false)
  const right = student('7th', 2, LAST, 2); assert.equal(one(quart(right), 'well-informed').earned, false, 'two of three is less than three of four')
  right.checks.forEach((c, i) => { if (i % 3 === 0) c.correct = 3 }); assert.equal(one(quart(right), 'well-informed').earned, true)
})

for (const m of ['absent', 'excused'] as Mark[]) test(`two weeks ${m}: no badge is lost and nothing has to be caught up`, () => {
  for (const g of GRADES) {
    const e = mark(mark(student(g), 4, m), 5, m); assert.equal(got(quart(e)).length, 12, g)
    for (const id of ['ach-bell-full-week', 'ach-bell-world-complete', 'ach-bell-quarter-complete']) assert.ok(one(perm(e), id).earned, `${g} ${id}`)
  }
})

test('one day away does not break a steady or full week; skipping work does', () => {
  const e = student('8th', 3, 1), day = WEEKS[0][1], q = quarter(1)
  e.bell[1].answer = null; e.checks[1].answered = false
  assert.equal(isSteady(weeks(e, q)[0]), false, 'two missed pieces while present'); assert.equal(one(perm(e, q), 'full-week').earned, false)
  for (const m of ['absent', 'excused'] as Mark[]) { e.marks[day] = m; assert.equal(isSteady(weeks(e, q)[0]), true, m); assert.equal(one(perm(e, q), 'full-week').earned, true, m) }
  delete e.marks[day]; e.checks[1].answered = true
  assert.equal(isSteady(weeks(e, q)[0]), true, 'one missed piece is fine for a steady week'); assert.equal(one(perm(e, q), 'full-week').earned, false, 'but not for a full week')
})

test('grade 6: weekly typing decides steady weeks, lesson checks only support them', () => {
  const e = student('6th', 3, 1), q = quarter(1), steady = () => isSteady(weeks(e, q)[0])
  assert.equal(steady(), true); e.checks[0].answered = false; assert.equal(steady(), true, 'one missed check'); e.checks[1].answered = false; assert.equal(steady(), false)
  e.checks[0].answered = e.checks[1].answered = true; e.objectives[0].status = null; assert.equal(steady(), false, 'typing not finished')
  e.objectives[0].status = 'excused'; assert.equal(steady(), true, 'typing excused'); e.objectives = []; assert.equal(steady(), true, 'typing not offered that week')
  e.objectives = [typing(1, null)]; e.marks[WEEKS[0][0]] = 'absent'; assert.equal(steady(), false, 'one day away leaves time for the typing')
  for (const d of WEEKS[0].slice(0, 3)) e.marks[d] = 'absent'; assert.equal(weeks(e, q)[0].away, true); assert.equal(duties(e, q).filter(d => d.opening).length, 0, 'mostly away: the typing is not owed')
})

test('grade 6 earns the six opening badges with weekly typing, never with lesson checks or Bell Work', () => {
  const open = PERMANENT.slice(7, 12), without = student('6th'); without.checks = []
  assert.deepEqual(got(perm(without)).filter(id => open.includes(id as never)), [...open]); assert.deepEqual(got(perm(student('8th'))).filter(id => open.includes(id as never)), [...open])
  const only = student('6th'); only.objectives = []; only.lifetime.typing = 0; assert.deepEqual(got(perm(only)).filter(id => open.includes(id as never)), [], 'lesson checks alone do not open them')
  // Ten Bell Work answers are two normal weeks, and so are two weeks of typing.
  for (const g of GRADES) assert.deepEqual([1, 2, 3].map(w => one(perm(student(g, 1, w), quarter(w)), 'on-time-streak').earned), g === '6th' ? [false, true, true] : [false, false, true], `${g}: shortened first week`)
  const late = student('6th'); late.objectives[3] = { ...typing(4, null) }; assert.deepEqual([one(perm(late), 'quarter-complete').earned, one(perm(late), 'quarter-complete').closed], [false, true])
  late.objectives[3] = { ...typing(4, 'complete'), verifiedOn: WEEKS[5][0] }; assert.equal(one(perm(late), 'quarter-complete').earned, true, 'finished later still counts, like late Bell Work')
  // The full week in grade 6 is the typing AND every lesson check of the same week, as the student reads it.
  const skips = student('6th', 1); for (const c of skips.checks) { c.answered = false; c.correct = 0 }
  assert.equal(one(perm(skips), 'full-week').earned, false); skips.checks[4].answered = true; assert.equal(one(perm(skips), 'full-week').earned, true)
})

test('grade 6 does not collect the typing badges on the same day', () => {
  const day = (id: string) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(w => one(perm(student('6th', 0, w), quarter(w)), id).earned)
  assert.deepEqual(['first-signal', 'on-time-streak', 'home-row-hero', 'keyboard-gladiator', 'quarter-complete'].map(day), [1, 2, 3, 6, 10])
})

test('a goal that can no longer be reached this quarter says so instead of showing a hopeless bar', () => {
  const e = student('8th', 3, 5), p = () => perm(e, quarter(5))
  assert.deepEqual([one(p(), 'quarter-complete').closed, one(p(), 'world-complete').closed], [false, false])
  e.bell[0].answer = null; assert.deepEqual([one(p(), 'quarter-complete').closed, one(p(), 'world-complete').closed], [true, false], 'the next world is a new chance')
  e.marks[e.bell[0].date] = 'excused'; assert.equal(one(p(), 'quarter-complete').closed, false, 'an excused day closes nothing')
  const late = student('8th'); late.bell[4].answer = 'late'; assert.equal(one(perm(late), 'quarter-complete').earned, true, 'late Bell Work completes the day')
})

test('a held answer does not fill a week, a technical problem does not break one', () => {
  const full = (change: (b: Evidence['bell'][number]) => void) => { const e = student('7th', 3, 1); change(e.bell[2]); return one(perm(e, quarter(1)), 'full-week').earned }
  assert.equal(full(() => {}), true); assert.equal(full(b => { b.held = true }), false, 'open flag or approved zero')
  assert.equal(full(b => { b.answer = null }), false); assert.equal(full(b => { b.answer = null; b.technical = true }), true, 'the iPad failed, not the student')
})

test('a week that is not over is never judged', () => {
  const q: Quarter = { ...quarter(1), through: WEEKS[0][2] }
  for (const g of GRADES) { const e = student(g, 3, 1); assert.equal(weeks(e, q)[0].finished, false); assert.equal(one(quart(e, q), 'steady-week').earned, false) }
  const six = student('6th', 0, 1); six.objectives[0].status = null; assert.equal(duties(six, q).length, 0, 'weekly typing is not missing on Thursday')
})

test('a student nobody marked absent but who left no trace all week is treated as away', () => {
  for (const g of GRADES) {
    const e = student(g); mark(e, 6, 'present'); for (const d of WEEKS[5]) delete e.marks[d]
    assert.equal(weeks(e, quarter())[5].away, true, g); e.marks[WEEKS[5][0]] = 'present'; assert.equal(weeks(e, quarter())[5].away, false, 'marked present: the missing work counts')
  }
})

test('closures and shortened quarters: goals follow the class days that exist', () => {
  const closed = WEEKS.map((w, i) => (i === 4 ? w.slice(0, 1) : w)).filter((_, i) => i !== 3), e = student('8th', 2, closed.length, 3, closed), q = quarter(closed.length, closed)
  assert.equal(got(quart(e, q)).length, 12, 'one week closed, one with a single day')
  const short = WEEKS.slice(0, 5), s = student('6th', 3, 5, 3, short); s.xp = 330; s.finds = 4; s.bosses[2].defeatedOn = null
  const list = quart(s, quarter(5, short)); assert.equal(one(list, 'clean-sweep').earned, false); assert.equal(got(list).length, 11)
  assert.deepEqual([one(list, 'fresh-finds').target, one(list, 'express-elevator').target], [4, 7])
  const two = WEEKS.slice(0, 2), x = student('7th', 3, 2, 3, two); assert.equal(one(quart(x, quarter(2, two)), 'clean-sweep').target, 1, 'two weeks are one world with one boss')
})

test('joining late lowers the goals and older bosses are not required', () => {
  const e = student('7th'); e.joined = WEEKS[4][0]
  e.bell = e.bell.filter(b => b.date >= e.joined); e.checks = e.checks.filter(c => c.date >= e.joined); e.xp = 430; e.finds = 5
  const list = quart(e); assert.equal(got(list).length, 12); assert.equal(one(list, 'clean-sweep').target, 2); assert.equal(one(list, 'express-elevator').target, 8)
  // Even if an old list still names the student for earlier days, that work is not owed.
  e.checks.unshift({ date: WEEKS[0][0], answered: false, correct: 0, questions: 3 }); e.bell.unshift({ date: WEEKS[0][0], required: true, answer: null, held: false, technical: false, makeup: false })
  assert.equal(weeks(e, quarter())[0].due, 0); assert.ok(duties(e, quarter()).every(d => d.date >= e.joined))
  const six = student('6th'); six.joined = WEEKS[4][0]; for (const o of six.objectives) if (o.week < 5) { o.status = null; o.verifiedOn = null }
  assert.equal(one(perm(six), 'quarter-complete').earned, true, 'typing of the weeks before joining is not owed')
})

test('an activity the grade does not offer is never a miss', () => {
  for (const id of ['keyboard-gladiator', 'home-row-hero', 'mini-challenge-master']) assert.deepEqual([one(perm(student('7th')), id).offered, one(perm(student('7th')), id).earned], [false, false])
  const none = student('8th'); none.bosses = []; const q = quart(none)
  assert.deepEqual([one(q, 'first-boss-down').offered, one(q, 'clean-sweep').offered, got(q).length], [false, false, 10])
  const nothing = blank('6th'); for (const d of quarter().days) nothing.marks[d.date] = 'present'
  assert.ok(weeks(nothing, quarter()).every(w => !w.away && w.due === 0 && !isSteady(w)), 'weeks without any work are neutral')
})

test('catching up after an absence: a makeup in grades 7 and 8, that week\'s typing in grade 6', () => {
  const day = WEEKS[1][2], e = student('8th'), b = e.bell.find(x => x.date === day)!, done = (x: Evidence) => one(perm(x), 'makeup-recovery').earned
  b.answer = 'makeup submitted'; b.makeup = true
  assert.equal(done(e), false, 'late work without an absence is not a recovery'); e.marks[day] = 'absent'; assert.equal(done(e), true)
  delete e.marks[day]; b.technical = true; assert.equal(done(e), true, 'a technical problem also counts'); b.held = true; assert.equal(done(e), false)
  const six = student('6th'); assert.equal(done(six), false); six.marks[day] = 'absent'; assert.equal(done(six), true)
  six.objectives[1].verifiedOn = WEEKS[1][0]; assert.equal(done(six), false, 'finished before the absence'); six.objectives[1].status = null; assert.equal(done(six), false)
})

test('typing and mini-challenge badges come from verified objectives, excused ones are left out', () => {
  const e = blank('6th'), p = () => perm(e)
  e.objectives = [typing(1, 'complete'), typing(2, null)]; e.lifetime.typing = 1; assert.deepEqual([one(p(), 'keyboard-gladiator').earned, one(p(), 'home-row-hero').target, one(p(), 'home-row-hero').earned], [false, 2, false]); assert.equal(one(perm(e, quarter(3)), 'home-row-hero').target, 3, 'smaller only when the quarter is over')
  e.objectives[1] = typing(2, 'excused'); assert.equal(one(p(), 'home-row-hero').offered, false); e.objectives[1] = typing(2, 'complete'); assert.equal(one(p(), 'home-row-hero').earned, true)
  e.lifetime.typing = 6; assert.equal(one(p(), 'keyboard-gladiator').earned, true, 'six weeks, over several quarters')
  const mini = (status: 'complete' | 'excused' | null, optional = false) => ({ week: 3, category: 'Mini-challenge', optional, status, verifiedOn: null })
  e.objectives = [mini('complete'), mini(null)]; assert.equal(one(p(), 'mini-challenge-master').earned, false)
  e.objectives = [mini('complete'), mini('complete'), mini('excused'), mini(null, true)]; assert.equal(one(p(), 'mini-challenge-master').earned, true)
  assert.equal(one(perm(e, quarter(9)), 'mini-challenge-master').earned, false, 'not before the quarter is over')
  e.objectives = [{ ...mini('complete'), week: 4 }, { ...mini('complete'), week: 9 }]; assert.equal(one(p(), 'mini-challenge-master').earned, true, 'two in different weeks, as in the lesson plan of grade 7')
  e.objectives.pop(); assert.equal(one(p(), 'mini-challenge-master').offered, false, 'a single one is not a badge')
})

test('three different days are needed for the two repeated recognitions', () => {
  const e = blank('8th'), add = (date: string) => e.reasons.push({ reason: 'Helping a classmate', date }), p = () => one(perm(e), 'helpful-crawler')
  add(WEEKS[0][0]); add(WEEKS[0][0]); add(WEEKS[0][0]); add(WEEKS[0][1])
  assert.deepEqual([p().have, p().earned], [2, false]); add(WEEKS[0][2]); assert.equal(p().earned, true); assert.equal(one(perm(e), 'focused-like-a-laser').have, 0)
})

test('the worlds of a class can follow its own boss days', () => {
  const e = student('8th'); for (const b of e.bell) if (WEEKS[2].includes(b.date)) b.answer = null
  const q = (worlds?: number[][]) => one(perm(e, { ...quarter(3), worlds }), 'world-complete').earned
  assert.equal(q([[1, 2, 3], [4, 5, 6], [7, 8, 9, 10]]), false, 'week 3 belongs to the first world'); assert.equal(q([[1, 2], [3, 4, 5, 6], [7, 8, 9, 10]]), true, 'grade 8 finishes Boot Sector in week 2')
})

test('a chapter starts only at a quarter that began after the approval', () => {
  const now = { id: 'a', createdAt: '2027-01-05T06:00:00.000Z' }, next = { id: 'b', createdAt: '2027-03-11T06:00:00.000Z' }, later = { id: 'c', createdAt: '2027-06-01T06:00:00.000Z' }
  const approval = { approvedAt: '2027-02-01T12:00:00.000Z', seasonId: null }
  assert.deepEqual([chapterState(null, now), chapterState(null, next)], ['off', 'off'], 'a deployment alone starts nothing')
  assert.equal(chapterState(approval, now), 'off', 'never the running quarter'); assert.equal(chapterState(approval, next), 'bind')
  const bound = { ...approval, seasonId: 'b' }; assert.deepEqual([now, next, later].map(s => chapterState(bound, s)), ['off', 'active', 'off'], 'and only that one quarter')
})
