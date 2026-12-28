// Automatic achievements: the rules alone, without a database. All students are fictional.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ACHIEVEMENTS } from '../src/lib/content/achievements.ts'
import { BELL_ACHIEVEMENTS } from '../src/lib/bell-work/recognition.ts'
import { DEFAULT_CONFIG, normalizeConfig } from '../src/lib/game/config.ts'
import { duties, GOALS, INACTIVE, isSteady, permanentProgress, PERMANENT, QUARTERLY, quarterlyId, quarterlyKey, quarterlyProgress, settled, startsWith, steadyTargets, weeks, type Evidence, type Grade, type Mark, type Plan, type Progress, type Quarter } from '../src/lib/achievements/rules.ts'
import { ACTIVE_QUARTER_BADGES, badgeByKey, KIND_LABEL, PERMANENT_BADGES, QUARTER_BADGES, quarterLabel, quarterRows, SWITCHES } from '../src/lib/achievements/texts.ts'
import { isOn, managed, normalizeAchievements, OFF } from '../src/lib/achievements/settings.ts'
import { isBlankAnswer } from '../src/lib/achievements/evidence.ts'
import { typingWeeks } from '../src/lib/achievements/typing.ts'
import { WEEKS } from './helpers-achievements.ts'

const plan: Plan = { levels: DEFAULT_CONFIG.levelThresholds }, GRADES: Grade[] = ['6th', '7th', '8th'], LAST = WEEKS.length
const quarter = (lastWeek = LAST, of = WEEKS): Quarter => ({ id: 'abcdef01-0000-4000-8000-000000000000', days: of.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: of[lastWeek - 1].at(-1)! })
const blank = (grade: Grade): Evidence => ({ grade, joined: '2026-09-01', onboarding: null, reasons: [], marks: {}, seen: [], bell: [], checks: [], challenges: [], typing: [], lifetime: { bellAnswers: 0, bellOnTime: 0, typing: 0 }, finds: 0, xp: 0 })
const typed = (week: number, status: 'complete' | 'missed' | 'excused' = 'complete', of = WEEKS) => ({ week, status, confirmedOn: of[week - 1].at(-1)! })
const answer = (date: string): Evidence['bell'][number] => ({ date, required: true, answer: 'on time', flagged: false, zero: false, technical: false, makeup: false })
/** A student who does everything on every day of the given weeks. */
function student(grade: Grade, perWeek = 3, until = LAST, correct = 3, of = WEEKS): Evidence {
  const e = blank(grade)
  for (const [i, w] of of.slice(0, until).entries()) {
    if (!w.length) continue
    if (grade !== '6th') for (const date of w) e.bell.push(answer(date))
    else e.typing.push(typed(i + 1, 'complete', of))
    for (const date of w.slice(0, perWeek)) e.checks.push({ date, answered: true, correct, questions: 3 })
  }
  e.lifetime = { bellAnswers: e.bell.length, bellOnTime: e.bell.length, typing: e.typing.length }
  e.finds = 9; e.xp = 700
  return e
}
/** Away for a whole week: the work of those days was not done. */
const away = (e: Evidence, week: number, m: Mark, of = WEEKS) => {
  for (const d of of[week - 1]) e.marks[d] = m
  for (const b of e.bell) if (of[week - 1].includes(b.date)) b.answer = null
  for (const c of e.checks) if (of[week - 1].includes(c.date)) { c.answered = false; c.correct = 0 }
  for (const t of e.typing) if (t.week === week) t.status = 'missed'
  return e
}
const short = (id: string) => quarterlyKey(id) ?? id
const got = (list: Progress[]) => list.filter(p => p.earned).map(p => short(p.id))
const one = (list: Progress[], key: string) => list.find(p => p.id.endsWith(key))!
const perm = (e: Evidence, q = quarter()) => permanentProgress(e, q), quart = (e: Evidence, q = quarter()) => quarterlyProgress(e, q, plan)
const both = (e: Evidence, q = quarter()) => [...perm(e, q), ...quart(e, q)]

// ---------------------------------------------------------------- inventory and texts
test('inventory: 13 permanent and 12 quarterly badges; the two boss badges are written down but have no rule and no switch', () => {
  for (const g of GRADES) {
    assert.deepEqual(perm(blank(g)).map(p => p.id), [...PERMANENT])
    assert.deepEqual(quart(blank(g)).map(p => quarterlyKey(p.id)), [...QUARTERLY], 'the same badges in every grade')
  }
  assert.equal(PERMANENT.length, 13); assert.deepEqual(QUARTER_BADGES.map(b => b.key), [...QUARTERLY, ...INACTIVE])
  assert.deepEqual(QUARTER_BADGES.filter(b => !b.active).map(b => [b.key, b.title?.name ?? null]), [['first-boss-down', null], ['clean-sweep', 'Boss Cleanup Crew']])
  assert.deepEqual([...SWITCHES], [...PERMANENT, ...QUARTERLY]); for (const k of INACTIVE) assert.ok(!SWITCHES.includes(k))
  assert.deepEqual(QUARTER_BADGES.flatMap(b => b.title?.name ?? []).sort(), ['Boss Cleanup Crew', 'Certified Diagnostician', 'Keeper of Good Answers', 'The Dependable One'], 'the four approved titles')
})

test('the thirteen keep their names, rarity and colors, and none of them has a reward', () => {
  assert.deepEqual(PERMANENT_BADGES.map(b => b.key), [...PERMANENT])
  for (const b of PERMANENT_BADGES) {
    const now = [...ACHIEVEMENTS, ...BELL_ACHIEVEMENTS].find(a => a.id === b.key)!
    assert.deepEqual([b.name, b.rarity, b.color], [now.name, now.rarity, now.color], b.key); assert.equal((now as { reward?: string }).reward ?? null, null, b.key)
  }
})

test('texts and identifiers fit the content rules; grade 6 never reads about Bell Work; nobody reads about grades or approval', () => {
  const season = { id: '12345678-1111-4111-8111-111111111111', name: 'Quarter 4: A Fictional Name That Is Long', startsOn: '2027-03-11' }, rows = quarterRows(season)
  assert.equal(rows.length, 10); assert.equal(rows.filter(r => r.title).length, 3)
  for (const r of rows) {
    assert.match(r.id, /^[a-z0-9][a-z0-9-]{1,63}$/); assert.equal(r.id, quarterlyId(season.id, r.badge.key)); assert.equal(quarterlyKey(r.id), r.badge.key)
    assert.ok(r.badge.name.length <= 90 && r.condition.length <= 300, r.condition)
    if (r.title) { assert.match(r.title.id, /^title-ch-/); assert.ok(r.title.name.endsWith('· Quarter 4 2026–27') && r.title.name.length <= 90, r.title.name) }
  }
  for (const b of [...PERMANENT_BADGES, ...QUARTER_BADGES]) for (const g of GRADES) {
    assert.ok(KIND_LABEL[b.kind]); assert.ok(b.source.length <= 160)
    for (const text of [...[1, 2, 5, 8, 12, 20].map(n => b.requirement(g, n)), b.done(g), b.announce(g)]) {
      assert.ok(text.length <= 300, `${b.key} ${text.length}`); assert.doesNotMatch(text, /[<>]|undefined|NaN|approved|credit|graded/i, b.key)
      if (g === '6th') assert.doesNotMatch(text, /Bell Work|doors opened/, b.key); else if (!/keyboard|home-row/.test(b.key)) assert.doesNotMatch(text, /typing/i, b.key)
    }
  }
  assert.deepEqual([quarterLabel('Quarter 3: Long name', '2027-01-05'), quarterLabel('Quarter 1', '2026-08-06'), quarterLabel('Fictional', null)], ['Quarter 3 2026–27', 'Quarter 1 2026–27', 'Fictional'])
})

test('a badge says whether it shows taking part or knowledge, and only correct answers count as knowledge', () => {
  assert.deepEqual(QUARTER_BADGES.filter(b => b.kind === 'showing what you know').map(b => b.key), ['good-answer', 'well-informed'])
  assert.ok(PERMANENT_BADGES.every(b => ['taking part', 'recognized by your teacher'].includes(b.kind)))
  for (const g of GRADES) { // everything wrong, but always there: every badge about taking part, none about knowledge
    const e = student(g, 3, LAST, 0), list = got(quart(e)); assert.ok(!list.includes('good-answer') && !list.includes('well-informed'), g)
    assert.ok(['systems-check', 'signal-strength', 'full-diagnostics', 'steady-quarter'].every(k => list.includes(k)), g)
  }
})

test('the number in a requirement is the number of its bar, for every open badge and grade', () => {
  for (const g of GRADES) for (const w of [1, 4, LAST]) for (const p of both(student(g, 1, Math.min(w, 2)), quarter(w))) {
    const b = badgeByKey.get(short(p.id))!, text = b.requirement(g, p.target), numbers = [...text.matchAll(/\d+/g)].map(m => Number(m[0]))
    if (p.of !== undefined || p.earned || !p.offered || !numbers.length) continue // decided at the end: the text names the share, the page the numbers
    if (/world-complete|quarter-complete|mini-challenge|full-week/.test(p.id)) assert.ok(p.target >= numbers[0], `${p.id}: ${text} / ${p.target}`)
    else assert.ok(numbers.includes(p.target) || (p.target === 1 && /first|one|once/i.test(text)), `${g} ${p.id}: ${text} / ${p.target}`)
  }
})

// ---------------------------------------------------------------- opportunities
test('nobody starts with a badge, and a bar is full exactly when the badge is earned', () => {
  for (const g of GRADES) for (const until of [1, 5, LAST]) {
    const none = both(blank(g), quarter(until)); assert.deepEqual(got(none), []); assert.ok(none.every(p => p.have === 0 && !p.proof), g)
    for (const p of both(student(g, 3, until), quarter(until))) {
      assert.ok(p.have <= Math.max(p.target, p.of ?? 0), p.id); assert.ok(p.target >= 1, p.id); assert.equal(!!p.proof, p.earned, p.id)
      if (p.of !== undefined) assert.equal(p.earned, until === LAST, p.id); else assert.equal(p.earned, p.offered && p.have === p.target, `${g} ${until} ${p.id}`)
    }
  }
})

test('zero opportunities award nothing: an empty quarter, a quarter without days, a student who was never there', () => {
  for (const g of GRADES) {
    const here = blank(g); for (const d of quarter().days) here.marks[d.date] = 'present'
    const gone = blank(g); for (const d of quarter().days) gone.marks[d.date] = 'absent'
    const late = blank(g); late.joined = '2027-06-01'
    for (const e of [here, gone, late, { ...late, xp: 9999, finds: 50 }]) for (const q of [quarter(), { ...quarter(), final: true }, { ...quarter(), days: [] }]) assert.deepEqual(got(both(e, q)), [], g)
    assert.ok(weeks(here, { ...quarter(), final: true }).every(w => !w.away && w.due === 0 && !isSteady(w)), 'weeks without any work are neither steady nor missed')
  }
})

test('a quarter without dates is never "over": what is decided at the end stays undecided, however much was done', () => {
  for (const g of GRADES) {
    const e: Evidence = { ...student(g), challenges: [1, 3, 5].map(week => ({ week, status: 'complete' as const, held: true })) }, none: Quarter = { ...quarter(), days: [] }
    const earned = [...permanentProgress(e, none), ...quarterlyProgress(e, none, plan)].filter(p => p.earned).map(p => p.id)
    for (const end of ['ach-mini-challenge-master', 'ach-bell-quarter-complete', quarterlyId(none.id, 'full-diagnostics'), quarterlyId(none.id, 'well-informed')]) assert.ok(!earned.includes(end), `${g}: ${end}`)
  }
})
test('every badge has its own minimum of real opportunities', () => {
  // Lesson checks held in the whole quarter → badges that can be earned from them by a perfect student.
  const checks = (n: number) => { const e = student('8th', 3); e.checks = e.checks.filter((_, i) => i % 3 === 0).slice(0, n); return quart(e) }
  const list = (n: number) => got(checks(n)).filter(k => /systems|signal|diagnostics|answer|informed/.test(k))
  assert.deepEqual([0, 1, 2, 3, 4].map(list), [[], ['systems-check'], ['systems-check'], ['systems-check', 'signal-strength'], ['systems-check', 'signal-strength', 'full-diagnostics', 'good-answer', 'well-informed']])
  assert.deepEqual(checks(2).filter(p => !p.offered).map(p => short(p.id)), ['signal-strength', 'full-diagnostics', 'good-answer', 'well-informed'], 'too few is "not part of this quarter", never a miss')
  assert.ok(quart(student('8th', 0, 2), quarter(2)).filter(p => /check|signal|answer/.test(p.id)).every(p => p.offered), 'nothing is called "not part of this quarter" before it is over')
  // Weeks with class work → steady badges.
  const weeksOf = (n: number, g: Grade) => { const e = student(g); e.bell = e.bell.filter(b => WEEKS.slice(0, n).flat().includes(b.date)); e.checks = e.checks.filter(c => WEEKS.slice(0, n).flat().includes(c.date)); e.typing = WEEKS.map((_, i) => typed(i + 1, i < n ? 'complete' : 'excused')); return got(quart(e)).filter(k => k.startsWith('steady')) }
  for (const g of GRADES) assert.deepEqual([0, 1, 2, 3, 4].map(n => weeksOf(n, g)), [[], ['steady-week'], ['steady-week', 'steady-stride'], ['steady-week', 'steady-stride'], ['steady-week', 'steady-stride', 'steady-quarter']], g)
  // Weeks a student was enrolled → collecting and leveling.
  const e = student('7th'); e.joined = WEEKS[LAST - 1][0]; assert.deepEqual(['fresh-finds', 'express-elevator'].map(k => [one(quart(e), k).offered, one(quart(e), k).earned]), [[false, false], [false, false]])
})

test('a student who takes part all quarter earns all ten in every grade, with any normal number of lesson checks', () => {
  for (const g of GRADES) for (const n of [1, 2, 3, 5]) assert.equal(got(quart(student(g, n))).length, 10, `${g} with ${n} a week`)
})

// ---------------------------------------------------------------- goals
test('Steady Quarter: 8 of 10 weeks in grades 7 and 8, 7 of 10 in grade 6; fewer weeks ask for less', () => {
  for (const g of GRADES) {
    const goal = g === '6th' ? 7 : 8, e = student(g); assert.equal(one(quart(e, quarter(3)), 'steady-quarter').target, goal, g)
    const miss = (n: number) => { const x = student(g); for (let w = 1; w <= n; w++) { for (const b of x.bell) if (WEEKS[w - 1].includes(b.date)) b.answer = null; for (const t of x.typing) if (t.week === w) t.status = 'missed'; for (const d of WEEKS[w - 1]) x.marks[d] = 'present' } return one(quart(x), 'steady-quarter').earned }
    assert.deepEqual([miss(LAST - goal), miss(LAST - goal + 1)], [true, false], `${g}: ${goal} steady weeks are enough, ${goal - 1} are not`)
  }
  assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 9, 10, 11].map(n => steadyTargets(n, '8th')), [[2, 3], [2, 3], [2, 3], [2, 3], [2, 4], [3, 5], [3, 6], [3, 7], [3, 8], [3, 8]])
  assert.deepEqual([4, 5, 7, 8, 9, 10, 11].map(n => steadyTargets(n, '6th')[1]), [3, 3, 4, 5, 6, 7, 7])
  for (const g of GRADES) for (let n = 4; n <= 12; n++) { const [s, q] = steadyTargets(n, g); assert.ok(q > s && q <= n, 'always more than Steady Stride and never more than possible') }
})

test('goals: the stated number, or at the end a share of what was really held; they never rise', () => {
  assert.deepEqual([40, 7, 5, 4, 3].map(n => settled(5, .75, n, true)), [5, 5, 4, 3, 3]); assert.equal(settled(5, .75, 1, false), 5)
  for (const g of GRADES) for (const gone of [[], [4, 5], [1], [10]]) for (const held of [1, 2, 3]) {
    let before = Infinity
    for (let w = 1; w <= LAST; w++) {
      const e = student(g, held, w); for (const a of gone) if (a <= w) away(e, a, 'excused')
      const t = quart(e, quarter(w)).filter(p => p.of === undefined).concat(perm(e, quarter(w)).filter(p => p.id === 'ach-home-row-hero')).reduce((n, p) => n + p.target, 0); assert.ok(t <= before, `${g} week ${w}, away ${gone}, ${held} held: ${t} after ${before}`); before = t
    }
  }
})

test('badges about the whole quarter are decided on the last class day, and only by checks held while the student was in class', () => {
  const e = student('8th', 2), key = 'full-diagnostics', total = e.checks.length, open = one(quart(e, quarter(LAST - 1)), key)
  assert.deepEqual([open.earned, open.offered, open.of! < total], [false, true, true]); assert.equal(one(quart(e), key).earned, true)
  const missed = Math.floor(total / 10), miss = (i: number) => { e.checks[i].answered = false; e.checks[i].correct = 0 }
  for (let i = 0; i < missed; i++) miss(i)
  const p = one(quart(e), key); assert.deepEqual([p.earned, p.of, p.target, p.have], [true, total, total - missed, total - missed], 'one in ten may be missed, and the page shows exactly that number')
  miss(missed); assert.equal(one(quart(e), key).earned, false); for (const c of [e.checks[0], e.checks[missed]]) e.marks[c.date] = 'absent'; assert.equal(one(quart(e), key).earned, true, 'an absence is not a miss')
  const few = student('8th', 1, 5); few.checks[2].answered = false; assert.equal(one(quart(few), key).earned, true, 'five held: one miss is always fine'); few.checks[3].answered = false; assert.equal(one(quart(few), key).earned, false)
  const right = student('7th', 2, LAST, 2); assert.equal(one(quart(right), 'well-informed').earned, false, 'two of three is less than three of four')
  right.checks.forEach((c, i) => { if (i % 3 === 0) c.correct = 3 }); assert.equal(one(quart(right), 'well-informed').earned, true)
})

// ---------------------------------------------------------------- absences, excused work, late enrollment
for (const m of ['absent', 'excused'] as Mark[]) test(`two weeks ${m}: no badge is lost and nothing has to be caught up`, () => {
  for (const g of GRADES) {
    const e = away(away(student(g), 4, m), 5, m); assert.equal(got(quart(e)).length, 10, g)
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

test('a full week needs at least two Bell Work days, and the bar says so', () => {
  const e = student('7th', 0, 1), q = quarter(1); for (const d of WEEKS[0].slice(1)) { e.marks[d] = 'excused'; e.bell.find(b => b.date === d)!.answer = null }
  assert.deepEqual([weeks(e, q)[0].due, one(perm(e, q), 'full-week').have, one(perm(e, q), 'full-week').target, one(perm(e, q), 'full-week').earned], [1, 1, 2, false], 'one single day is not a week')
})

test('a student nobody marked absent but who left no trace all week is treated as away, but never as complete', () => {
  for (const g of GRADES) {
    const e = student(g); away(e, 6, 'present'); for (const d of WEEKS[5]) delete e.marks[d]
    const w = weeks(e, quarter())[5]; assert.deepEqual([w.away, w.silent], [true, true], g)
    const p = one(perm(e), 'quarter-complete'); assert.deepEqual([p.earned, p.closed, p.waiting], [false, false, 1], `${g}: the records do not say it, so it waits for the teacher`)
    e.marks[WEEKS[5][0]] = 'present'; assert.equal(weeks(e, quarter())[5].away, false, 'marked present: the missing work counts'); assert.equal(one(perm(e), 'quarter-complete').closed, true)
    for (const d of WEEKS[5]) e.marks[d] = 'absent'; assert.equal(one(perm(e), 'quarter-complete').earned, true, 'marked absent: nothing is held against the student')
    for (const d of WEEKS[5]) delete e.marks[d]; e.seen = [WEEKS[5][2]]; assert.equal(weeks(e, quarter())[5].away, false, 'any trace in class counts as being there')
  }
})

test('joining late lowers the goals, and work from before is never owed', () => {
  const e = student('7th'); e.joined = WEEKS[4][0]
  e.bell = e.bell.filter(b => b.date >= e.joined); e.checks = e.checks.filter(c => c.date >= e.joined); e.xp = 430; e.finds = 5
  const list = quart(e); assert.equal(got(list).length, 10); assert.equal(one(list, 'express-elevator').target, 8); assert.equal(one(list, 'steady-quarter').target, 4)
  e.checks.unshift({ date: WEEKS[0][0], answered: false, correct: 0, questions: 3 }); e.bell.unshift({ ...answer(WEEKS[0][0]), answer: null })
  assert.equal(weeks(e, quarter())[0].due, 0); assert.ok(duties(e, quarter()).every(d => d.date >= e.joined))
  const six = student('6th'); six.joined = WEEKS[4][0]; six.typing = six.typing.filter(t => t.week >= 5)
  assert.equal(one(perm(six), 'quarter-complete').earned, true, 'typing of the weeks before joining is not owed')
  const mini = student('8th'); mini.joined = WEEKS[4][0]; mini.challenges = [{ week: 2, status: null, held: true }, ...[6, 9].map(week => ({ week, status: 'complete' as const, held: true }))]
  assert.equal(one(perm(mini), 'mini-challenge-master').earned, true, 'a mini-challenge from before joining is not owed either')
  for (const g of GRADES) { const x = student(g); x.joined = WEEKS[LAST - 1][0]; x.bell = x.bell.filter(b => b.date >= x.joined); x.checks = x.checks.filter(c => c.date >= x.joined); x.typing = x.typing.filter(t => t.week === LAST); assert.ok(!got(perm(x)).includes('ach-bell-quarter-complete'), `${g}: one week is not a quarter`) }
})

test('closures and shortened quarters: goals follow the class days that exist', () => {
  const closed = WEEKS.map((w, i) => (i === 4 ? w.slice(0, 1) : w)).filter((_, i) => i !== 3), e = student('8th', 2, closed.length, 3, closed), q = quarter(closed.length, closed)
  assert.equal(got(quart(e, q)).length, 10, 'one week closed, one with a single day')
  const five = WEEKS.slice(0, 5)
  for (const g of GRADES) { const s = student(g, 3, 5, 3, five); s.xp = 330; s.finds = 4; const list = quart(s, quarter(5, five)); assert.equal(got(list).length, 10, g); assert.deepEqual(['fresh-finds', 'express-elevator', 'steady-quarter'].map(k => one(list, k).target), [4, 7, g === '6th' ? 3 : 4]) }
  const two = WEEKS.slice(0, 2), x = student('7th', 3, 2, 3, two), list = quart(x, quarter(2, two)); assert.equal(one(list, 'steady-quarter').offered, false, 'two weeks are not a quarter'); assert.equal(one(perm(x, quarter(2, two)), 'quarter-complete').earned, false)
})

// ---------------------------------------------------------------- Bell Work answers
test('blank answers are no answers: spaces, line breaks and invisible characters', () => {
  for (const t of ['', ' ', '\n\t ', '\u00a0', '\u200b\u200b', '\u2060 \ufeff', '\u3000', '\u2800', '\u00ad']) assert.equal(isBlankAnswer(t), true, JSON.stringify(t))
  for (const t of ['idk', '.', '7', ' é ', '👍', '\u200bhi']) assert.equal(isBlankAnswer(t), false, JSON.stringify(t))
  const e = student('8th', 0, 1); e.bell[0].answer = null; assert.equal(one(perm(e, quarter(1)), 'full-week').earned, false, 'the reader turns a blank answer into "no answer"')
})

test('an open review flag waits: it earns nothing and closes nothing; an approved zero is not a valid answer', () => {
  const list = (change: (b: Evidence['bell'][number]) => void) => { const e = student('7th', 3); change(e.bell[2]); return perm(e) }
  const state = (l: Progress[]) => [one(l, 'quarter-complete').earned, one(l, 'quarter-complete').closed, one(l, 'quarter-complete').waiting]
  assert.deepEqual(state(list(() => {})), [true, false, 0]); assert.deepEqual(state(list(b => { b.flagged = true })), [false, false, 1], 'waits for the teacher')
  assert.deepEqual(state(list(b => { b.zero = true })), [false, true, 0]); assert.deepEqual(state(list(b => { b.answer = null })), [false, true, 0])
  assert.deepEqual(state(list(b => { b.answer = null; b.technical = true })), [true, false, 0], 'the iPad failed, not the student')
  const e = student('7th', 0, 1); e.bell[0].flagged = true; assert.equal(isSteady(weeks(e, quarter(1))[0]), true, 'one waiting answer is fine for a steady week'); e.bell[1].flagged = true; assert.equal(isSteady(weeks(e, quarter(1))[0]), false)
})

test('Quarter Archive Sealed: every week, at least four, decided when the quarter is over, exactly as the text says', () => {
  for (const g of GRADES) {
    const text = badgeByKey.get('ach-bell-quarter-complete')!.requirement(g, 10); assert.match(text, /every|every week/i); assert.match(text, /At least 4 weeks have to count/); assert.match(text, /Decided when the quarter is over/); assert.doesNotMatch(text, /seven|7/)
    const p = (e: Evidence, q = quarter()) => one(perm(e, q), 'quarter-complete')
    assert.deepEqual([p(student(g)).have, p(student(g)).target, p(student(g)).earned], [LAST, LAST, true]); assert.deepEqual([p(student(g), quarter(LAST - 1)).earned, p(student(g), quarter(LAST - 1)).have], [false, LAST - 1], 'not one day early')
    const e = student(g); if (g === '6th') e.typing[3].status = 'missed'; else e.bell[15].answer = null
    assert.deepEqual([p(e).earned, p(e).closed], [false, true], 'one single missing week is not "every week"')
    const four = WEEKS.slice(0, 4), three = WEEKS.slice(0, 3)
    assert.deepEqual([p(student(g, 1, 4, 3, four), quarter(4, four)).earned, p(student(g, 1, 3, 3, three), quarter(3, three)).offered], [true, false])
  }
})

test('a goal that can no longer be reached this quarter says so instead of showing a hopeless bar', () => {
  const e = student('8th', 3, 5), p = () => perm(e, quarter(5))
  assert.deepEqual([one(p(), 'quarter-complete').closed, one(p(), 'world-complete').closed], [false, false])
  e.bell[0].answer = null; assert.deepEqual([one(p(), 'quarter-complete').closed, one(p(), 'world-complete').closed], [true, false], 'the next world is a new chance')
  e.marks[e.bell[0].date] = 'excused'; assert.equal(one(p(), 'quarter-complete').closed, false, 'an excused day closes nothing')
  const late = student('8th'); late.bell[4].answer = 'late'; assert.equal(one(perm(late), 'quarter-complete').earned, true, 'late Bell Work completes the day')
})

test('the worlds of a class can follow its own boss days, and one week alone is never a world', () => {
  const e = student('8th'); for (const b of e.bell) if (WEEKS[2].includes(b.date)) b.answer = null
  const q = (worlds?: number[][]) => one(perm(e, { ...quarter(3), worlds }), 'world-complete').earned
  assert.equal(q([[1, 2, 3], [4, 5, 6], [7, 8, 9, 10]]), false, 'week 3 belongs to the first world'); assert.equal(q([[1, 2], [3, 4, 5, 6], [7, 8, 9, 10]]), true)
  assert.equal(q([[1], [2, 3], [4, 5, 6, 7, 8, 9, 10]]), false, 'a world with one counting week does not count')
})

test('a week that is not over is never judged', () => {
  const q: Quarter = { ...quarter(1), through: WEEKS[0][2] }
  for (const g of GRADES) { const e = student(g, 3, 1); assert.equal(weeks(e, q)[0].finished, false); assert.equal(one(quart(e, q), 'steady-week').earned, false) }
  const six = blank('6th'); assert.equal(duties(six, q).length, 0, 'weekly typing is not missing on Thursday')
})

test('catching up after an absence: a makeup in grades 7 and 8, that week\'s typing in grade 6', () => {
  const day = WEEKS[1][2], e = student('8th'), b = e.bell.find(x => x.date === day)!, done = (x: Evidence) => one(perm(x), 'makeup-recovery').earned
  b.answer = 'makeup submitted'; b.makeup = true
  assert.equal(done(e), false, 'late work without an absence is not a recovery'); e.marks[day] = 'absent'; assert.equal(done(e), true)
  delete e.marks[day]; b.technical = true; assert.equal(done(e), true, 'a technical problem also counts'); b.flagged = true; assert.equal(done(e), false); b.flagged = false; b.zero = true; assert.equal(done(e), false)
  const six = student('6th'); assert.equal(done(six), false); six.marks[day] = 'absent'; assert.equal(done(six), true)
  six.typing[1].confirmedOn = WEEKS[1][0]; assert.equal(done(six), false, 'finished before the absence'); six.typing[1].status = 'missed'; assert.equal(done(six), false)
})

// ---------------------------------------------------------------- grade 6
test('grade 6: weekly typing decides steady weeks, lesson checks only support them', () => {
  const e = student('6th', 3, 1), q = quarter(1), steady = () => isSteady(weeks(e, q)[0])
  assert.equal(steady(), true); e.checks[0].answered = false; assert.equal(steady(), true, 'one missed check'); e.checks[1].answered = false; assert.equal(steady(), false)
  e.checks[0].answered = e.checks[1].answered = true; e.typing[0].status = 'missed'; assert.equal(steady(), false, 'typing not finished')
  e.typing[0].status = 'excused'; assert.equal(steady(), true, 'typing excused'); e.typing = []; assert.equal(steady(), false, 'not confirmed yet: waits')
  assert.equal(isSteady(weeks(e, { ...q, final: true })[0]), true, 'nobody confirmed it until the quarter was settled: it no longer counts for or against anyone')
  e.typing = [typed(1, 'missed')]; e.marks[WEEKS[0][0]] = 'absent'; assert.equal(steady(), false, 'one day away leaves time for the typing')
  for (const d of WEEKS[0].slice(0, 3)) e.marks[d] = 'absent'; assert.equal(weeks(e, q)[0].away, true); assert.equal(duties(e, q).filter(d => d.opening).length, 0, 'mostly away: the typing is not owed')
})

test('grade 6 earns the six opening badges with weekly typing, never with lesson checks or Bell Work', () => {
  const open = PERMANENT.slice(7, 12) as readonly string[], without = student('6th'); without.checks = []
  const mine = (e: Evidence) => got(perm(e)).filter(id => open.includes(id))
  assert.deepEqual(mine(without), [...open]); assert.deepEqual(mine(student('8th')), [...open])
  const only = student('6th'); only.typing = []; only.lifetime.typing = 0; assert.deepEqual(mine(only), [], 'lesson checks alone do not open them')
  only.bell = student('8th').bell; assert.deepEqual(mine(only), [], 'and Bell Work of another grade does not either')
  // Ten Bell Work answers are two normal weeks, and so are two weeks of typing.
  for (const g of GRADES) assert.deepEqual([1, 2, 3].map(w => one(perm(student(g, 1, w), quarter(w)), 'on-time-streak').earned), g === '6th' ? [false, true, true] : [false, false, true], `${g}: shortened first week`)
  // The full week in grade 6 is the typing AND every lesson check of the same week, as the student reads it.
  const skips = student('6th', 1); for (const c of skips.checks) { c.answered = false; c.correct = 0 }
  assert.equal(one(perm(skips), 'full-week').earned, false); skips.checks[4].answered = true; assert.equal(one(perm(skips), 'full-week').earned, true)
})

test('grade 6: a week nobody confirmed waits, a confirmed miss closes, a later correction opens it again', () => {
  const e = student('6th'), p = (q = quarter()) => { const x = one(perm(e, q), 'quarter-complete'); return [x.earned, x.closed, x.waiting] }
  const [gone] = e.typing.splice(3, 1); assert.deepEqual(p(), [false, false, 1]); assert.deepEqual(p({ ...quarter(), final: true }), [true, false, 0])
  e.typing.push({ ...gone, status: 'missed' }); assert.deepEqual(p(), [false, true, 0]); e.typing.at(-1)!.status = 'complete'; e.typing.at(-1)!.confirmedOn = WEEKS[5][0]; assert.deepEqual(p(), [true, false, 0], 'finished later still counts, like late Bell Work')
  assert.equal(duties(blank('7th'), quarter()).length, 0, 'grades 7 and 8 never wait for typing')
})

test('grade 6 does not collect the typing badges on the same day', () => {
  const day = (id: string) => WEEKS.findIndex((_, i) => one(perm(student('6th', 0, i + 1), quarter(i + 1)), id).earned) + 1
  assert.deepEqual(['first-signal', 'on-time-streak', 'home-row-hero', 'keyboard-gladiator', 'quarter-complete'].map(day), [1, 2, 3, 6, 10])
})

test('weekly typing asks for three minutes for each class day', () => {
  const q: Quarter = { ...quarter(3), today: WEEKS[2].at(-1)! }, e = new Map([['a', student('6th', 0, 0)], ['b', student('6th', 0, 0)], ['c', student('6th', 0, 0)]])
  for (const d of WEEKS[1].slice(0, 3)) e.get('b')!.marks[d] = 'absent'; e.get('c')!.joined = WEEKS[2][0]
  const list = typingWeeks(q, e); assert.deepEqual(list.map(w => [w.week, w.minutes, w.ready, w.confirmed]), [3, 2, 1].map(n => [n, 3 * WEEKS[n - 1].length, true, false]))
  assert.ok(new Set(WEEKS.map(w => w.length)).size > 1, 'the fictional quarter has shortened weeks'); assert.deepEqual(list[1].students, [{ id: 'a', away: false, status: 'complete' }, { id: 'b', away: true, status: 'excused' }], 'away most of the week is suggested as excused; not enrolled yet is not listed')
  assert.equal(typingWeeks({ ...q, today: WEEKS[2][0] }, e)[0].ready, false)
})

// ---------------------------------------------------------------- other permanent badges
test('an activity the grade does not offer is never a miss', () => {
  for (const id of ['keyboard-gladiator', 'home-row-hero', 'mini-challenge-master']) assert.deepEqual([one(perm(student('7th')), id).offered, one(perm(student('7th')), id).earned], [false, false])
})

test('weekly typing badges: six different weeks over any quarters, three in one quarter', () => {
  const e = blank('6th'), p = (q = quarter()) => perm(e, q); e.typing = [typed(1), ...WEEKS.slice(1).map((_, i) => typed(i + 2, 'excused'))]; e.lifetime.typing = 1
  assert.deepEqual([one(p(), 'keyboard-gladiator').earned, one(p(), 'home-row-hero').offered], [false, false], 'only one week was offered')
  e.typing[1].status = 'complete'; assert.deepEqual([one(p(), 'home-row-hero').target, one(p(), 'home-row-hero').earned], [2, true], 'two were offered and both are done'); assert.equal(one(p(quarter(3)), 'home-row-hero').target, 3, 'smaller only when the quarter is over')
  e.typing[2].status = 'missed'; assert.equal(one(p(), 'home-row-hero').earned, false, 'two of three'); e.lifetime.typing = 6; assert.equal(one(p(), 'keyboard-gladiator').earned, true)
})

test('mini-challenges: every required one that was really held, at least two, decided at the end', () => {
  const e = student('8th'), c = (week: number, status: 'complete' | 'excused' | null, held = true) => ({ week, status, held }), p = (q = quarter()) => one(perm(e, q), 'mini-challenge-master')
  e.challenges = [c(3, 'complete'), c(5, null)]; assert.equal(p().earned, false); e.challenges = [c(3, 'complete'), c(5, 'complete'), c(7, 'excused')]; assert.equal(p().earned, true); assert.equal(p(quarter(9)).earned, false, 'not before the quarter is over')
  e.challenges.push(c(8, null, false)); assert.equal(p().earned, false, 'one that nobody verified yet still waits'); assert.equal(p({ ...quarter(), final: true }).earned, true, 'and no longer counts when the quarter is settled')
  e.challenges = [c(3, 'complete')]; assert.equal(p().offered, false, 'a single one is not a badge'); e.challenges = [c(3, 'excused'), c(5, 'excused')]; assert.equal(p().earned, false)
  e.challenges = [c(3, 'complete'), c(5, 'complete'), c(6, null)]; away(e, 6, 'absent'); assert.equal(p().earned, true, 'a week away is not owed')
})

test('three different days are needed for the two repeated recognitions', () => {
  const e = blank('8th'), add = (date: string) => e.reasons.push({ reason: 'Helping a classmate', date }), p = () => one(perm(e), 'helpful-crawler')
  add(WEEKS[0][0]); add(WEEKS[0][0]); add(WEEKS[0][0]); add(WEEKS[0][1])
  assert.deepEqual([p().have, p().earned], [2, false]); add(WEEKS[0][2]); assert.equal(p().earned, true); assert.equal(one(perm(e), 'focused-like-a-laser').have, 0)
})

test('every earned badge explains itself in one short sentence', () => {
  for (const g of GRADES) {
    const e = student(g); e.onboarding = 'done'; e.reasons = [0, 1, 2].flatMap(i => ['Great question', 'Helping a classmate', 'Focused work'].map(reason => ({ reason, date: WEEKS[i][0] })))
    for (const p of both(e).filter(x => x.earned)) { assert.ok(p.proof!.length >= 12 && p.proof!.length <= 200, `${p.id}: ${p.proof}`); assert.doesNotMatch(p.proof!, /undefined|NaN|\d{4}-\d\d/, p.id); assert.match(p.proof!, /\.$/, p.id) }
    assert.match(one(both(e), 'helpful-crawler').proof!, /3 different days: Jan \d+, Jan \d+, Jan \d+/)
  }
})

// ---------------------------------------------------------------- settings and the quarter boundary
test('everything starts off, and damaged settings can only switch something off', () => {
  assert.deepEqual(DEFAULT_CONFIG.achievements, OFF); assert.equal(OFF.on, false); assert.deepEqual(OFF.badges, {})
  for (const raw of [undefined, null, 1, 'on', [], { on: 'true', badges: { 'ach-great-question': 1, toString: true } }, { on: 1, badges: ['ach-great-question'] }]) { const a = normalizeAchievements(raw); assert.equal(a.on, false); assert.ok(SWITCHES.every(k => !isOn(a, k))) }
  const a = normalizeAchievements({ on: true, badges: { 'ach-great-question': true, 'ach-helpful-crawler': false, 'first-boss-down': true, 'clean-sweep': true, unknown: true }, version: 3, opened: [{ id: 'nope', at: '2027-01-01' }] })
  assert.deepEqual(a.badges, { 'ach-great-question': true, 'ach-helpful-crawler': false }, 'boss badges cannot be switched on by any means'); assert.deepEqual(a.opened, [])
  assert.deepEqual([managed({ achievements: a }, 'ach-helpful-crawler'), managed({ achievements: a }, 'ach-bell-full-week')], [true, false]); assert.equal(isOn({ ...a, on: false }, 'ach-great-question'), false, 'the master switch rules')
  const cfg = normalizeConfig({ ...DEFAULT_CONFIG, achievements: a }); assert.deepEqual(cfg.achievements, a); assert.deepEqual(normalizeConfig(JSON.parse(JSON.stringify(cfg))), cfg)
})

test('the general settings page and other settings can never change the automatic achievements', () => {
  // The server action reads the session, so its merge line is checked in source, like the administrator gate in classroom-management.test.ts.
  const src = readFileSync(new URL('../src/app/actions/teacher.ts', import.meta.url), 'utf8'), start = src.indexOf('export async function saveConfigAction('), body = src.slice(start, src.indexOf('\nexport async function ', start + 1))
  assert.match(body, /select 1 from settings where id = 1 for update/); assert.match(body, /normalizeConfig\(\{ \.\.\.current, \.\.\.patch, achievements: current\.achievements,/)
  const kept = normalizeConfig({ ...DEFAULT_CONFIG, achievements: { ...OFF, on: true, badges: { [PERMANENT[0]]: true }, version: 4 } }).achievements
  assert.deepEqual([kept.on, kept.badges, kept.version], [true, { [PERMANENT[0]]: true }, 4])
  assert.equal(normalizeConfig({}).achievements.on, false)
})
test('quarterly badges start only with a quarter that begins after the approval', () => {
  const now = { createdAt: '2027-01-05T06:00:00.000Z', startsOn: '2027-01-05' }, next = { createdAt: '2027-03-11T06:00:00.000Z', startsOn: '2027-03-11' }, approval = { at: '2027-02-01T12:00:00.000Z' }
  assert.deepEqual([startsWith(null, now, '2027-02-01'), startsWith(null, next, '2027-02-01')], [false, false], 'a deployment alone starts nothing')
  assert.equal(startsWith(approval, now, '2027-02-01'), false, 'never the running quarter'); assert.equal(startsWith(approval, next, '2027-02-01'), true)
  assert.equal(startsWith(approval, { createdAt: '2027-01-20T06:00:00.000Z', startsOn: '2027-03-11' }, '2027-02-01'), true, 'prepared before, but not begun yet'); assert.equal(startsWith(approval, { createdAt: '2027-01-20T06:00:00.000Z', startsOn: '2027-02-01' }, '2027-02-01'), false, 'begins today: running')
})
