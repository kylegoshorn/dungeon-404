// SPRINT 1 PREPARATION · automatic awards against a real database (fictional data only).
// The awards are written by the application's own awardAchievement; the daily run around it is the prepared harness.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awardAchievement, awardXp, craft, revokeAchievement, setBossDefeated, setObjectiveStatus, undoXp } from '../../../src/lib/game/engine.ts'
import { launchFromBank, controlSet, submit } from '../../../src/lib/cfu/server.ts'
import { ALL_ON, openChapter, preview, quarterlyId, settleClass, type Switches } from './settle.ts'
import { readEvidence, readPlan, readQuarter, room } from './evidence.ts'
import { quarterlyProgress } from './rules.ts'
import { recordVictory } from '../progression/ledger.ts'
import { at, ours, WEEKS, world, type World } from './world.ts'

const W = (week: number, day = 0) => WEEKS[week - 1][day]
const end = (week: number) => WEEKS[week - 1].at(-1)!, LAST = end(WEEKS.length)
const approve = (w: World): Switches => ({ ...ALL_ON, chapter: { approvedAt: '2026-12-20T12:00:00.000Z', seasonId: w.season } })
const run = (w: World, through: string, sw: Switches = ALL_ON, season = w.season) => settleClass(w.db, w.room, season, through, sw)
const mine = async (w: World, i = 0) => ours(await w.earned(w.students[i]))
const count = async (w: World, sql: string, p: unknown[] = []) => (await w.db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n
const evidence = async (w: World, through: string, i = 0) => { const r = await room(w.db, w.room), q = await readQuarter(w.db, w.season, r, through); return { e: (await readEvidence(w.db, q, r)).get(w.students[i])!, q, plan: await readPlan(w.db) } }

test('switched off: no award, whatever the evidence says', async () => {
  const w = await world()
  try {
    await w.xp(w.students[0], 'Great question', W(1)); await w.db.query(`update students set prefs = prefs || '{"onboarding":"done"}' where user_id = $1`, [w.students[0]])
    assert.deepEqual(await run(w, end(1), { ...ALL_ON, on: false }), { awarded: 0 }); assert.deepEqual(await mine(w), [])
    await run(w, end(1), { ...ALL_ON, reasons: false }); assert.deepEqual(await mine(w), ['ach-tutorial-wasnt-optional'], 'each group has its own switch')
  } finally { await w.close() }
})

test('quick XP reasons: teacher-given only, three different days, undone ones never count', async () => {
  const w = await world()
  try {
    const [a, b, c] = w.students
    const first = await w.xp(a, 'Great question', W(1)); await w.db.tx(q => undoXp(q, first, w.teacher.id)); await run(w, end(1))
    assert.deepEqual(await mine(w), [], 'undone before the daily run: no award')
    await w.xp(a, 'Great question', W(2)); await run(w, end(2)); assert.deepEqual(await mine(w), ['ach-great-question'])
    for (const t of [0, 0, 1]) await w.xp(b, 'Focused work', W(1, t))
    await run(w, end(2)); assert.deepEqual(await mine(w, 1), [], 'two days, three taps'); await w.xp(b, 'Focused work', W(2, 3)); await run(w, end(2)); assert.deepEqual(await mine(w, 1), ['ach-focused-like-a-laser'])
    // Things a student could cause or that nobody approved: XP without a teacher, a student as the giver, a minus, another reason.
    await w.xp(c, 'Great question', W(1), null); await w.xp(c, 'Great question', W(1), b); await w.xp(c, 'Participation', W(1)); await w.xp(c, 'Great question', W(1), w.teacher.id, -5)
    await run(w, end(2)); assert.deepEqual(await mine(w, 2), [])
  } finally { await w.close() }
})

test('undo after the award: the badge stays, nothing is paid twice, the teacher can take it back for good', async () => {
  const w = await world()
  try {
    const [a] = w.students, e = await w.xp(a, 'Great question', W(1)); await run(w, end(1))
    await w.db.tx(q => undoXp(q, e, w.teacher.id)); await run(w, end(1)); assert.deepEqual(await mine(w), ['ach-great-question'])
    await w.db.tx(q => revokeAchievement(q, a, 'ach-great-question', w.teacher.id)); assert.deepEqual(await mine(w), [])
    await w.xp(a, 'Great question', W(3)); assert.equal((await run(w, end(3))).awarded, 0, 'taken back by the teacher: never awarded automatically again'); assert.deepEqual(await mine(w), [])
    await w.db.tx(q => awardAchievement(q, a, 'ach-great-question', w.teacher.id)); assert.deepEqual(await mine(w), ['ach-great-question'], 'by hand it is always possible')
  } finally { await w.close() }
})

test('Bell Work: submissions count without grades; flags and zeros hold an answer back; excused and absent days are neutral', async () => {
  const w = await world('8th', 4)
  try {
    const [a, b, c, d] = w.students
    for (const [i, day] of WEEKS[0].entries()) await w.bell(day, { [a]: { answer: 'on time' }, [b]: { answer: i ? 'on time' : null }, [c]: i ? { answer: 'on time' } : { attendance: 'absent' }, [d]: i ? { answer: 'late' } : { disposition: 'excused' } })
    await run(w, end(1))
    assert.deepEqual(await mine(w), ['ach-bell-first-signal', 'ach-bell-full-week'])
    assert.deepEqual(await mine(w, 1), ['ach-bell-first-signal'], 'one skipped day while present'); assert.deepEqual(await mine(w, 2), ['ach-bell-first-signal', 'ach-bell-full-week'], 'absent')
    assert.deepEqual(await mine(w, 3), ['ach-bell-first-signal', 'ach-bell-full-week'], 'excused, late answers still count for the week')
    assert.equal(await count(w, 'bell_evaluations'), 0, 'no grade was needed')
    // Week 2 finishes ten on-time answers for A. One answer is flagged: it counts only after the teacher resolves the flag.
    let last = ''; for (const day of WEEKS[1]) last = await w.bell(day, { [a]: { answer: 'on time' } })
    if (WEEKS[0].length + WEEKS[1].length > 10) throw Error('fixture')
    for (const day of WEEKS[2].slice(0, 10 - WEEKS[0].length - WEEKS[1].length)) last = await w.bell(day, { [a]: { answer: 'on time' } })
    await w.db.query("insert into bell_review_flags(session_id, student_id, category, source, created_by) values ($1,$2,'other','teacher',$3)", [last, a, w.teacher.id])
    await run(w, end(3)); assert.ok(!(await mine(w)).includes('ach-bell-on-time-streak'))
    await w.db.query('update bell_review_flags set resolved_at = now(), resolved_by = $1', [w.teacher.id]); await run(w, end(3)); assert.ok((await mine(w)).includes('ach-bell-on-time-streak'))
    assert.equal(await count(w, "announcements where kind = 'achievement' and student_id = $1 and payload->>'achievementId' like 'ach-bell-%' and is_public", [a]), 0, 'private only')
    assert.equal(await count(w, "announcements where kind = 'celebration' and classroom_id = $1", [w.room]), 0, 'nothing on the projector')
  } finally { await w.close() }
})

test('Bell Work: an approved zero holds an answer; a makeup after an absence earns the recovery badge', async () => {
  const w = await world('7th', 2)
  try {
    const [a, b] = w.students, s = await w.bell(W(1), { [a]: { answer: 'on time' }, [b]: { answer: 'makeup submitted', makeup: true, attendance: 'absent' } })
    const [p] = await w.db.query(`insert into grading_policies(policy_key, version, owner_id, name, config) values (gen_random_uuid(),1,$1,'Fictional','{}') returning id`, [w.teacher.id])
    await w.db.query(`insert into bell_evaluations(session_id, student_id, policy_id, points, max_points, source, approved_by) values ($1,$2,$3,0,2,'manual',$4)`, [s, a, p.id, w.teacher.id])
    await run(w, W(1)); assert.deepEqual(await mine(w), []); assert.deepEqual(await mine(w, 1), ['ach-bell-first-signal', 'ach-bell-makeup-recovery'])
    await w.db.query('update bell_evaluations set points = 1'); await run(w, W(1)); assert.deepEqual(await mine(w), ['ach-bell-first-signal'], 'corrected grade: the next run awards it')
  } finally { await w.close() }
})

test('grade 6: the same six badges through weekly typing, without Bell Work and without lesson checks', async () => {
  const w = await world('6th', 3)
  try {
    const [a, b, c] = w.students
    await w.typing(1, [a, b, c]); await w.typing(2, [a, c]); await w.typing(3, [a, b, c]); await w.attend(W(2, 1), { [b]: 'present', [c]: 'absent' })
    await run(w, end(1)); assert.deepEqual(await mine(w), ['ach-bell-first-signal', 'ach-bell-full-week'])
    await run(w, end(2)); assert.ok((await mine(w)).includes('ach-bell-on-time-streak')); assert.ok(!(await mine(w, 1)).includes('ach-bell-on-time-streak'))
    await run(w, end(3)); assert.ok((await mine(w)).includes('ach-bell-world-complete') && (await mine(w)).includes('ach-home-row-hero')); assert.ok(!(await mine(w, 1)).includes('ach-bell-world-complete'), 'typing of week 2 is open')
    assert.ok((await mine(w, 2)).includes('ach-bell-world-complete') && (await mine(w, 2)).includes('ach-bell-makeup-recovery'), 'absent on one day, typing still finished')
    // The teacher corrects week 2 afterwards: the next run gives what is due.
    await w.typing(2, [b], 'complete', W(4, 1)); await run(w, end(4)); assert.ok((await mine(w, 1)).includes('ach-bell-world-complete'))
    assert.equal(await count(w, 'bell_sessions where classroom_id = $1', [w.room]), 0); assert.equal(await count(w, 'live_questions where classroom_id = $1', [w.room]), 0)
  } finally { await w.close() }
})

test('objectives: only teacher-verified ones count, a cleared one does not', async () => {
  const w = await world('6th', 2)
  try {
    await w.db.query("delete from objectives where category = 'Typing practice' and floor_number <> 4 and season_id = $1", [w.season])
    const [a, b] = w.students, [o] = await w.db.query("select id from objectives where season_id = $1 and grade = '6th' and category = 'Typing practice' limit 1", [w.season])
    // Student B: every typing objective of the quarter says complete, but no teacher verified one.
    await w.db.query("insert into objective_progress(objective_id, student_id, status, verified_at) select id, $1, 'complete', $2 from objectives where season_id = $3 and grade = '6th' and category = 'Typing practice'", [b, at(W(1)), w.season])
    await w.db.tx(q => setObjectiveStatus(q, o.id, [a], 'complete', w.teacher.id)); await w.db.tx(q => setObjectiveStatus(q, o.id, [a], 'clear', w.teacher.id))
    await run(w, end(9)); assert.deepEqual([await mine(w), await mine(w, 1)], [[], []])
    await w.db.tx(q => setObjectiveStatus(q, o.id, [a], 'complete', w.teacher.id)); await w.db.query('update objective_progress set verified_at = $2 where student_id = $1', [a, at(W(4))])
    await run(w, end(3)); assert.deepEqual(await mine(w), [], 'verified later than this run looks'); await run(w, end(4)); assert.deepEqual(await mine(w), ['ach-bell-first-signal', 'ach-bell-full-week'])
  } finally { await w.close() }
})

test('lesson checks: open and cancelled ones are ignored; a real one from launch to close counts once', async () => {
  const w = await world('8th', 4)
  try {
    const [a, b, c, d] = w.students, sw = approve(w); await openChapter(w.db, w.season)
    await w.check(W(1), { [a]: 3, [b]: 3, [c]: null, [d]: null }, { status: 'open' }); await w.check(W(1), { [a]: 3, [b]: null, [c]: null, [d]: null })
    await run(w, end(1), sw); assert.deepEqual(await mine(w), [], 'still open, and one answer out of four is a mistaken start')
    const [lesson] = await w.db.query('select lesson_id as id from cfu_questions q join cfu_lessons l on l.id = q.lesson_id where l.grade = 8 and q.kind <> $1 group by lesson_id having count(*) >= 3 limit 1', ['short'])
    const first = await w.db.tx(q => launchFromBank(q, w.teacher.id, w.room, lesson.id, null))
    const set = await w.db.query('select id, canonical_answer from live_questions where objective_set_id = (select objective_set_id from live_questions where id = $1)', [first])
    for (const x of set) for (const s of [a, b]) await w.db.tx(q => submit(q, s, x.id, { round: 1, attempt: 1, answer: x.canonical_answer }))
    await w.db.tx(q => controlSet(q, w.teacher.id, first, 'close')); await w.db.query('update live_questions set created_at = $2 where id = any($1)', [set.map(x => x.id), at(W(1, 2))])
    const { e, q } = await evidence(w, end(1)); assert.equal(q.through, end(1))
    // Starting the next check closes the open one, so that one is over now and counts too. The mistaken start never does.
    assert.deepEqual(e.checks, [0, 2].map(i => ({ date: W(1, i), answered: true, correct: 3, questions: 3 })))
    await run(w, end(1), sw); assert.ok((await mine(w)).includes('ch-systems-check')); assert.ok(!(await mine(w, 2)).includes('ch-systems-check'))
  } finally { await w.close() }
})

test('twelve quarterly badges from real activity, exactly once, with four titles that never drop and never repeat', async () => {
  const w = await world('8th', 3)
  try {
    const [a, , c] = w.students, sw = approve(w); await openChapter(w.db, w.season); await openChapter(w.db, w.season)
    assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement' and id like 'ach-ch-%'", [w.season]), 12)
    for (const days of WEEKS) for (const day of days.slice(0, 3)) await w.check(day, { [a]: 3, [w.students[1]]: 1, [c]: null })
    for (const [n, days] of WEEKS.entries()) for (const day of days) await w.bell(day, { [a]: { answer: 'on time' }, [w.students[1]]: { answer: n % 2 ? 'on time' : null, attendance: 'present' }, [c]: { attendance: 'present' } })
    const items = await w.db.query("select id from content where kind = 'item' and status = 'published' and season_id is null limit 8")
    for (const i of items) await w.db.query("insert into inventory(student_id, content_id, source, first_acquired_at) values ($1,$2,'loot',$3)", [a, i.id, at(W(4))])
    for (const d of WEEKS[2]) await w.xp(a, 'Bell work', d, w.teacher.id, 150)
    for (const f of [3, 6, 9]) { await w.db.tx(q => setBossDefeated(q, w.season, '8th', f, true, w.teacher.id)); await w.db.query('update floor_states set boss_defeated_at = $4 where season_id = $1 and grade = $2 and floor_number = $3', [w.season, '8th', f, at(end(f))]) }
    const before = await w.db.query('select xp, lifetime_xp, salvage, (select count(*)::int from loot_boxes b where b.student_id = user_id) as boxes from students where user_id = $1', [a])
    const list = await preview(w.db, w.room, w.season, LAST, sw), planned = list.list.filter(x => x.studentId === a).length
    assert.deepEqual(await mine(w), [], 'the preview writes nothing')
    await run(w, LAST, sw); const badges = (await mine(w)).filter(x => x.startsWith('ch-'))
    assert.equal(badges.length, 12); assert.equal((await mine(w)).length, planned, 'the run awards exactly what the preview showed')
    assert.deepEqual((await mine(w, 2)).filter(x => x.startsWith('ch-')).sort(), ['ch-clean-sweep', 'ch-first-boss-down'], 'present without any work: only what the class did together')
    assert.equal((await run(w, LAST, sw)).awarded, 0, 'a second run changes nothing')
    const titles = await w.db.query("select c.name, i.quantity, c.data from inventory i join content c on c.id = i.content_id where i.student_id = $1 and c.id like 'title-ch-%' order by c.name", [a])
    assert.deepEqual(titles.map(t => [t.name, t.quantity, t.data.lootable]), ['Boss Cleanup Crew', 'Certified Diagnostician', 'Keeper of Good Answers', 'The Dependable One'].map(n => [`${n} · Quarter 3`, 1, false]))
    assert.deepEqual(await w.db.query('select xp, lifetime_xp, salvage, (select count(*)::int from loot_boxes b where b.student_id = user_id) as boxes from students where user_id = $1', [a]), before, 'no XP, no box, no salvage from any of them')
    await assert.rejects(w.db.tx(q => craft(q, a, `title-ch-${w.season.replace(/-/g, '').slice(0, 8)}-clean-sweep`)), /earned another way/)
    assert.equal(await count(w, "announcements where kind = 'achievement' and student_id = $1 and payload->>'achievementId' like 'ach-ch-%'", [a]), 12, 'one message per badge')
  } finally { await w.close() }
})

test('a new quarter: old badges, titles and collections stay, progress starts at zero, nothing starts by itself', async () => {
  const w = await world('8th', 2)
  try {
    const [a] = w.students, sw = approve(w); await openChapter(w.db, w.season)
    for (const days of WEEKS.slice(0, 5)) for (const day of days.slice(0, 3)) await w.check(day, { [a]: 3, [w.students[1]]: 0 })
    await w.xp(a, 'Great question', W(1)); await run(w, LAST, sw)
    const had = await w.earned(a), rows = await w.db.query('select achievement_id, earned_at::text from achievements_earned where student_id = $1 order by 1', [a]), inv = await w.db.query('select content_id, quantity, source from inventory where student_id = $1 order by 1', [a])
    assert.ok(had.includes('ch-well-informed') && had.includes('ach-great-question'))
    await w.db.query("update inventory set first_acquired_at = $2 where student_id = $1 and source like 'achievement:%'", [a, at(W(4))])
    assert.ok(inv.some(i => i.content_id.startsWith('title-ch-'))); assert.equal((await evidence(w, end(9))).e.finds, 0, 'a title from a badge is not a find')
    const next = await w.quarter('Quarter 4: Fictional', '2027-03-11', '2027-05-21')
    assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement'", [next]), 0, 'a new quarter alone creates no badges')
    assert.equal((await run(w, '2027-04-30', sw, next)).awarded, 0, 'the approval was for the quarter before')
    assert.deepEqual(await w.db.query('select achievement_id, earned_at::text from achievements_earned where student_id = $1 order by 1', [a]), rows)
    assert.deepEqual(await w.db.query('select content_id, quantity, source from inventory where student_id = $1 order by 1', [a]), inv)
    const sw4: Switches = { ...sw, chapter: { approvedAt: '2027-03-10T12:00:00.000Z', seasonId: next } }; await openChapter(w.db, next)
    const { progress } = await preview(w.db, w.room, next, '2027-03-26', sw4); assert.ok(progress.get(a)!.filter(p => p.id.startsWith('ach-ch-')).every(p => p.have === 0), 'quarterly progress starts at zero')
    assert.equal(progress.get(a)!.find(p => p.id === 'ach-great-question')!.earned, true, 'lifetime progress does not')
    await w.check('2027-03-23', { [a]: 3, [w.students[1]]: 1 }, { season: next }); await run(w, '2027-03-26', sw4, next)
    const now = await w.db.query("select achievement_id from achievements_earned where student_id = $1 and achievement_id like 'ach-ch-%-systems-check'", [a]); assert.equal(now.length, 2, 'the same badge of two quarters is two badges')
    assert.ok(now.some(x => x.achievement_id === quarterlyId(next, 'systems-check')))
  } finally { await w.close() }
})

test('existing progression is untouched: awards by hand, automatic badges, XP and levels work as before', async () => {
  const w = await world('7th', 1)
  try {
    const [a] = w.students
    await w.db.tx(q => awardAchievement(q, a, 'ach-great-question', w.teacher.id, 'Fictional note')); const [row] = await w.db.query('select * from achievements_earned where student_id = $1', [a])
    await w.xp(a, 'Great question', W(1)); await run(w, end(1))
    const [same] = await w.db.query("select * from achievements_earned where student_id = $1 and achievement_id = 'ach-great-question'", [a]); assert.deepEqual(same, row, 'an award the teacher already gave keeps its date, giver and note')
    for (let i = 0; i < 10; i++) await w.db.tx(q => awardXp(q, { studentId: a, delta: 25, reason: 'Participation', actorId: w.teacher.id }))
    const e = await w.earned(a); for (const id of ['ach-first-xp', 'ach-level-3', 'ach-level-5']) assert.ok(e.includes(id), id)
    const [s] = await w.db.query('select xp, level from students where user_id = $1', [a]); assert.deepEqual([s.xp, s.level], [255, 6])
  } finally { await w.close() }
})

test('calendar: closures, a shortened quarter and late enrollment lower the goals', async () => {
  const w = await world('8th', 1)
  try {
    const late = await w.enroll(W(6)); await openChapter(w.db, w.season)
    const target = async (i: number, key: string) => { const x = await evidence(w, W(1), i); return quarterlyProgress(x.e, x.q, x.plan).find(p => p.id.endsWith(key))!.target }
    assert.deepEqual([await target(0, 'express-elevator'), await target(1, 'express-elevator'), await target(1, 'steady-quarter')], [12, 7, 3]); assert.equal(late, w.students[1])
    for (const day of [...WEEKS[3], ...WEEKS[4]]) await w.db.query("insert into academic_calendar_exceptions(owner_id, day, kind, label, created_by) values ($1,$2,'weather-closure','Fictional',$1)", [w.teacher.id, day])
    const q = (await evidence(w, end(1))).q; assert.equal(q.days.length, 44 - 9); assert.equal(Math.max(...q.days.map(d => d.week)), 8, 'two closed weeks do not use up a week number'); assert.equal(await target(0, 'express-elevator'), 11)
    await w.db.query("update seasons set ends_on = '2027-02-19' where id = $1", [w.season]); assert.equal(await target(0, 'express-elevator'), 7)
  } finally { await w.close() }
})

test('a class victory counts for this class only, on the day it was recorded', async () => {
  const w = await world('8th', 1)
  try {
    const bosses = async (through: string) => { const x = await evidence(w, through); return quarterlyProgress(x.e, x.q, x.plan).filter(p => /boss-down|clean-sweep/.test(p.id)).map(p => p.have) }
    assert.deepEqual(await bosses(LAST), [0, 0]); await w.db.tx(q => recordVictory(q, w.season, '8th', crypto.randomUUID(), 1)); assert.deepEqual(await bosses(LAST), [0, 0], 'another class won')
    for (const m of [1, 2] as const) await w.db.tx(q => recordVictory(q, w.season, '8th', w.room, m)); await w.db.query('update season_deliveries set delivered_at = $1', [at(W(6))])
    assert.deepEqual(await bosses(LAST), [1, 2]); assert.deepEqual(await bosses(end(5)), [0, 0], 'not before it happened')
  } finally { await w.close() }
})
