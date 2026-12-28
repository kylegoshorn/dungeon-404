// Automatic achievements: real awards in a real database, with fictional students only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awardAchievement, awardXp, checkAchievements, craft, equip, getConfig, revokeAchievement, setBossDefeated, setObjectiveStatus, undoXp } from '../src/lib/game/engine.ts'
import { launchFromBank, controlSet, submit } from '../src/lib/cfu/server.ts'
import { due, lockedSettings, progressOf, startApprovedQuarter, writeSettings } from '../src/lib/achievements/engine.ts'
import { approveNextQuarter, cancelNextQuarter, giveByHand, keepBadge, setSwitches, takeBack } from '../src/lib/achievements/control.ts'
import { confirmTyping, typingWeeks } from '../src/lib/achievements/typing.ts'
import { readEvidence, readSeasons } from '../src/lib/achievements/evidence.ts'
import { PERMANENT, quarterlyId, QUARTERLY } from '../src/lib/achievements/rules.ts'
import { SWITCHES } from '../src/lib/achievements/texts.ts'
import { mondayOf } from '../src/lib/achievements/weeks.ts'
import { parseXpCsv } from '../src/lib/xp-import/model.ts'
import { applyImport, previewImport } from '../src/lib/xp-import/server.ts'
import { at, ours, WEEKS, world, type World } from './helpers-achievements.ts'

const W = (week: number, day = 0) => WEEKS[week - 1][day]
const end = (week: number) => WEEKS[week - 1].at(-1)!, LAST = end(WEEKS.length)
const mine = async (w: World, i = 0) => ours(await w.earned(w.students[i]))
const count = async (w: World, sql: string, p: unknown[] = []) => (await w.db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n
const evidence = async (w: World, through: string, i = 0) => { const c = await w.context(through), e = (await readEvidence(w.db, c.quarter, c.room)).get(w.students[i])!; return { e, c, p: (key: string) => progressOf({ ...c, opened: true }, e).find(x => x.id.endsWith(key))! } }
const purse = async (w: World, id: string) => (await w.db.query('select xp, lifetime_xp, level, salvage, (select count(*)::int from loot_boxes b where b.student_id = user_id) as boxes, (select count(*)::int from xp_events x where x.student_id = user_id) as events from students where user_id = $1', [id]))[0]
/** The teacher approves the next quarter on the given day. */
const approve = async (w: World, day: string) => { await w.db.tx(q => approveNextQuarter(q, w.admin)); await w.db.tx(async q => { const a = await lockedSettings(q, 'update'); assert.ok(a.next); await writeSettings(q, { ...a, next: { ...a.next, at: at(day) } }) }) }
/** A real second teacher, so a refusal comes from the ownership check and from nothing else. */
const otherTeacher = async (w: World) => ({ ...w.teacher, id: (await w.db.query("insert into app_users(role, username, display_name) values ('teacher','fictional.other','Fictional Other') returning id"))[0].id as string, role: 'teacher' as const })
const REFUSED = /You do not have access to/
const withWorld = (name: string, grade: '6th' | '7th' | '8th', size: number, fn: (w: World) => Promise<void>) => test(name, async () => { const w = await world(grade, size); try { await fn(w) } finally { await w.close() } })

withWorld('delivered state: everything is off, nothing is published, nothing is awarded, whatever the evidence says', '8th', 1, async w => {
  const a = (await getConfig(w.db)).achievements; assert.deepEqual([a.on, a.badges, a.next, a.opened], [false, {}, null, []])
  await w.xp(w.students[0], 'Great question', W(1)); for (const d of WEEKS[0]) await w.bell(d, { [w.students[0]]: { answer: 'on time' } })
  const r = await w.run(end(1)); assert.deepEqual([r.awarded, r.stopped], [0, true]); assert.deepEqual(await mine(w), [])
  assert.equal(await count(w, "content where kind = 'achievement' and status = 'published' and data->'trigger'->>'type' in ('quarterly','bell-work')"), 0)
  await w.db.tx(q => setSwitches(q, w.admin, { on: true })); assert.equal((await w.run(end(1))).awarded, 0, 'the master switch alone awards nothing'); assert.deepEqual(await mine(w), [])
})

withWorld('every badge has its own switch, and the master switch rules them all', '8th', 1, async w => {
  const [a] = w.students; await w.xp(a, 'Great question', W(1)); await w.db.query(`update students set prefs = prefs || '{"onboarding":"done"}' where user_id = $1`, [a])
  await w.on(['ach-tutorial-wasnt-optional']); await w.run(end(1)); assert.deepEqual(await mine(w), ['ach-tutorial-wasnt-optional'])
  await w.db.tx(q => setSwitches(q, w.admin, { on: false, badges: { 'ach-great-question': true } })); await w.run(end(1)); assert.deepEqual(await mine(w), ['ach-tutorial-wasnt-optional'])
  await w.db.tx(q => setSwitches(q, w.admin, { on: true })); await w.run(end(1)); assert.deepEqual(await mine(w), ['ach-great-question', 'ach-tutorial-wasnt-optional'])
  await w.db.tx(q => setSwitches(q, w.admin, { badges: { 'ach-great-question': false } })); assert.deepEqual(await mine(w), ['ach-great-question', 'ach-tutorial-wasnt-optional'], 'switching off takes nothing away')
})

withWorld('switches: only an administrator or the only teacher, only known badges, every change in the history', '8th', 1, async w => {
  const teacher = { ...w.teacher, role: 'teacher' as const }, others = await count(w, 'classrooms where active and teacher_id <> $1', [w.teacher.id])
  if (!others) await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Other fictional class','8th','8','8th',$1)", [w.admin.id])
  await assert.rejects(w.db.tx(q => setSwitches(q, teacher, { on: true })), /same for every class/); await assert.rejects(w.db.tx(q => setSwitches(q, { ...w.admin, role: 'student' }, { on: true })), /same for every class/)
  await w.db.query('update classrooms set active = false where teacher_id <> $1', [w.teacher.id]); await w.db.tx(q => setSwitches(q, teacher, { on: true }))
  for (const key of ['first-boss-down', 'clean-sweep']) await assert.rejects(w.db.tx(q => setSwitches(q, teacher, { badges: { [key]: true } })), /cannot be switched on yet/)
  await assert.rejects(w.db.tx(q => setSwitches(q, teacher, { badges: { 'ach-first-xp': true } })), /Unknown badge/); await assert.rejects(w.db.tx(q => setSwitches(q, teacher, { on: 'yes' as never })), /Invalid/)
  const v = (await getConfig(w.db)).achievements.version; await w.db.tx(q => setSwitches(q, teacher, { on: true, badges: { 'ach-great-question': false } })); assert.equal((await getConfig(w.db)).achievements.version, v, 'nothing new, nothing saved')
  await w.db.tx(q => setSwitches(q, teacher, { badges: { 'ach-great-question': true } }))
  const log = await w.db.query("select actor_id, metadata from audit_log where action = 'achievements.switch' order by id"); assert.deepEqual(log.map(x => [x.actor_id, x.metadata]), [[teacher.id, { on: true }], [teacher.id, { badges: { 'ach-great-question': true } }]])
  // A badge somebody retired in the Content Studio stays retired.
  await w.db.query("update content set status = 'retired' where id = 'ach-bell-full-week'"); await assert.rejects(w.db.tx(q => setSwitches(q, teacher, { badges: { 'ach-bell-full-week': true } })), /not published/)
  assert.equal((await getConfig(w.db)).achievements.badges['ach-bell-full-week'], undefined)
})

withWorld('quick XP reasons: teacher-given only, three different days, undone ones never count', '8th', 3, async w => {
  const [a, b, c] = w.students; await w.on(PERMANENT)
  const first = await w.xp(a, 'Great question', W(1)); await w.db.tx(q => undoXp(q, first, w.teacher.id)); await w.run(end(1))
  assert.deepEqual(await mine(w), [], 'undone before the daily run: no award')
  await w.xp(a, 'Great question', W(2)); await w.run(end(2)); assert.deepEqual(await mine(w), ['ach-great-question'])
  for (const t of [0, 0, 1]) await w.xp(b, 'Focused work', W(1, t))
  await w.run(end(2)); assert.deepEqual(await mine(w, 1), [], 'two days, three taps'); await w.xp(b, 'Focused work', W(2, 3)); await w.run(end(2)); assert.deepEqual(await mine(w, 1), ['ach-focused-like-a-laser'])
  // Things a student could cause or that nobody approved: XP without a teacher, a student as the giver, a minus, another reason.
  await w.xp(c, 'Great question', W(1), null); await w.xp(c, 'Great question', W(1), b); await w.xp(c, 'Participation', W(1)); await w.xp(c, 'Great question', W(1), w.teacher.id, -5)
  await w.run(end(2)); assert.deepEqual(await mine(w, 2), [])
})

withWorld('undo after the award: the badge stays, nothing is paid twice, the teacher can take it back for good', '8th', 1, async w => {
  const [a] = w.students, e = await w.xp(a, 'Great question', W(1)); await w.on(PERMANENT); await w.run(end(1))
  await w.db.tx(q => undoXp(q, e, w.teacher.id)); await w.run(end(1)); assert.deepEqual(await mine(w), ['ach-great-question'])
  await assert.rejects(w.db.tx(q => takeBack(q, w.admin, a, 'ach-great-question', ' ')), /few words why/)
  await w.db.tx(q => takeBack(q, w.admin, a, 'ach-great-question', 'Given by mistake')); assert.deepEqual(await mine(w), [])
  const [log] = await w.db.query("select actor_id, metadata from audit_log where action = 'achievement.revoke' and entity_id = $1", [a]); assert.deepEqual([log.actor_id, log.metadata], [w.admin.id, { achievementId: 'ach-great-question', note: 'Given by mistake' }])
  await w.xp(a, 'Great question', W(3)); assert.equal((await w.run(end(3))).awarded, 0, 'taken back by the teacher: never awarded automatically again'); assert.deepEqual(await mine(w), [])
  await w.db.tx(q => giveByHand(q, w.admin, a, 'ach-great-question', 'Deserved after all')); assert.deepEqual(await mine(w), ['ach-great-question'], 'by hand it is always possible')
  const [row] = await w.db.query("select awarded_by, note from achievements_earned where student_id = $1 and achievement_id = 'ach-great-question'", [a]); assert.deepEqual([row.awarded_by, row.note], [w.admin.id, 'Deserved after all'])
  await assert.rejects(w.db.tx(q => giveByHand(q, w.admin, a, 'ach-great-question', 'Twice')), /already has/); await w.db.tx(q => keepBadge(q, w.admin, a, 'ach-great-question')); assert.equal(await count(w, "audit_log where action = 'achievement.keep'"), 1)
  const other = await otherTeacher(w); for (const f of [takeBack, giveByHand, keepBadge]) await assert.rejects(w.db.tx(q => f(q, other, a, 'ach-great-question', 'Not my student')), REFUSED, 'another teacher cannot touch this student')
})

withWorld('Bell Work: submissions count without grades; flags wait; excused and absent days are neutral', '8th', 4, async w => {
  const [a, b, c, d] = w.students; await w.on(PERMANENT)
  for (const [i, day] of WEEKS[0].entries()) await w.bell(day, { [a]: { answer: 'on time' }, [b]: { answer: i ? 'on time' : null }, [c]: i ? { answer: 'on time' } : { attendance: 'absent' }, [d]: i ? { answer: 'late' } : { disposition: 'excused' } })
  await w.run(end(1))
  assert.deepEqual(await mine(w), ['ach-bell-first-signal', 'ach-bell-full-week'])
  assert.deepEqual(await mine(w, 1), ['ach-bell-first-signal'], 'one skipped day while present'); assert.deepEqual(await mine(w, 2), ['ach-bell-first-signal', 'ach-bell-full-week'], 'absent')
  assert.deepEqual(await mine(w, 3), ['ach-bell-first-signal', 'ach-bell-full-week'], 'excused, late answers still count for the week')
  assert.equal(await count(w, 'bell_evaluations'), 0, 'no grade was needed')
  // Week 2 and 3 finish ten on-time answers for A. One answer is flagged: it counts only after the teacher resolves the flag.
  let last = ''; for (const day of [...WEEKS[1], ...WEEKS[2]].slice(0, 10 - WEEKS[0].length)) last = await w.bell(day, { [a]: { answer: 'on time' } })
  await w.db.query("insert into bell_review_flags(session_id, student_id, category, source, created_by) values ($1,$2,'other','teacher',$3)", [last, a, w.teacher.id])
  await w.run(end(3)); assert.ok(!(await mine(w)).includes('ach-bell-on-time-streak'))
  await w.db.query('update bell_review_flags set resolved_at = now(), resolved_by = $1', [w.teacher.id]); await w.run(end(3)); assert.ok((await mine(w)).includes('ach-bell-on-time-streak'))
  assert.equal(await count(w, "announcements where kind = 'achievement' and student_id = $1 and payload->>'automatic' = 'true' and is_public", [a]), 0, 'private only')
  assert.equal(await count(w, "announcements where kind = 'celebration' and classroom_id = $1", [w.room]), 0, 'nothing on the classroom screen')
})

withWorld('blank answers that reached the database never count, in any badge', '7th', 2, async w => {
  const [a, b] = w.students; await w.on(PERMANENT)
  const blanks = [' ', '\n\n', '\u00a0', '\u200b', '\u3000 \t']
  const days = [...WEEKS[0], ...WEEKS[1]]; for (const [i, day] of days.entries()) await w.bell(day, { [a]: { answer: 'on time', text: blanks[i % blanks.length] }, [b]: { answer: 'on time', text: i ? 'idk' : ' é ' } })
  await w.run(end(2)); assert.deepEqual(await mine(w), []); assert.ok((await mine(w, 1)).includes('ach-bell-full-week'), 'a short answer is an answer: nobody judges it here')
  const { e } = await evidence(w, end(2)); assert.deepEqual([e.lifetime.bellAnswers, e.bell.every(x => x.answer === null)], [0, true])
})

withWorld('Bell Work: an approved zero is not a valid answer; a makeup after an absence earns the recovery badge', '7th', 2, async w => {
  const [a, b] = w.students; await w.on(PERMANENT); const s = await w.bell(W(1), { [a]: { answer: 'on time' }, [b]: { answer: 'makeup submitted', makeup: true, attendance: 'absent' } })
  const [p] = await w.db.query(`insert into grading_policies(policy_key, version, owner_id, name, config) values (gen_random_uuid(),1,$1,'Fictional','{}') returning id`, [w.teacher.id])
  await w.db.query(`insert into bell_evaluations(session_id, student_id, policy_id, points, max_points, source, approved_by) values ($1,$2,$3,0,2,'manual',$4)`, [s, a, p.id, w.teacher.id])
  await w.run(W(1)); assert.deepEqual(await mine(w), []); assert.deepEqual(await mine(w, 1), ['ach-bell-first-signal', 'ach-bell-makeup-recovery'])
  await w.db.query('update bell_evaluations set points = 1'); await w.run(W(1)); assert.deepEqual(await mine(w), ['ach-bell-first-signal'], 'corrected grade: the next run awards it')
})

withWorld('all permanent badges of grades 7 and 8 from real records of one quarter, and none of them just below its goal', '8th', 3, async w => {
  const [a, b] = w.students; await w.on(PERMANENT); await w.db.query(`update students set prefs = prefs || '{"onboarding":"done"}' where user_id = $1`, [a])
  await w.xp(a, 'Great question', W(2)); for (const reason of ['Helping a classmate', 'Focused work']) { for (const n of [1, 3, 6]) await w.xp(a, reason, W(n)); for (const n of [1, 1, 3]) await w.xp(b, reason, W(n)) }
  const minis = (await w.db.query("select id from objectives where season_id = $1 and grade = '8th' and category = 'Mini-challenge' and not optional order by floor_number, id", [w.season])).map(o => o.id as string)
  assert.ok(minis.length >= 2); await w.db.query("delete from objectives where season_id = $1 and grade = '8th' and category = 'Mini-challenge' and not (id = any($2::uuid[]))", [w.season, minis.slice(0, 2)])
  await w.db.tx(q => setObjectiveStatus(q, minis[0], [a, b], 'complete', w.teacher.id)); await w.db.tx(q => setObjectiveStatus(q, minis[1], [a], 'complete', w.teacher.id)); await w.db.query('update objective_progress set verified_at = $1 where verified_by is not null', [at(W(4))])
  for (const [n, days] of WEEKS.entries()) for (const [i, day] of days.entries()) await w.bell(day, { [a]: n === 4 && !i ? { answer: 'makeup submitted', makeup: true, attendance: 'absent' } : { answer: 'on time' }, [b]: n < 9 && !i ? { answer: 'on time' } : { attendance: n === 4 && i === 1 ? 'absent' : 'present' } })
  await w.run(end(9)); assert.ok(!(await mine(w)).some(x => ['ach-mini-challenge-master', 'ach-bell-quarter-complete'].includes(x)), 'what the whole quarter decides is not given early')
  await w.run(LAST); assert.deepEqual(await mine(w), PERMANENT.filter(x => !['ach-keyboard-gladiator', 'ach-home-row-hero'].includes(x)).sort()); assert.deepEqual(await mine(w, 1), ['ach-bell-first-signal'], 'nine on time, two different days, one of two challenges, an absence without a makeup'); assert.deepEqual(await mine(w, 2), [])
})

withWorld('all typing badges of grade 6 from real records of one quarter, and none of them just below its goal', '6th', 3, async w => {
  const [a, b, c] = w.students; await w.on(PERMANENT); await w.db.query("delete from objectives where season_id = $1 and grade = '6th'", [w.season]); await w.attend(W(3), { [a]: 'absent' })
  for (let n = 1; n <= WEEKS.length; n++) { await w.check(W(n, 1), { [a]: 1, [b]: null, [c]: null }); await w.typing(n, { [a]: 'complete', [b]: [1, 2, 4, 5, 8].includes(n) ? 'complete' : 'missed', [c]: n === 2 ? 'complete' : 'missed' }) }
  await w.run(end(5)); assert.ok(!(await mine(w)).includes('ach-keyboard-gladiator'), 'five weeks are not six'); await w.run(LAST)
  assert.deepEqual(await mine(w), PERMANENT.filter(x => x.startsWith('ach-bell-') || ['ach-keyboard-gladiator', 'ach-home-row-hero'].includes(x)).sort())
  assert.deepEqual(await mine(w, 1), ['ach-bell-first-signal', 'ach-bell-on-time-streak', 'ach-home-row-hero'], 'five weeks: three badges, not six'); assert.deepEqual(await mine(w, 2), ['ach-bell-first-signal'])
})

withWorld('Bell Work badges have one owner: untouched they follow approved grades as before, switched they follow the automatic rules, also while off', '8th', 2, async w => {
  const [a, b] = w.students, id = 'ach-bell-first-signal'; await w.db.query("update content set status = 'published' where id = $1", [id])
  const s = await w.bell(W(1), { [a]: { answer: 'on time' }, [b]: { answer: 'on time' } }), [p] = await w.db.query(`insert into grading_policies(policy_key, version, owner_id, name, config) values (gen_random_uuid(),1,$1,'Fictional','{}') returning id`, [w.teacher.id])
  await w.db.query(`insert into bell_evaluations(session_id, student_id, policy_id, points, max_points, source, approved_by) select $1, x, $2, 2, 2, 'manual', $3 from unnest($4::uuid[]) x`, [s, p.id, w.teacher.id, [a, b]])
  await w.db.tx(q => checkAchievements(q, a, ['bell-work'])); assert.deepEqual(await mine(w), [id], 'today\'s behavior is unchanged')
  await w.db.tx(q => setSwitches(q, w.admin, { on: true, badges: { [id]: true } })); await w.db.tx(q => setSwitches(q, w.admin, { badges: { [id]: false } }))
  await w.db.tx(q => checkAchievements(q, b, ['bell-work'])); await w.run(W(1)); assert.deepEqual(await mine(w, 1), [], 'off means off')
  await w.db.tx(q => setSwitches(q, w.admin, { badges: { [id]: true } })); await w.run(W(1)); assert.deepEqual(await mine(w, 1), [id])
})

withWorld('grade 6: the same six badges through weekly typing, without Bell Work and without lesson checks', '6th', 3, async w => {
  const [a, b, c] = w.students; await w.on(PERMANENT)
  await w.typing(1, [a, b, c]); await w.typing(2, { [a]: 'complete', [b]: 'missed', [c]: 'complete' }); await w.typing(3, [a, b, c]); await w.attend(W(2, 1), { [b]: 'present', [c]: 'absent' })
  await w.run(end(1)); assert.deepEqual(await mine(w), ['ach-bell-first-signal', 'ach-bell-full-week'])
  await w.run(end(2)); assert.ok((await mine(w)).includes('ach-bell-on-time-streak')); assert.ok(!(await mine(w, 1)).includes('ach-bell-on-time-streak'))
  await w.run(end(3)); assert.ok((await mine(w)).includes('ach-bell-world-complete') && (await mine(w)).includes('ach-home-row-hero')); assert.ok(!(await mine(w, 1)).includes('ach-bell-world-complete'), 'typing of week 2 was missed')
  assert.ok((await mine(w, 2)).includes('ach-bell-world-complete') && (await mine(w, 2)).includes('ach-bell-makeup-recovery'), 'absent on one day, typing still finished')
  // The teacher corrects week 2 afterwards: the next run gives what is due.
  await w.typing(2, [a, b, c], W(4, 1)); await w.run(end(4)); assert.ok((await mine(w, 1)).includes('ach-bell-world-complete'))
  assert.equal(await count(w, 'bell_sessions where classroom_id = $1', [w.room]), 0); assert.equal(await count(w, 'live_questions where classroom_id = $1', [w.room]), 0)
})

withWorld('weekly typing: one confirmation for the class, no XP, no message, no objective, no floor, nothing twice', '6th', 4, async w => {
  const [a, b, c, d] = w.students, [season] = (await readSeasons(w.db)).filter(s => s.id === w.season), m = { through: end(2), today: end(2) }, monday = mondayOf(W(2)); await w.on(PERMANENT)
  // The weekly gradebook import already paid the 25 XP for typing.
  for (const s of w.students) await w.db.tx(q => awardXp(q, { studentId: s, delta: 25, reason: 'Weekly XP', category: 'weekly_import', actorId: w.teacher.id }))
  for (const day of WEEKS[1].slice(0, 3)) await w.attend(day, { [d]: 'absent' })
  const before = await Promise.all(w.students.map(s => purse(w, s))), said = await count(w, 'announcements'), goals = await count(w, 'objectives'), floors = await w.db.query('select * from floor_states order by 1, 2, 3')
  const list = async () => { const x = await w.context(end(2)); return typingWeeks(x.quarter, await readEvidence(w.db, x.quarter, x.room)) }
  assert.deepEqual((await list())[0].students.map(s => [w.students.indexOf(s.id), s.status]).sort(), [[0, 'complete'], [1, 'complete'], [2, 'complete'], [3, 'excused']])
  const students = { [a]: 'complete', [b]: 'complete', [c]: 'missed', [d]: 'excused' } as const, send = (input: Record<string, unknown> = {}, when = m) => w.db.tx(q => confirmTyping(q, w.admin, { classroomId: w.room, monday, students, ...input } as never, season, when))
  await assert.rejects(send({ students: { [a]: 'complete' } }), /class list has changed/); await assert.rejects(send({ students: { ...students, [a]: 'yes' } }), /Invalid/); await assert.rejects(send({ monday: mondayOf(W(3)) }), /not over yet/); await assert.rejects(send({}, { through: W(2), today: W(2, 1) }), /not over yet/)
  await assert.rejects(send({}, { through: '2027-06-01', today: '2027-06-01' }), /already settled/); const other = await otherTeacher(w); await assert.rejects(w.db.tx(q => confirmTyping(q, other, { classroomId: w.room, monday, students }, season, m)), REFUSED)
  assert.deepEqual([await send(), await send()], [{ changed: true }, { changed: false }]); assert.equal(await count(w, "audit_log where action = 'typing.confirm'"), 1, 'pressed twice, recorded once')
  await w.db.query("update audit_log set created_at = $1 where action = 'typing.confirm'", [at(end(2))]); assert.equal((await list())[0].confirmed, true)
  assert.deepEqual(await Promise.all(w.students.map(s => purse(w, s))), before, 'no XP, no level, no box, no salvage'); assert.equal(await count(w, 'announcements'), said); assert.equal(await count(w, 'objectives'), goals); assert.deepEqual(await w.db.query('select * from floor_states order by 1, 2, 3'), floors)
  await w.run(end(2)); assert.deepEqual([await mine(w), await mine(w, 2), await mine(w, 3)], [['ach-bell-first-signal', 'ach-bell-full-week'], [], []]); assert.deepEqual(await Promise.all(w.students.map(s => purse(w, s))), before)
  await w.db.query("update audit_log set created_at = created_at - interval '1 hour' where action = 'typing.confirm'"); assert.deepEqual(await send({ students: { ...students, [c]: 'complete' } }), { changed: true }, 'a correction is a new record, the old one stays'); assert.equal(await count(w, "audit_log where action = 'typing.confirm'"), 2)
  const eight = await world('8th', 1); try { await assert.rejects(eight.db.tx(q => confirmTyping(q, eight.admin, { classroomId: eight.room, monday, students: { [eight.students[0]]: 'complete' } }, { ...season, id: eight.season }, m)), /grade 6/) } finally { await eight.close() }
})

withWorld('the weekly gradebook file and the typing confirmation in any order, both sent twice: 25 XP once, one record, each badge once', '6th', 2, async w => {
  const [a, b] = w.students, [season] = (await readSeasons(w.db)).filter(s => s.id === w.season), first = WEEKS[1][0], last = end(2), staff = { id: w.teacher.id, role: 'teacher' as const }; await w.on(PERMANENT)
  for (const [i, s] of w.students.entries()) await w.db.query('update students set student_code = $2 where user_id = $1', [s, `NEMS-${98001 + i}`])
  const file = parseXpCsv(`oasis_id,xp,week_start,week_end\nNEMS-98001,25,${first},${last}\nNEMS-98002,25,${first},${last}`), xp = async () => (await w.db.query('select lifetime_xp from students where user_id = any($1::uuid[]) order by lifetime_xp', [[a, b]])).map(r => r.lifetime_xp)
  const confirm = () => w.db.tx(q => confirmTyping(q, w.admin, { classroomId: w.room, monday: mondayOf(first), students: { [a]: 'complete', [b]: 'complete' } }, season, { through: last, today: last }))
  assert.deepEqual([(await confirm()).changed, await xp()], [true, [0, 0]]); await w.db.query("update audit_log set created_at = $1 where action = 'typing.confirm'", [at(last)]); await w.run(last)
  const request = crypto.randomUUID(), preview = await w.db.tx(q => previewImport(q, staff, file)); assert.equal(preview.ready, 2)
  assert.equal((await w.db.tx(q => applyImport(q, staff, file, preview, request))).replayed, undefined); assert.equal((await w.db.tx(q => applyImport(q, staff, file, preview, request))).replayed, true, 'the same file sent again'); assert.deepEqual(await xp(), [25, 25])
  const again = await w.db.tx(q => previewImport(q, staff, file)); assert.deepEqual(again.rows.map(r => r.status), ['already_posted', 'already_posted']); await assert.rejects(w.db.tx(q => applyImport(q, staff, file, again, crypto.randomUUID())), /Nothing new to post/)
  assert.equal((await confirm()).changed, false); await w.run(last); await w.run(last); assert.deepEqual(await xp(), [25, 25], 'neither the confirmation nor the badges added anything')
  assert.deepEqual(await mine(w), ['ach-bell-first-signal', 'ach-bell-full-week']); assert.equal(await count(w, "announcements where payload->>'automatic' = 'true' and student_id = $1", [a]), 1); assert.equal(await count(w, "audit_log where action = 'typing.confirm'"), 1)
})

withWorld('typing objectives a teacher verified on the Objectives page count too, once, and only verified ones', '6th', 2, async w => {
  const [a, b] = w.students; await w.on(PERMANENT); await w.db.query("delete from objectives where season_id = $1 and grade = '6th'", [w.season])
  const goal = async (floor: number, due: string | null) => (await w.db.query("insert into objectives(season_id, grade, floor_number, title, category, due_on) values ($1,'6th',$2,'Fictional typing','Typing practice',$3) returning id", [w.season, floor, due]))[0].id as string
  const verify = async (o: string, who: string[], status: 'complete' | 'clear', on: string) => { await w.db.tx(q => setObjectiveStatus(q, o, who, status, w.teacher.id)); await w.db.query('update objective_progress set verified_at = $2 where objective_id = $1', [o, at(on)]) }
  const four = await goal(4, null), dated = await goal(1, W(2, 1)) // the due date decides the week, not the floor
  await w.db.query("insert into objective_progress(objective_id, student_id, status, verified_at) values ($1,$2,'complete',$3)", [four, b, at(W(1))])
  await verify(dated, [a], 'complete', end(2)); await verify(dated, [a], 'clear', end(2)); await w.run(end(9)); assert.deepEqual([await mine(w), await mine(w, 1)], [[], []], 'cleared, and never verified by a teacher')
  await w.db.query("insert into objective_progress(objective_id, student_id, status, verified_at) values ($1,$2,'complete',$3)", [dated, b, at(end(2))]) // a record without a teacher, for a goal that was really held
  await verify(dated, [a], 'complete', end(2)); assert.deepEqual((await evidence(w, end(3))).e.typing, [{ week: 2, status: 'complete', confirmedOn: end(2) }]); assert.deepEqual((await evidence(w, end(3), 1)).e.typing, [{ week: 2, status: 'missed', confirmedOn: end(3) }], 'held for the class, not done by this student')
  await w.run(end(1)); assert.deepEqual(await mine(w), [], 'verified later than this run looks'); await w.run(end(2)); assert.deepEqual(await mine(w), ['ach-bell-first-signal', 'ach-bell-full-week'])
  await w.typing(2, [a, b]); assert.deepEqual([(await evidence(w, end(3))).e.lifetime.typing, (await evidence(w, end(3), 1)).e.typing], [1, [{ week: 2, status: 'complete', confirmedOn: end(2) }]], 'recorded twice, counted once; the weekly confirmation is the clearer record')
})

withWorld('lesson checks: open and cancelled ones are ignored; a real one from launch to close counts once', '8th', 4, async w => {
  const [a, b, c, d] = w.students; await w.on(SWITCHES, true)
  await w.check(W(1), { [a]: 3, [b]: 3, [c]: null, [d]: null }, { status: 'open' }); await w.check(W(1), { [a]: 3, [b]: null, [c]: null, [d]: null })
  await w.run(end(1)); assert.deepEqual(await mine(w), [], 'still open, and one answer out of four is a mistaken start')
  const [lesson] = await w.db.query('select lesson_id as id from cfu_questions q join cfu_lessons l on l.id = q.lesson_id where l.grade = 8 and q.kind <> $1 group by lesson_id having count(*) >= 3 limit 1', ['short'])
  const first = await w.db.tx(q => launchFromBank(q, w.teacher.id, w.room, lesson.id, null))
  const set = await w.db.query('select id, canonical_answer from live_questions where objective_set_id = (select objective_set_id from live_questions where id = $1)', [first])
  for (const x of set) for (const s of [a, b]) await w.db.tx(q => submit(q, s, x.id, { round: 1, attempt: 1, answer: x.canonical_answer }))
  await w.db.tx(q => controlSet(q, w.teacher.id, first, 'close')); await w.db.query('update live_questions set created_at = $2 where id = any($1)', [set.map(x => x.id), at(W(1, 2))])
  // Starting the next check closes the open one, so that one is over now and counts too. The mistaken start never does.
  assert.deepEqual((await evidence(w, end(1))).e.checks, [0, 2].map(i => ({ date: W(1, i), answered: true, correct: 3, questions: 3 })))
  await w.run(end(1)); assert.ok((await mine(w)).includes('ch-systems-check')); assert.ok(!(await mine(w, 2)).includes('ch-systems-check'))
})

withWorld('ten quarterly badges from real activity, exactly once, with three titles that never drop and never repeat', '8th', 3, async w => {
  const [a, , c] = w.students; await w.on(QUARTERLY, true); await w.db.tx(startApprovedQuarter)
  assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement' and id like 'ach-ch-%'", [w.season]), 10); assert.equal(await count(w, "content where id like '%boss-down%' or id like '%clean-sweep%'"), 0, 'the boss badges do not exist as content')
  for (const days of WEEKS) for (const day of days.slice(0, 3)) await w.check(day, { [a]: 3, [w.students[1]]: 1, [c]: null })
  for (const [n, days] of WEEKS.entries()) for (const day of days) await w.bell(day, { [a]: { answer: 'on time' }, [w.students[1]]: { answer: n % 2 ? 'on time' : null, attendance: 'present' }, [c]: { attendance: 'present' } })
  const items = await w.db.query("select id from content where kind = 'item' and status = 'published' and season_id is null limit 8")
  for (const i of items) await w.db.query("insert into inventory(student_id, content_id, source, first_acquired_at) values ($1,$2,'loot',$3)", [a, i.id, at(W(4))])
  for (const d of WEEKS[2]) await w.xp(a, 'Bell work', d, w.teacher.id, 150)
  // The whole grade beats every boss of the running system. That is not a class victory and must not award anything here.
  for (const f of [3, 6, 9]) await w.db.tx(q => setBossDefeated(q, w.season, '8th', f, true, w.teacher.id))
  const before = await purse(w, a), planned = (await due(w.db, await w.context(LAST))).list.filter(x => x.studentId === a)
  assert.deepEqual(await mine(w), [], 'the preview writes nothing')
  await w.run(LAST); const badges = (await mine(w)).filter(x => x.startsWith('ch-'))
  assert.deepEqual(badges.map(x => x.slice(3)).sort(), [...QUARTERLY].sort()); assert.deepEqual((await w.earned(a)).filter(x => x.startsWith('ch-')).length, planned.length, 'the run awards exactly what the preview showed')
  assert.deepEqual((await mine(w, 2)).filter(x => x.startsWith('ch-')), [], 'present without any work, in a grade that beat three bosses: nothing')
  assert.equal((await w.run(LAST)).awarded, 0, 'a second run changes nothing')
  const titles = await w.db.query("select c.id, c.name, i.quantity, c.data from inventory i join content c on c.id = i.content_id where i.student_id = $1 and c.id like 'title-ch-%' order by c.name", [a])
  assert.deepEqual(titles.map(t => [t.name, t.quantity, t.data.lootable]), ['Certified Diagnostician', 'Keeper of Good Answers', 'The Dependable One'].map(n => [`${n} · Quarter 3 2026–27`, 1, false]))
  assert.deepEqual(await purse(w, a), before, 'no XP, no box, no salvage from any of them'); await assert.rejects(w.db.tx(q => craft(q, a, titles[0].id)), /earned another way/)
  const said = await w.db.query("select headline, body, payload from announcements where kind = 'achievement' and student_id = $1 and payload->>'automatic' = 'true'", [a]); assert.equal(said.length, 1, 'ten badges, one message'); assert.equal(said[0].payload.achievementIds.length, 10); assert.equal(said[0].payload.first, true); assert.match(said[0].headline, /10 BADGES/)
  // Taking a quarterly badge back takes its title too, also while it is worn; giving it again restores it once, without salvage.
  const id = quarterlyId(w.season, 'steady-quarter'), title = id.replace('ach-', 'title-'); await w.db.tx(q => equip(q, a, 'title', title)); await w.db.tx(q => takeBack(q, w.admin, a, id, 'Fictional reason'))
  assert.equal(await count(w, 'inventory where student_id = $1 and content_id = $2', [a, title]), 0); assert.equal(await count(w, "students where user_id = $1 and equipped ? 'title'", [a]), 0); assert.equal((await w.run(LAST)).awarded, 0)
  for (let i = 0; i < 2; i++) { await w.db.tx(q => awardAchievement(q, a, id, w.admin.id)) } assert.deepEqual(await w.db.query('select quantity from inventory where student_id = $1 and content_id = $2', [a, title]), [{ quantity: 1 }]); assert.deepEqual(await purse(w, a), before)
  // A title that is already there (however it got there) is not doubled and not turned into salvage.
  const other = w.students[1], poor = await purse(w, other); await w.db.tx(q => takeBack(q, w.admin, other, id, 'Fictional').catch(() => {})); await w.db.query("insert into inventory(student_id, content_id, source) values ($1,$2,'event') on conflict do nothing", [other, title])
  await w.db.tx(q => awardAchievement(q, other, id, w.admin.id)); assert.deepEqual(await w.db.query('select quantity from inventory where student_id = $1 and content_id = $2', [other, title]), [{ quantity: 1 }]); assert.deepEqual(await purse(w, other), poor)
  assert.equal(await count(w, "achievements_earned e join content c on c.id = e.achievement_id where e.student_id = $1 and e.note is null and c.id like 'ach-ch-%'", [a]), 1, 'every automatic award carries its explanation; only the one given by hand has none')
})

withWorld('a new quarter: old badges, titles and collections stay, progress starts at zero, nothing starts by itself', '8th', 2, async w => {
  const [a] = w.students; await w.on(SWITCHES, true)
  for (const days of WEEKS.slice(0, 5)) for (const day of days.slice(0, 3)) await w.check(day, { [a]: 3, [w.students[1]]: 0 })
  await w.xp(a, 'Great question', W(1)); await w.run(LAST)
  const had = await w.earned(a), all = (sql: string) => w.db.query(sql, [a]), E = 'select achievement_id, earned_at::text from achievements_earned where student_id = $1 order by 1', I = 'select content_id, quantity, source from inventory where student_id = $1 order by 1'
  const rows = await all(E), inv = await all(I); assert.ok(had.includes('ch-well-informed') && had.includes('ach-great-question'))
  await w.db.query("update inventory set first_acquired_at = $2 where student_id = $1 and source like 'achievement:%'", [a, at(W(4))])
  assert.ok(inv.some(i => i.content_id.startsWith('title-ch-'))); assert.equal((await evidence(w, end(9))).e.finds, 0, 'a title from a badge is not a find')
  const next = await w.quarter('Quarter 4: Fictional', '2027-03-11', '2027-05-21'); await w.db.tx(startApprovedQuarter)
  assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement'", [next]), 0, 'a new quarter alone creates no badges')
  assert.equal((await w.run('2027-04-30', next)).awarded, 0, 'the approval was for the quarter before'); assert.deepEqual([await all(E), await all(I)], [rows, inv])
  // An approval given while Quarter 4 runs waits for the quarter after it.
  await approve(w, '2027-04-01'); await w.db.tx(startApprovedQuarter); assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement'", [next]), 0, 'never the running quarter'); assert.ok((await lockedSettings(w.db, 'share')).next)
  await w.db.tx(q => cancelNextQuarter(q, w.admin)); assert.equal((await lockedSettings(w.db, 'share')).next, null)
  const q1 = await w.quarter('Quarter 1: Fictional', '2027-08-05', '2027-10-08'); await w.db.query("update seasons set created_at = '2027-05-25' where id = $1", [q1]); await approve(w, '2027-06-01')
  assert.equal((await w.db.tx(startApprovedQuarter))?.id, q1, 'prepared before the approval, but not begun yet'); assert.equal(await w.db.tx(startApprovedQuarter), null, 'once'); assert.equal((await lockedSettings(w.db, 'share')).next, null)
  assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement'", [q1]), 10)
  await w.xp(a, 'Bell work', W(3), w.teacher.id, 150); await w.xp(a, 'Bell work', '2027-08-09', w.teacher.id, 7); const fresh = await w.context('2027-08-13', q1)
  assert.equal((await readEvidence(w.db, fresh.quarter, fresh.room)).get(a)!.xp, 7, 'XP of the old quarter does not climb levels in the new one')
  await w.check('2027-08-10', { [a]: 3, [w.students[1]]: 1 }, { season: q1 }); await w.run('2027-08-13', q1)
  const now = await w.db.query("select achievement_id from achievements_earned where student_id = $1 and achievement_id like 'ach-ch-%-systems-check'", [a]); assert.equal(now.length, 2, 'the same badge of two quarters is two badges'); assert.ok(now.some(x => x.achievement_id === quarterlyId(q1, 'systems-check')))
})

withWorld('an approval belongs to the first quarter after it; when that one passed unused it expires', '7th', 1, async w => {
  await w.on(SWITCHES); await approve(w, '2027-02-01'); await w.db.tx(q => setSwitches(q, w.admin, { on: false }))
  const four = await w.quarter('Quarter 4: Fictional', '2027-03-11', '2027-05-21'); assert.equal(await w.db.tx(startApprovedQuarter), null, 'nothing starts while everything is off')
  await w.quarter('Quarter 1: Fictional', '2027-08-05', '2027-10-08'); await w.db.tx(q => setSwitches(q, w.admin, { on: true })); assert.equal(await w.db.tx(startApprovedQuarter), null); assert.equal((await lockedSettings(w.db, 'share')).next, null)
  assert.equal(await count(w, "content where id like 'ach-ch-%'"), 0); const [log] = await w.db.query("select entity_id from audit_log where action = 'achievements.approval-expired'"); assert.equal(log.entity_id, four)
})

withWorld('existing progression is untouched: awards by hand, automatic badges, XP and levels work as before', '7th', 1, async w => {
  const [a] = w.students; await w.on(PERMANENT)
  await w.db.tx(q => awardAchievement(q, a, 'ach-great-question', w.teacher.id, 'Fictional note')); const [row] = await w.db.query('select * from achievements_earned where student_id = $1', [a])
  await w.xp(a, 'Great question', W(1)); await w.run(end(1))
  const [same] = await w.db.query("select * from achievements_earned where student_id = $1 and achievement_id = 'ach-great-question'", [a]); assert.deepEqual(same, row, 'an award the teacher already gave keeps its date, giver and note')
  for (let i = 0; i < 10; i++) await w.db.tx(q => awardXp(q, { studentId: a, delta: 25, reason: 'Participation', actorId: w.teacher.id }))
  const e = await w.earned(a); for (const id of ['ach-first-xp', 'ach-level-3', 'ach-level-5']) assert.ok(e.includes(id), id)
  const [s] = await w.db.query('select xp, level from students where user_id = $1', [a]); assert.deepEqual([s.xp, s.level], [255, 6])
})

withWorld('calendar: closures, "No school" days, a shortened quarter and late enrollment lower the goals', '8th', 1, async w => {
  await w.enroll(W(6)); const target = async (i: number, key: string) => (await evidence(w, W(1), i)).p(key).target
  assert.deepEqual([await target(0, 'express-elevator'), await target(1, 'express-elevator'), await target(1, 'steady-quarter')], [12, 7, 4])
  for (const day of [...WEEKS[3], ...WEEKS[4]]) await w.db.query("insert into academic_calendar_exceptions(owner_id, day, kind, label, created_by) values ($1,$2,'weather-closure','Fictional',$1)", [w.teacher.id, day])
  const q = (await evidence(w, end(1))).c.quarter; assert.equal(q.days.length, 44 - 9); assert.equal(Math.max(...q.days.map(d => d.week)), 8, 'two closed weeks do not use up a week number'); assert.equal(await target(0, 'express-elevator'), 11)
  await w.db.query("insert into classroom_schedules(classroom_id, config, updated_by) values ($1,$2::jsonb,$3)", [w.room, JSON.stringify({ types: { standard: { start: '09:00', end: '09:45' }, wednesday: { start: '09:30', end: '10:00' } }, defaultType: 'standard', wednesdayType: 'wednesday', overrides: { [W(2)]: null }, holidays: [W(2, 1)] }), w.teacher.id])
  assert.equal((await evidence(w, end(1))).c.quarter.days.length, 44 - 11, 'a snow day set as "No school" is not a class day either')
  await w.db.query("update seasons set ends_on = '2027-02-19' where id = $1", [w.season]); assert.equal(await target(0, 'express-elevator'), 7)
})
