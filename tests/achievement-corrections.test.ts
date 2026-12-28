// Regression tests of the four corrections after the independent Sprint 1 acceptance:
//   1  Bell Work always goes first          2  quarterly badges start only with the approved change of quarter
//   3  only a teacher cancels a lesson check   4  typing weeks are counted by quarter and week
// Fictional students only. Everything about locks needs PostgreSQL 17 (TEST_DATABASE_URL); in memory there is one connection.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import type { Queryable } from '../src/lib/db.ts'
import { launchFromBank, control, controlSet, submit } from '../src/lib/cfu/server.ts'
import { checkNotes, setCancelled } from '../src/lib/cfu/cancel.ts'
import { assertClassroom } from '../src/lib/access.ts'
import { awardAchievement, setObjectiveStatus } from '../src/lib/game/engine.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { schoolInstant } from '../src/lib/bell-work/schedule.ts'
import { bellWork } from '../src/lib/achievements/bell-guard.ts'
import { bounded, Deferred, gaveWay, LOCK_MS, SILENT_MS, STATEMENT_MS, STUDENT_MS } from '../src/lib/achievements/bounded.ts'
import { BUDGET_MS, catchUp, checkNow, RUNNER_SECONDS } from '../src/lib/achievements/catch-up.ts'
import { approveNextQuarter } from '../src/lib/achievements/control.ts'
import { lockedSettings, progressOf, settleClass, startQuarterBadges, writeSettings } from '../src/lib/achievements/engine.ts'
import { readEvidence, readSeasons } from '../src/lib/achievements/evidence.ts'
import { SWITCHES } from '../src/lib/achievements/texts.ts'
import { teacherView } from '../src/lib/achievements/view.ts'
import { addDays } from '../src/lib/calendar/academic-model.ts'
import { saveCalendarRecord } from '../src/lib/season/calendar-write.ts'
import { generateWeeks } from '../src/lib/season/calendar.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import { END, HOLIDAYS, ours, START, WEEKS, world, type World } from './helpers-achievements.ts'

const D = (week: number, day = 0) => WEEKS[week - 1][day], T = (day: string, time: string) => schoolInstant(day, time)
const real = !!process.env.TEST_DATABASE_URL, noPg: string | false = real ? false : 'needs a second connection (PostgreSQL)'
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), G = 'ach-great-question'
type Opt = { grade?: '6th' | '7th' | '8th'; size?: number; skip?: string | false }
const withWorld = (name: string, { grade = '8th', size = 2, skip = false }: Opt, fn: (w: World) => Promise<void>) => test(name, { skip }, async () => { const w = await world(grade, size); try { await fn(w) } finally { await w.close() } })
const count = async (w: World, sql: string, p: unknown[] = []) => (await w.db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n
const automatic = (w: World) => count(w, 'achievements_earned where student_id = any($1::uuid[]) and awarded_by is null and achievement_id = $2', [w.students, G])

// ---------------------------------------------------------------- 1 Bell Work goes first

const SCHEDULE = { types: { standard: { start: '09:00', end: '09:45' }, wednesday: { start: '09:00', end: '09:45' } }, defaultType: 'standard', wednesdayType: 'wednesday', overrides: {}, holidays: [] }
/** One class with a period from 9:00 to 9:45, and everybody has earned a badge on the first day. */
async function due(w: World) {
  await w.db.query('update classrooms set active = false where id <> $1', [w.room]); await w.db.query('insert into classroom_schedules(classroom_id, config, updated_by) values ($1,$2::jsonb,$3)', [w.room, JSON.stringify(SCHEDULE), w.teacher.id])
  await w.on([G]); await w.db.tx(async q => writeSettings(q, { ...await lockedSettings(q, 'update'), since: '2026-12-20T12:00:00.000Z' })); for (const s of w.students) await w.xp(s, 'Great question', D(1))
}
/** Bell Work of the class with real times of that day, or of another date. */
async function session(w: World, day: string, opens: string, deadline: string, closes: string, closeDay = day) {
  const [s] = await w.db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,$3,'{"body":{}}',$4,$5,$6,$7) returning id`, [w.room, w.season, day, T(day, opens), T(day, deadline), T(closeDay, closes), w.teacher.id])
  for (const id of w.students) await w.db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at) values ($1,$2,$3,$4,$5)', [s.id, id, w.room, T(day, deadline), T(closeDay, closes)])
  return s.id as string
}
const own = (w: World, s: string, student: string, day: string, closes: string) => w.db.query('update bell_roster set deadline = $3, closes_at = $3 where session_id = $1 and student_id = $2', [s, student, T(day, closes)])
/** Nothing at any of the given times, everything once at the last one. */
async function quietUntil(w: World, day: string, times: string[], after: string) {
  for (const t of times) { assert.equal(await catchUp(w.db, T(day, t)), null, `${t}: somebody can hand in Bell Work`); await assert.rejects(checkNow(w.db, w.room, w.teacher.id, T(day, t)), /Bell Work can still be handed in/, `${t}: also not by hand`); assert.equal(await automatic(w), 0) }
  const r = await catchUp(w.db, T(day, after)); assert.deepEqual([r?.awarded, r?.done], [w.students.length, true], `${after}: a normal visit goes on`); assert.equal(await catchUp(w.db, T(day, after)), null); assert.equal(await automatic(w), w.students.length)
}

withWorld('the whole ordinary window is kept free, also the late part after the deadline', {}, async w => {
  // Bell Work of a class without a schedule and without anybody on its list yet, so nothing but the class window itself protects it.
  await due(w); const [other] = await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id, active) values ('Second fictional class','7th','8','7th',$1,false) returning id", [w.teacher.id])
  await w.db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,$3,'{"body":{}}',$4,$5,$6,$7)`, [other.id, w.season, D(1), T(D(1), '10:20'), T(D(1), '10:35'), T(D(1), '11:00'), w.teacher.id])
  await quietUntil(w, D(1), ['10:19', '10:30', '10:36', '10:50', '10:59', '11:01'], '11:03')
})
withWorld('planned Bell Work that nobody has opened yet is kept free for the whole period', {}, async w => {
  await due(w); const second = async () => (await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Second fictional class','7th','8','7th',$1) returning id", [w.teacher.id]))[0].id
  await w.db.query('insert into classroom_schedules(classroom_id, config, updated_by) values ($1,$2::jsonb,$3)', [await second(), JSON.stringify({ ...SCHEDULE, types: { standard: { start: '11:00', end: '11:40' }, wednesday: { start: '11:00', end: '11:40' } } }), w.teacher.id])
  for (const t of ['10:44', '10:59', '11:06', '11:20', '11:39', '11:41']) assert.equal(await catchUp(w.db, T(D(1), t)), null, t); assert.equal((await catchUp(w.db, T(D(1), '11:43')))!.awarded, 2)
})
withWorld('an approved longer time for one student keeps the time free for everybody', {}, async w => {
  await due(w); const s = await session(w, D(1), '09:00', '09:05', '09:45'); await own(w, s, w.students[0], D(1), '12:30'); await quietUntil(w, D(1), ['09:50', '11:00', '12:29', '12:31'], '12:33')
})
withWorld('a makeup session of an earlier day keeps the time free', {}, async w => {
  await due(w); const s = await session(w, D(1), '09:00', '09:05', '09:45'); await own(w, s, w.students[1], D(1, 1), '14:00'); await quietUntil(w, D(1, 1), ['10:00', '13:59', '14:01'], '14:03')
})
withWorld('an own window over several days protects its student all the time and does not stop everybody else for days', { size: 3 }, async w => {
  await due(w); const s = await session(w, D(1), '09:00', '09:05', '09:45'), [a, b, c] = w.students; await own(w, s, a, D(1, 2), '15:00')
  const r = await catchUp(w.db, T(D(1), '10:00')); assert.deepEqual([r!.awarded, r!.left, r!.done], [2, 1, false]); assert.ok(!(await w.earned(a)).includes(G)); for (const x of [b, c]) assert.ok((await w.earned(x)).includes(G))
  assert.equal((await catchUp(w.db, T(D(1, 1), '10:00')))!.awarded, 0, 'the next day too'); assert.equal(await catchUp(w.db, T(D(1, 2), '12:00')), null, 'its last day: nobody'); assert.equal((await catchUp(w.db, T(D(1, 2), '15:03')))!.awarded, 1); assert.equal(await automatic(w), 3)
})
withWorld('the guard uses the times submitBell uses: revisions, technical problems and excused students included', {}, async w => {
  const now = Date.now(), iso = (min: number) => new Date(now + min * 60_000).toISOString(), [a, b] = w.students, state = (id: string) => w.db.tx(q => bellWork(q, { ahead: 0 }, [], id))
  const [s] = await w.db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,'2027-01-05','{"body":{}}',$3,$4,$5,$6) returning id`, [w.room, w.season, iso(-90), iso(-80), iso(-60), w.teacher.id])
  for (const id of [a, b]) await w.db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at) values ($1,$2,$3,$4,$5)', [s.id, id, w.room, iso(-80), iso(-60)])
  const send = (id: string, version: number) => w.db.tx(q => submitBell(q, { id, role: 'student' } as never, s.id, `Fictional answer ${version}`, version))
  await assert.rejects(send(a, 0)); assert.deepEqual([(await state(a)).mine, (await state(b)).mine], [false, false], 'closed for everybody')
  await w.db.tx(q => attendanceAction(q, w.teacher, { sessionId: s.id, ids: [a], kind: 'timing', note: 'Fictional', deadline: iso(20), closesAt: iso(2 * 1440) }))
  await send(a, 0); await send(a, 1); assert.deepEqual([(await state(a)).mine, (await state(b)).mine], [true, false], 'a revision is possible, so the window is still open'); await assert.rejects(send(b, 0))
})
withWorld('Bell Work that opens during an evaluation stops it at once, and nobody loses or doubles anything', { size: 4 }, async w => {
  await due(w); let n = 0; const day = D(1), c = await w.context(day), bell = (ahead: number) => (q: Queryable, student: string) => bellWork(q, { ahead }, [], student), ahead = T(day, '10:00').getTime() - Date.now()
  const r = await settleClass(w.db, c, { bell: bell(ahead), beforeAward: async () => { if (++n === 3) await session(w, day, '10:00', '10:05', '10:30') } })
  assert.deepEqual([r.awarded, r.left, r.paused, r.failed], [2, 2, true, 0]); assert.equal(await automatic(w), 2)
  assert.equal(await catchUp(w.db, T(day, '10:20')), null); assert.equal((await catchUp(w.db, T(day, '10:33')))!.awarded, 2); assert.equal(await automatic(w), 4); assert.equal(await count(w, "announcements where payload->>'automatic' = 'true'"), 4)
})
withWorld('opened between the award and its saving: everything of that student is taken back and follows later', { size: 1 }, async w => {
  await due(w); const c = await w.context(D(1)), now = new Date(); let asked = 0
  const r = await settleClass(w.db, c, { bell: async () => ({ now, open: ++asked === 2, mine: false }) }); assert.deepEqual([asked, r.awarded, r.paused, r.left], [2, 0, true, 1])
  assert.deepEqual([await automatic(w), await count(w, "announcements where payload->>'automatic' = 'true'"), await count(w, "audit_log where action = 'achievement.auto'")], [0, 0, 0]); assert.equal((await settleClass(w.db, c)).awarded, 1)
})
withWorld('an evaluation that broke off frees its place by itself; its class follows after the lease', { size: 1 }, async w => {
  assert.ok(RUNNER_SECONDS * 1000 >= 2 * BUDGET_MS && RUNNER_SECONDS <= 60, 'longer than an evaluation, but no more than a minute')
  await due(w); const at = (t: string) => T(D(1), t)
  await w.db.query("insert into login_attempts(bucket, attempted_at) values ('achievements:runner', $1)", [at('10:00')]); const later = new Date(at('10:00').getTime() + (RUNNER_SECONDS - 1) * 1000)
  assert.equal(await catchUp(w.db, later), null, 'somebody may still be working'); assert.equal((await catchUp(w.db, new Date(later.getTime() + 2000)))!.awarded, 1)
  assert.equal(await count(w, "login_attempts where bucket = 'achievements:runner' and attempted_at > $1::timestamptz", [later]), 0, 'a finished evaluation leaves its place')
})

withWorld('real clock: an evaluation that waits for a busy student gives way, and an answer sent in meanwhile is saved at once', { size: 2, skip: noPg }, async w => {
  const [first, second] = [...w.students].sort(), iso = (min: number) => new Date(Date.now() + min * 60_000).toISOString(); await w.on([G]); for (const s of w.students) await w.xp(s, 'Great question', D(1))
  const [s] = await w.db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,'2027-01-05','{"body":{}}',$3,$4,$5,$6) returning id`, [w.room, w.season, iso(60), iso(70), iso(100), w.teacher.id])
  for (const id of w.students) await w.db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at) values ($1,$2,$3,$4,$5)', [s.id, id, w.room, iso(70), iso(100)])
  const c = await w.context(D(1)); let free!: () => void, on!: () => void; const locked = new Promise<void>(r => { on = r }), released = new Promise<void>(r => { free = r })
  // The settings stay locked, like a save that takes long: the evaluation holds a student and wants the settings.
  const holder = w.db.tx(async q => { await q.query('select 1 from settings where id = 1 for update'); on(); await released }); await locked
  const began = Date.now(), run = settleClass(w.db, c, { until: began + BUDGET_MS, bell: (q, student) => bellWork(q, { ahead: 0 }, [], student) }).then(r => ({ r, took: Date.now() - began }))
  await sleep(50); await w.db.query('update bell_sessions set opens_at = clock_timestamp() where id = $1', [s.id])
  const sent = Date.now(); await w.db.tx(q => submitBell(q, { id: first, role: 'student' } as never, s.id, 'Fictional answer', 0)); const waited = Date.now() - sent, { r, took } = await run; free(); await holder
  assert.ok(waited < 1_500, `the answer waited ${waited} ms`); assert.ok(took < BUDGET_MS, `the evaluation took ${took} ms`); assert.deepEqual([r.awarded, r.failed], [0, 0]); assert.equal(r.left, 2)
  await w.db.query('update bell_sessions set opens_at = $2, deadline = $3, closes_at = $3 where id = $1', [s.id, iso(-60), iso(-30)]); await w.db.query('update bell_roster set deadline = $2, closes_at = $2 where session_id = $1', [s.id, iso(-30)])
  assert.equal((await settleClass(w.db, c, { bell: (q, student) => bellWork(q, { ahead: 0 }, [], student) })).awarded, 2); assert.ok((await w.earned(second)).includes(G))
})
withWorld('a class in which every student is busy: skipped in a moment, finished by the next visit', { size: 6, skip: noPg }, async w => {
  await due(w); const began = Date.now(), at = T(D(1), '10:00')
  const r = await w.db.tx(async q => { await q.query('select 1 from students where user_id = any($1::uuid[]) order by user_id for update', [w.students]); return { r: await catchUp(w.db, at), took: Date.now() - began } })
  assert.deepEqual([r.r!.awarded, r.r!.left, r.r!.failed], [0, 6, 0]); assert.ok(r.took < 2_500, `${r.took} ms`); assert.equal((await catchUp(w.db, at))!.awarded, 6, 'at once, without waiting for a lease')
})
withWorld('forty visits and thirty answers in the same moment: one evaluation, no deadlock, every answer saved once', { size: 30, skip: noPg }, async w => {
  await due(w); const at = T(D(1), '10:00'), iso = (min: number) => new Date(Date.now() + min * 60_000).toISOString()
  const [s] = await w.db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,'2027-01-05','{"body":{}}',$3,$4,$5,$6) returning id`, [w.room, w.season, iso(-1), iso(10), iso(30), w.teacher.id])
  for (const id of w.students) await w.db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at) values ($1,$2,$3,$4,$5)', [s.id, id, w.room, iso(10), iso(30)])
  // The visits use the clock of another day, so the evaluation really runs while the answers arrive: the hardest case for the locks.
  const slowest: number[] = [], answers = w.students.map(async id => { const b = Date.now(); await w.db.tx(q => submitBell(q, { id, role: 'student' } as never, s.id, 'Fictional answer', 0)); slowest.push(Date.now() - b) })
  const visits = await Promise.all(Array.from({ length: 40 }, () => catchUp(w.db, at))); await Promise.all(answers); assert.ok(visits.filter(Boolean).length <= 2, `${visits.filter(Boolean).length} evaluations`)
  for (let i = 0; i < 5 && await automatic(w) < 30; i++) await catchUp(w.db, at)
  assert.equal(await automatic(w), 30); assert.equal(await count(w, 'bell_responses where session_id = $1', [s.id]), 30); assert.ok(Math.max(...slowest) < 5_000, `slowest answer ${Math.max(...slowest)} ms`)
  assert.equal(await count(w, "announcements where payload->>'automatic' = 'true'"), 30); assert.equal(await count(w, "xp_events where student_id = any($1::uuid[]) and reason = 'Great question'", [w.students]), 30)
})
withWorld('limits: a lock wait and a long statement end early, belong to one transaction only, and are no failure', { size: 1, skip: noPg }, async w => {
  assert.ok(LOCK_MS < 1_000 && STUDENT_MS + STATEMENT_MS < 2_000 && STUDENT_MS + STATEMENT_MS < BUDGET_MS, 'never longer than the deadlock check, two seconds, or the budget')
  const err = async (fn: () => Promise<unknown>) => { const b = Date.now(); try { await fn() } catch (e) { return { e, ms: Date.now() - b } } assert.fail('no limit') }
  const slow = await err(() => bounded(w.db, { until: Date.now() + 5_000 }, q => q.query('select pg_sleep(3)'))); assert.ok(slow.e instanceof Deferred && slow.ms < 1_500)
  const busy = await w.db.tx(async q => { await q.query('select 1 from settings for update'); return err(() => bounded(w.db, { until: Date.now() + 9_000, statement: 6_000 }, x => x.query('select 1 from settings for update'))) }); assert.ok(gaveWay(busy.e) && busy.ms < 1_000)
  // A server function that freezes while it holds a student: the database ends its transaction, so nobody waits for it for long.
  const [a] = w.students, frozen = bounded(w.db, { until: Date.now() + 20_000 }, async q => { await q.query('select 1 from students where user_id = $1 for update', [a]); await sleep(SILENT_MS + 1_500); await q.query('select 1') }).then(() => 'saved', () => 'ended')
  await sleep(200); const began = Date.now(); await w.xp(a, 'Great question', D(1)); assert.ok(Date.now() - began < SILENT_MS + 1_000, `${Date.now() - began} ms`); assert.equal(await frozen, 'ended')
  const after = await Promise.all(Array.from({ length: 10 }, () => w.db.query("select current_setting('lock_timeout') as l, current_setting('statement_timeout') as s, current_setting('idle_in_transaction_session_timeout') as i"))); assert.ok(after.every(r => r[0].l === '0' && r[0].s === '0' && r[0].i === '0'), 'no limit stays on a connection that others use'); assert.equal(gaveWay(new Error('something else')), false)
})

// ---------------------------------------------------------------- 2 the change of quarter

const QUARTER4 = { name: 'Quarter 4: Fictional', theme: 'Fictional', startsOn: '2027-03-11', endsOn: '2027-05-21', copyObjectives: false, carryXp: false }
const opened = async (w: World) => (await lockedSettings(w.db, 'share')).opened.map(o => o.id), rows = (w: World) => count(w, "content where id like 'ach-ch-%' or id like 'title-ch-%'")
const move = async (w: World, start: string, end: string) => {
  const [s] = await w.db.query('select name, starts_on::text as start, ends_on::text as "end" from seasons where id = $1', [w.season])
  const config = { holidays: HOLIDAYS.filter(h => h >= start && h <= end), weeks: generateWeeks(start, HOLIDAYS), paused: false, override: null, floorOverrides: {}, bossOverrides: {} }
  await w.db.query('delete from season_calendars where season_id = $1', [w.season]); await w.db.tx(q => saveCalendarRecord(q, w.admin, w.grade, config as never, { name: s.name, start, end }, { calendar: null, info: s as never }))
}

withWorld('editing the dates of the running quarter never starts the badges approved for the next one', { size: 1 }, async w => {
  await due(w); await w.on(SWITCHES); await w.db.tx(q => approveNextQuarter(q, w.admin)); const approval = (await lockedSettings(w.db, 'share')).next; assert.equal(approval!.from, w.season)
  for (const [start, end] of [['2027-02-08', '2027-04-30'], [START, '2027-04-02'], ['2027-01-11', '2027-03-26']] as const) {
    await move(w, start, end); for (const day of [START, D(3), addDays(END, 3), '2027-03-20']) { await catchUp(w.db, T(day, '18:00')); await checkNow(w.db, w.room, w.teacher.id, T(day, '19:00')) }
    assert.deepEqual([await rows(w), await opened(w)], [0, []], `${start} to ${end}`); assert.deepEqual((await lockedSettings(w.db, 'share')).next, approval, 'the approval still waits for the next quarter')
  }
  const { id } = await w.db.tx(q => startSeason(q, w.admin as never, QUARTER4)); assert.deepEqual([await rows(w), await opened(w)], [13, [id]]); assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement'", [id]), 10)
  assert.equal(await count(w, "content where id like '%boss-down%' or id like '%clean-sweep%' or name like 'Boss Cleanup Crew%'"), 0, 'the three boss rewards stay inactive')
  const [log] = await w.db.query("select actor_id, entity_id, metadata->>'approvedIn' as approved from audit_log where action = 'achievements.quarter-start'"); assert.deepEqual(log, { actor_id: w.admin.id, entity_id: id, approved: w.season })
})
withWorld('an approval given in another quarter is never used for this one', { size: 1 }, async w => {
  await w.on(SWITCHES); const [{ id: older }] = await w.db.query('select id from seasons where id <> $1 limit 1', [w.season])
  await w.db.tx(async q => writeSettings(q, { ...await lockedSettings(q, 'update'), next: { at: '2027-02-01T12:00:00.000Z', by: w.admin.id, from: older } }))
  const { id } = await w.db.tx(q => startSeason(q, w.admin as never, QUARTER4)), a = await lockedSettings(w.db, 'share'); assert.deepEqual([await rows(w), a.next, a.opened], [0, null, []])
  const [log] = await w.db.query("select entity_id, metadata->>'approvedIn' as approved from audit_log where action = 'achievements.approval-expired'"); assert.deepEqual(log, { entity_id: id, approved: older })
  // A quarter that is not the running one can never be started either.
  await w.db.tx(q => approveNextQuarter(q, w.admin)); assert.equal(await w.db.tx(q => startQuarterBadges(q, w.season, older)), null); assert.equal(await rows(w), 0)
})
withWorld('asking again changes nothing, and everything earned before stays exactly as it was', { size: 2 }, async w => {
  const [a] = w.students; await w.on(SWITCHES, true); for (const days of WEEKS.slice(0, 6)) for (const day of days.slice(0, 3)) await w.check(day, { [a]: 3, [w.students[1]]: 1 })
  for (const d of WEEKS[2]) await w.xp(a, 'Bell work', d, w.teacher.id, 100); await w.run(END); await w.db.tx(q => awardAchievement(q, a, 'ach-helpful-crawler', w.teacher.id, 'Fictional'))
  const snapshot = async () => [await w.db.query('select achievement_id, earned_at::text, awarded_by, note from achievements_earned order by student_id, achievement_id'), await w.db.query('select student_id, content_id, quantity from inventory order by 1, 2'), await w.db.query('select student_id, sum(delta)::int from xp_events group by 1 order by 1')]
  const before = await snapshot(); assert.ok((before[1] as { content_id: string }[]).some(x => x.content_id.startsWith('title-ch-')))
  await w.db.tx(q => approveNextQuarter(q, w.admin)); await w.db.tx(q => approveNextQuarter(q, w.admin)); const { id } = await w.db.tx(q => startSeason(q, w.admin as never, QUARTER4)), a1 = await lockedSettings(w.db, 'share')
  assert.deepEqual(await snapshot(), before); for (let i = 0; i < 3; i++) assert.equal(await w.db.tx(q => startQuarterBadges(q, id, w.season)), null); assert.deepEqual(await lockedSettings(w.db, 'share'), a1, 'not even a new version'); assert.equal(await count(w, "content where season_id = $1 and kind = 'achievement'", [id]), 10)
  assert.equal(await count(w, "audit_log where action = 'achievements.quarter-start' and entity_id = $1", [id]), 1)
})
withWorld('without a running quarter there is nothing to approve; a failed change of quarter keeps the approval', { size: 1 }, async w => {
  await w.on(SWITCHES); await w.db.tx(q => approveNextQuarter(q, w.admin)); const before = await lockedSettings(w.db, 'share')
  await assert.rejects(w.db.tx(async q => { await startSeason(q, w.admin as never, QUARTER4); throw Error('fictional connection loss') }), /fictional/); assert.deepEqual([await lockedSettings(w.db, 'share'), await rows(w)], [before, 0])
  await w.db.tx(q => q.query("update settings set config = jsonb_set(config, '{achievements,next}', 'null')")); await w.db.query("update seasons set status = 'archived'"); await assert.rejects(w.db.tx(q => approveNextQuarter(q, w.admin)), /No quarter is running/)
})
test('only the change of quarter can start quarterly badges: no visit, page, script or deployment refers to it', () => {
  const files = (dir: string): string[] => readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap(f => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.tsx?$/.test(f.name) ? [`${dir}/${f.name}`] : []))
  const using = (name: string) => files('src').filter(f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes(name)).sort()
  assert.deepEqual(using('startQuarterBadges'), ['src/lib/achievements/engine.ts', 'src/lib/season/rollover.ts']); assert.deepEqual(using('createQuarterRows'), ['src/lib/achievements/engine.ts'])
})

// ---------------------------------------------------------------- 3 lesson checks

const ids = (w: World, day: string) => w.db.query<{ id: string }>("select id from live_questions where classroom_id = $1 and (created_at at time zone 'America/Indiana/Indianapolis')::date = $2::date order by curriculum_order", [w.room, day]).then(r => r.map(x => x.id))
const progress = async (w: World, student: string, through = END) => { const c = await w.context(through), e = (await readEvidence(w.db, c.quarter, c.room)).get(student)!, p = progressOf({ ...c, opened: true }, e); return { e, of: (key: string) => { const x = p.find(y => y.id.endsWith(`-${key}`))!; return [x.have, x.target, x.offered] } } }

withWorld('three classmates absent: the student who answered gets the full credit, and nobody absent is charged', { size: 4 }, async w => {
  await w.on(SWITCHES, true); const [a, b, c, d] = w.students; await w.check(D(1), { [a]: 3, [b]: null, [c]: null, [d]: null }); await w.attend(D(1), { [b]: 'absent', [c]: 'absent' })
  assert.deepEqual((await progress(w, a)).e.checks, [{ date: D(1), answered: true, correct: 3, questions: 3 }]); assert.equal((await progress(w, a, D(1))).of('good-answer')[0], 3); await w.run(D(1)); assert.ok((await w.earned(a)).includes('ch-systems-check'))
  const [note] = await checkNotes(w.db, [w.room], D(1)); assert.deepEqual([note.here, note.answered, note.low, note.cancelled], [2, 1, false, false], 'one of the two who were there answered')
  for (const [n, day] of WEEKS.slice(1, 6).entries()) await w.check(day[0], { [a]: 2, [b]: 1, [c]: n ? 1 : null, [d]: 0 })
  assert.deepEqual([(await progress(w, b)).of('full-diagnostics')[0], (await progress(w, a)).of('full-diagnostics')[0]], [5, 6]); assert.ok(Number((await progress(w, b)).of('full-diagnostics')[1]) <= 5, 'the check of the absent day is not in the goal')
})
withWorld('low participation is a hint for the teacher and changes nothing', { size: 6 }, async w => {
  await w.on(SWITCHES, true); const [a, ...rest] = w.students, none = Object.fromEntries(rest.map(s => [s, null])); await w.check(D(1), { [a]: 3, ...none }); await w.check(D(1, 1), { [a]: null, ...none }); await w.check(D(1, 2), { [a]: 1, [rest[0]]: 1, ...Object.fromEntries(rest.slice(1).map(s => [s, null])) })
  const notes = await checkNotes(w.db, [w.room], D(1)); assert.deepEqual(notes.map(n => [n.date, n.answered, n.here, n.low]), [[D(1, 2), 2, 6, false], [D(1, 1), 0, 6, true], [D(1), 1, 6, true]])
  assert.equal((await progress(w, a)).e.checks.length, 3, 'all three count'); assert.equal(await count(w, "audit_log where action in ('cfu.cancel','cfu.restore')"), 0)
  assert.deepEqual((await checkNotes(w.db, [w.room], D(1, 1))).length, 2, 'only since the given day'); assert.deepEqual(await checkNotes(w.db, [], D(1)), [])
  const v = await teacherView(w.db, w.teacher, T(D(1, 3), '18:00')); assert.deepEqual(v.checks.map(c => c.date), [D(1, 1), D(1)]); assert.equal((await teacherView(w.db, w.teacher, T(D(5), '18:00'))).checks.length, 0, 'gone by itself after two weeks')
})
withWorld('a small class, one student, and somebody who came later', { size: 1 }, async w => {
  await w.on(SWITCHES, true); const [a] = w.students; await w.check(D(1), { [a]: 3 }); await w.run(D(1)); assert.ok((await w.earned(a)).includes('ch-systems-check')); assert.equal((await checkNotes(w.db, [w.room], D(1)))[0].low, false)
  const late = await w.enroll(D(4)); await w.check(D(4), { [a]: null, [late]: 2 }); const p = await progress(w, late); assert.deepEqual(p.e.checks, [{ date: D(4), answered: true, correct: 2, questions: 3 }], 'checks before the enrollment are not owed'); assert.equal((await progress(w, a)).e.checks.length, 2)
})
withWorld('the teacher cancels: it counts for nobody, answers and XP stay, it is documented, and it can be taken back', { size: 3 }, async w => {
  await w.on(SWITCHES, true); const [a, b, c] = w.students; await w.check(D(1), { [a]: 3, [b]: 0, [c]: null }); await w.check(D(2), { [a]: 3, [b]: 3, [c]: 1 }); const [q1, , q3] = await ids(w, D(1)), set = (await w.db.query('select objective_set_id as id from live_questions where id = $1', [q1]))[0].id
  const kept = () => Promise.all([count(w, 'live_responses'), count(w, 'xp_events'), count(w, 'live_roster')]), before = await kept(), cancel = (id: string, on: boolean) => w.db.tx(q => setCancelled(q, w.teacher.id, id, on))
  assert.deepEqual(await Promise.all([a, b, c].map(async s => (await progress(w, s)).e.checks.length)), [2, 2, 2])
  assert.deepEqual([await cancel(q3, true), await cancel(q1, true)], [{ changed: true }, { changed: false }], 'any question stands for the whole check; twice is once')
  for (const s of [a, b, c]) assert.deepEqual((await progress(w, s)).e.checks.map(x => x.date), [D(2)], 'for nobody, neither for nor against'); assert.deepEqual(await kept(), before)
  const log = await w.db.query("select actor_id, action, entity_type, entity_id, metadata from audit_log where action like 'cfu.%' and action in ('cfu.cancel','cfu.restore') order by id"); assert.equal(log.length, 1)
  assert.deepEqual([log[0].actor_id, log[0].entity_id, log[0].metadata.classroom, log[0].metadata.season, log[0].metadata.roster, log[0].metadata.answered], [w.teacher.id, set, w.room, w.season, 3, 2])
  assert.deepEqual((await checkNotes(w.db, [w.room], D(1))).map(n => [n.date, n.cancelled, n.low]), [[D(2), false, false], [D(1), true, false]])
  assert.deepEqual(await cancel(q1, false), { changed: true }); assert.equal((await progress(w, a)).e.checks.length, 2); assert.deepEqual(await cancel(q1, false), { changed: false })
  await cancel(q1, true); assert.equal((await progress(w, a)).e.checks.length, 1, 'the newest decision counts'); await assert.rejects(cancel(crypto.randomUUID(), true), /not found/)
})
withWorld('a badge that was awarded before stays, and the teacher sees that its records changed', { size: 2 }, async w => {
  await w.on(SWITCHES, true); const [a] = w.students; await w.check(D(1), { [a]: 3, [w.students[1]]: null }); await w.run(D(1)); assert.ok((await w.earned(a)).includes('ch-systems-check'))
  const [q1] = await ids(w, D(1)); await w.db.tx(q => setCancelled(q, w.teacher.id, q1, true)); await w.run(D(2)); assert.ok((await w.earned(a)).includes('ch-systems-check'), 'nothing is taken away by itself')
  const v = await teacherView(w.db, w.teacher, T(D(2), '18:00')); assert.deepEqual(v.look.map(l => [l.student, l.name]), [[a, 'Systems Check']])
})
withWorld('ending, archiving and replacing a check are not cancelling; cancelling an open one ends it for the students', { size: 2 }, async w => {
  await w.on(SWITCHES, true); const [a] = w.students, [lesson, other] = await w.db.query("select lesson_id as id from cfu_questions q join cfu_lessons l on l.id = q.lesson_id where l.grade = 8 and q.kind <> 'short' group by lesson_id having count(*) >= 3 order by 1 limit 2")
  const launch = (id = lesson.id) => w.db.tx(q => launchFromBank(q, w.teacher.id, w.room, id, null)), members = (id: string) => w.db.query('select id, status, canonical_answer from live_questions where objective_set_id = (select objective_set_id from live_questions where id = $1) order by curriculum_order', [id])
  const answer = async (id: string) => { const [m] = await members(id); await w.db.tx(q => submit(q, a, m.id, { round: 1, attempt: 1, answer: m.canonical_answer })) }, checks = async () => { const c = await w.context(START); await w.db.query('update live_questions set created_at = $1', [T(D(1), '11:00')]); return (await readEvidence(w.db, c.quarter, c.room)).get(a)!.checks.length }
  const one = await launch(); await answer(one); await w.db.tx(q => controlSet(q, w.teacher.id, one, 'archive')); assert.equal(await checks(), 1, 'archived: it was held'); const two = await launch(); await answer(two); assert.equal(await checks(), 1, 'the second one is open')
  const three = await launch(other.id); await answer(three); assert.equal(await checks(), 2, 'replaced by the third: it was held')
  await w.db.tx(q => setCancelled(q, w.teacher.id, three, true)); assert.deepEqual((await members(three)).map(m => m.status), (await members(three)).map(() => 'archived')); assert.equal(await checks(), 2, 'the cancelled one is not')
  await w.db.tx(q => control(q, w.teacher.id, two, 'archive').catch(() => {})); assert.equal(await count(w, "audit_log where action = 'cfu.cancel'"), 1)
})
withWorld('only the teacher of the class or an administrator can cancel', { size: 1 }, async w => {
  await w.check(D(1), { [w.students[0]]: 3 }); const [other] = await w.db.query("insert into app_users(role, username, display_name) values ('teacher','fictional.other','Fictional Other') returning id")
  await assert.rejects(assertClassroom(w.db, { ...w.teacher, id: other.id } as never, w.room), /do not have access/); await assertClassroom(w.db, w.teacher, w.room); await assertClassroom(w.db, w.admin, w.room)
  // The server action checks the owner of the question's class before it does anything.
  const src = readFileSync(new URL('../src/app/actions/cfu.ts', import.meta.url), 'utf8'), at = (s: string) => { const i = src.indexOf(s); assert.ok(i > 0, s); return i }; assert.ok(at('await ownQuestion(q, user, input.id)') < at('setCancelled(q, user.id, input.id')); assert.match(src.slice(at('async function ownQuestion'), at('async function ownQuestion') + 500), /assertClassroom/)
  assert.deepEqual(readFileSync(new URL('../src/lib/cfu/cancel.ts', import.meta.url), 'utf8').match(/delete from|update live_/g), null, 'nothing is deleted or rewritten')
})
withWorld('two people cancel and restore in the same moment: one order, one clear result', { size: 1 }, async w => {
  await w.check(D(1), { [w.students[0]]: 3 }); const [q1, q2] = await ids(w, D(1)); const r = await Promise.all([q1, q2, q1, q2].map(id => w.db.tx(q => setCancelled(q, w.teacher.id, id, true)))); assert.equal(r.filter(x => x.changed).length, 1); assert.equal(await count(w, "audit_log where action = 'cfu.cancel'"), 1)
})
test('what the student reads names the only two reasons a lesson check does not count', () => {
  const src = readFileSync(new URL('../src/lib/achievements/texts.ts', import.meta.url), 'utf8'); assert.match(src, /absent or excused, and checks your teacher cancelled, do not count/); assert.doesNotMatch(readFileSync(new URL('../src/lib/achievements/evidence.ts', import.meta.url), 'utf8'), /\* 3 >=|roster \/ 3/)
})

// ---------------------------------------------------------------- 4 typing weeks of all quarters

const goal = async (w: World, week: number, season = w.season, due: string | null = D(week, WEEKS[week - 1].length - 1)) => (await w.db.query("insert into objectives(season_id, grade, floor_number, title, category, due_on) values ($1,$2,$3,'Fictional typing','Typing practice',$4) returning id", [season, w.grade, week, due]))[0].id as string
const verify = async (w: World, id: string, who: string[], status: 'complete' | 'excused', on: string) => { await w.db.tx(q => setObjectiveStatus(q, id, who, status, w.teacher.id)); await w.db.query('update objective_progress set verified_at = $2 where objective_id = $1', [id, `${on}T15:00:00Z`]) }
const lifetime = async (w: World, student: string, day: string, season = w.season) => { const c = await w.context(day, season); return (await readEvidence(w.db, c.quarter, c.room)).get(student)!.lifetime.typing }
const Q4 = { start: '2027-03-11', end: '2027-05-21', day: '2027-03-12' }

withWorld('six finished weeks stay six after the change of quarter, and Keyboard Gladiator follows', { grade: '6th' }, async w => {
  await w.on(SWITCHES); const [a, b] = w.students; for (let i = 1; i <= 4; i++) await verify(w, await goal(w, i), [a], 'complete', D(i, 2)); await w.typing(5, [a]); await w.typing(6, { [a]: 'complete', [b]: 'complete' })
  assert.deepEqual([await lifetime(w, a, END), await lifetime(w, b, END)], [6, 1]); const next = await w.quarter('Quarter 4: Fictional', Q4.start, Q4.end, false), xp = await count(w, 'xp_events')
  assert.deepEqual([await lifetime(w, a, Q4.day, next), await lifetime(w, b, Q4.day, next)], [6, 1]); await w.run(Q4.day, next); assert.ok((await w.earned(a)).includes('ach-keyboard-gladiator')); assert.ok(!(await w.earned(b)).includes('ach-keyboard-gladiator'))
  assert.equal((await w.run(Q4.day, next)).awarded, 0); assert.equal(await count(w, 'xp_events'), xp, 'typing gives no XP here'); assert.equal(await count(w, "achievements_earned where achievement_id = 'ach-keyboard-gladiator' and student_id = any($1::uuid[])", [w.students]), 1)
})
withWorld('the same week in both places is one week, in this quarter and in earlier ones', { grade: '6th' }, async w => {
  const [a] = w.students; for (const i of [1, 2, 3]) await verify(w, await goal(w, i), [a], 'complete', D(i, 2)); for (const i of [2, 3, 4]) await w.typing(i, [a]); assert.equal(await lifetime(w, a, END), 4)
  const next = await w.quarter('Quarter 4: Fictional', Q4.start, Q4.end, false); assert.equal(await lifetime(w, a, Q4.day, next), 4)
  const five = await w.quarter('Quarter 1: Fictional', '2027-08-05', '2027-10-08', false); assert.equal(await lifetime(w, a, '2027-08-06', five), 4, 'also two quarters later')
})
withWorld('a corrected, missed or excused confirmation decides about its week, also after the quarter', { grade: '6th' }, async w => {
  const [a] = w.students; for (const i of [1, 2, 3, 4]) await verify(w, await goal(w, i), [a], 'complete', D(i, 2)); await w.typing(1, { [a]: 'missed' }, D(2)); await w.typing(2, { [a]: 'excused' }, D(3)); await w.typing(3, { [a]: 'missed' }, D(4)); await w.typing(3, { [a]: 'complete' }, D(5))
  assert.equal(await lifetime(w, a, END), 2, 'week 3 was corrected to complete, week 4 has only the objective'); const next = await w.quarter('Quarter 4: Fictional', Q4.start, Q4.end, false); assert.equal(await lifetime(w, a, Q4.day, next), 2)
  await w.typing(1, { [a]: 'complete' }, Q4.day); assert.equal(await lifetime(w, a, Q4.day, next), 3, 'corrected later')
})
withWorld('weeks are identified by quarter and Monday: week 1 of two quarters is two weeks, two objectives of one week are one', { grade: '6th' }, async w => {
  const [a, b] = w.students, one = await goal(w, 1), also = await goal(w, 1); await verify(w, one, [a, b], 'complete', D(1, 2)); await verify(w, also, [a], 'complete', D(1, 2)); assert.deepEqual([await lifetime(w, a, END), await lifetime(w, b, END)], [1, 0], 'both objectives of the week are needed')
  const floor = await goal(w, 3, w.season, null); await verify(w, floor, [a], 'complete', D(3, 2)); await w.typing(3, [a]); assert.equal(await lifetime(w, a, END), 2, 'an objective without a due date belongs to the week of its floor')
  const next = await w.quarter('Quarter 4: Fictional', Q4.start, Q4.end, false); assert.deepEqual([await lifetime(w, a, Q4.day, next), await lifetime(w, b, Q4.day, next)], [2, 0])
  await verify(w, await goal(w, 1, next, '2027-03-12'), [a, b], 'complete', Q4.day); assert.deepEqual([await lifetime(w, a, Q4.day, next), await lifetime(w, b, Q4.day, next)], [3, 1])
})
withWorld('excused and cleared objectives of an earlier quarter do not count, and a new class changes nothing', { grade: '6th', size: 3 }, async w => {
  const [a, b, c] = w.students, one = await goal(w, 1), two = await goal(w, 2); await verify(w, one, [a, b, c], 'complete', D(1, 2)); await verify(w, two, [a], 'complete', D(2, 2)); await verify(w, two, [b], 'excused', D(2, 2)); await w.db.tx(q => setObjectiveStatus(q, one, [c], 'clear', w.teacher.id))
  assert.deepEqual(await Promise.all([a, b, c].map(s => lifetime(w, s, END))), [2, 1, 0]); const next = await w.quarter('Quarter 4: Fictional', Q4.start, Q4.end, false); assert.deepEqual(await Promise.all([a, b, c].map(s => lifetime(w, s, Q4.day, next))), [2, 1, 0])
  const season = (await readSeasons(w.db)).find(s => s.id === next)!, [room] = await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Second fictional class','7th','8','7th',$1) returning id", [w.teacher.id]); await w.db.query('update students set classroom_id = $2 where user_id = $1', [a, room.id])
  const { classContext } = await import('../src/lib/achievements/engine.ts'), ctx = (await classContext(w.db, room.id, season, { through: Q4.day, today: Q4.day }))!; assert.equal((await readEvidence(w.db, ctx.quarter, ctx.room)).get(a)!.lifetime.typing, 2, 'grade 6 weeks stay the weeks of grade 6')
})
withWorld('a badge earned before the correction stays, whatever the count says now', { grade: '6th', size: 1 }, async w => {
  const [a] = w.students; await w.on(SWITCHES); await w.db.tx(q => awardAchievement(q, a, 'ach-keyboard-gladiator', null, 'Weekly typing finished in 6 different weeks.')); const row = () => w.db.query("select * from achievements_earned where student_id = $1 and achievement_id = 'ach-keyboard-gladiator'", [a]), before = await row()
  await w.typing(1, [a]); await w.run(END); await w.quarter('Quarter 4: Fictional', Q4.start, Q4.end, false); assert.deepEqual(await row(), before); assert.equal(ours(await w.earned(a)).filter(x => x === 'ach-keyboard-gladiator').length, 1)
})
