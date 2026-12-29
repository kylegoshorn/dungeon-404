// A day that becomes Off after its Bell Work was prepared. Not opened and not answered: the work is taken back whole, nobody owes
// it, and it returns exactly when the day opens again. Opened, answered or taught: history, and refused. Fictional data and clock.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pacingWorld, type World } from './fixtures/pacing-world.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { submitBell, saveSchedule } from '../src/lib/bell-work/server.ts'
import { classSchedule, setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { weeklyLedger } from '../src/lib/grading/ledger.ts'
import { openEnrollment } from '../src/lib/intake/enrollment.ts'
import { deleteStudentRecords, previewStudentDeletion } from '../src/lib/retention.ts'
import { planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { pacingOp } from '../src/lib/curriculum/pacing.ts'
import { changePacing } from '../src/lib/curriculum/pacing-calendar.ts'
import { lockGradeDay } from '../src/lib/curriculum/grade-display.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const DAY = '2027-01-07', EARLY = '2027-01-07T11:30:00Z', OPEN = '2027-01-07T14:05:00Z' // 6:30, and 9:05 when period 1 is open
type S = { user_id: string }
const TABLES = ['bell_sessions', 'bell_roster', 'bell_attendance', 'bell_makeups', 'bell_guidance_revisions'] as const
async function world() {
  const w = await pacingWorld(EARLY, { clock: true }), [a, b] = [...w.eight].sort((x, y) => x.period.localeCompare(y.period)) // periods 1 and 2
  const add = async (c: { id: string }, name: string) => { const [u] = await w.db.query<{ id: string }>("insert into app_users(role, username, display_name) values ('student', $1, $1) returning id::text", [name]); await w.db.query("insert into students(user_id, classroom_id, real_name, crawler_name) values ($1,$2,'Fictional Student',$3)", [u.id, c.id, name]); return { user_id: u.id } as S }
  for (let i = 0; i < 3; i++) await add(b, `ClosureB${i}`)
  const students = (c: { id: string }) => w.db.query<S>('select s.user_id::text from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = $1 order by 1', [c.id])
  /** Every Bell Work row of the day, exactly. */
  const rows = async () => Object.fromEntries(await Promise.all(TABLES.map(async t => [t, (await w.db.query<{ x: string }>(`select to_jsonb(t)::text as x from ${t} t order by 1`)).map(r => r.x)]))) as Record<typeof TABLES[number], string[]>
  const session = async (c: { id: string }) => (await w.db.query<{ id: string; opens_at: string; deadline: string; closes_at: string }>('select id::text, opens_at, deadline, closes_at from bell_sessions where classroom_id = $1 and instructional_date = $2', [c.id, DAY]))[0]
  const approve = async (c: { id: string }, s: S, at: string, end: string) => { const { id: sessionId } = await session(c); return w.db.tx(q => attendanceAction(q, w.teacher, { sessionId, ids: [s.user_id], kind: 'timing', note: 'Fictional approval', deadline: at, closesAt: end })) }
  const user = (s: S) => ({ id: s.user_id, role: 'student' }) as SessionUser
  const ledger = async (c: { id: string }) => (await weeklyLedger(w.db, w.teacher, { classroomIds: [c.id] })).flatMap(x => x.days.filter(d => d.date === DAY).map(d => d.status))
  const lesson = async (c: { id: string }) => (await w.db.query<{ label: string; published: boolean; session: string | null }>("select label, published_at is not null as published, bell_session_id::text as session from pacing_entries where classroom_id = $1 and planned_date = $2 and status <> 'skipped'", [c.id, DAY]))[0]
  const locked = async (c: { id: string }) => (await w.db.query("select 1 from classroom_lessons where classroom_id = $1 and published_source->'body'->>'dailyLockDate' = $2", [c.id, DAY])).length === 1
  const xp = () => w.db.query('select user_id::text, xp from students order by 1')
  return { ...w, a, b, add, students, rows, session, approve, user, ledger, lesson, locked, xp }
}
const run = (name: string, fn: (w: World & Awaited<ReturnType<typeof world>>) => Promise<void>) => test(name, async () => { const w = await world(); try { await fn(w as never) } finally { await w.close() } })
/** The times that follow the bell schedule may be written anew; everything else must be identical. */
const same = (before: Record<string, string[]>, after: Record<string, string[]>) => assert.deepEqual(after, before)

run('Off before opening: every trace of the prepared day is gone, the lesson moves on, and nobody is missing work', async w => {
  await w.lock(); const xp = await w.xp(), [s] = await w.students(w.a)
  await w.approve(w.a, s, '2027-01-07T14:40:00Z', '2027-01-07T15:00:00Z')
  const was = await w.lesson(w.a); assert.equal(was.published, true)
  const p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, { changes: [{ day: DAY, kind: 'non-instructional' }] }))
  assert.deepEqual(p.takenBack.map(x => [x.name, x.approved]).sort(), w.eight.map(c => [c.name, c.id === w.a.id ? 1 : 0]).sort()); assert.equal((await w.rows()).bell_sessions.length, 2, 'the preview changes nothing')
  await w.cal(DAY, 'non-instructional')
  for (const [t, list] of Object.entries(await w.rows())) assert.equal(list.length, 0, t)
  assert.equal(await w.lesson(w.a), undefined, 'the day has no lesson'); assert.equal((await w.on('2027-01-08'))!.label, was.label, 'it is taught on the next school day')
  assert.deepEqual([await w.locked(w.a), await w.locked(w.b)], [false, false])
  await w.now('2027-01-07T22:00:00Z'); assert.deepEqual([...await w.ledger(w.a), ...await w.ledger(w.b)], []); assert.deepEqual(await w.xp(), xp)
})

run('the day opens again: the same sessions, rosters and approved times return, with students approved in between', async w => {
  await w.lock(); const [s, t, gone] = await w.students(w.a)
  await w.approve(w.a, s, '2027-01-07T14:40:00Z', '2027-01-07T15:00:00Z')
  const [sa, sb, [first]] = [(await w.session(w.a)).id, (await w.session(w.b)).id, await w.students(w.b)]
  await w.db.tx(q => attendanceAction(q, w.teacher, { sessionId: sa, ids: [t.user_id], kind: 'attendance', value: 'absent', note: 'Fictional' }))
  await w.db.tx(q => attendanceAction(q, w.teacher, { sessionId: sb, ids: [first.user_id], kind: 'makeup', note: 'Fictional makeup', deadline: '2027-01-08T15:00:00Z', closesAt: '2027-01-08T16:00:00Z' }))
  await w.db.query("insert into bell_guidance_revisions(session_id, expected_answer, grading_guidance, created_by) values ($1, 'Fictional', 'Fictional', $2)", [(await w.session(w.a)).id, w.teacher.id])
  const before = await w.rows(), was = await w.lesson(w.a), display = await w.db.query('select published, published_source from classroom_lessons order by classroom_id')
  await w.cal(DAY, 'non-instructional')
  const later = await w.add(w.a, 'ApprovedWhileOff'); await w.db.tx(q => openEnrollment(q, later.user_id, w.a.id, 'registration', w.teacher.id))
  assert.equal((await w.rows()).bell_roster.length, 0, 'a student approved on a closed day owes nothing')
  const saved = await w.cal(DAY, null); assert.deepEqual(saved.reopened.map(r => r.restored), [true, true]); assert.deepEqual(saved.returning.map(r => r.same), [true, true])
  const after = await w.rows(), mine = (x: string) => x.includes(later.user_id)
  assert.equal(after.bell_roster.filter(mine).length, 1); assert.equal(JSON.parse(after.bell_roster.find(mine)!).disposition, 'required')
  same(before, { ...after, bell_roster: after.bell_roster.filter(x => !mine(x)) })
  assert.deepEqual(await w.lesson(w.a), was); assert.deepEqual(await w.db.query('select published, published_source from classroom_lessons order by classroom_id'), display)
  assert.equal((await w.db.query('select 1 from bell_day_closure_rows')).length, 0, 'nothing is kept twice'); assert.ok(gone)
  // The guidance numbering continues after the returned row.
  await w.db.query("insert into bell_guidance_revisions(session_id, expected_answer, grading_guidance, created_by) values ($1, 'Next', 'Next', $2)", [(await w.session(w.a)).id, w.teacher.id])
  // Off and open again a second time gives the same result.
  const again = await w.rows(); await w.cal(DAY, 'non-instructional'); await w.cal(DAY, null); same(again, await w.rows())
})

run('opening with a two-hour delay: class times follow the new bells, an approved time stays as approved', async w => {
  await w.lock(); const [s, t] = await w.students(w.a); await w.approve(w.a, s, '2027-01-07T14:40:00Z', '2027-01-07T15:00:00Z')
  await w.cal(DAY, 'non-instructional'); const r = await w.cal(DAY, 'two-hour-delay')
  assert.deepEqual(r.tooEarly.map(x => [x.name, x.tooEarly]), [[w.a.name, 1]], 'the teacher is told that the approved time is now too early')
  const x = await w.session(w.a), win = sessionWindow(await classSchedule(w.db, w.a), DAY); assert.deepEqual([x.opens_at, x.deadline, x.closes_at].map(d => +new Date(d)), [win.opensAt, win.deadline, win.closesAt].map(Number))
  const own = async (id: string) => (await w.db.query('select deadline, closes_at from bell_roster where session_id = $1 and student_id = $2', [x.id, id])).map(r => [+new Date(r.deadline), +new Date(r.closes_at)])[0]
  assert.deepEqual(await own(s.user_id), [Date.parse('2027-01-07T14:40:00Z'), Date.parse('2027-01-07T15:00:00Z')]); assert.deepEqual(await own(t.user_id), [Number(win.deadline), Number(win.closesAt)])
})

run('a lesson that was taught ahead on an earlier day does not turn today into teaching history: a snow day still works for every grade', async w => {
  // 8th grade had today's lesson yesterday. 6th grade (Typing.com, no written Bell Work) is ahead as well.
  await w.now('2027-01-06T20:00:00Z')
  for (const g of ['6th', '8th']) {
    const l = (await w.on(DAY, g))!, done = w.full({ op: 'complete', id: l.id, classes: w.classes.filter(c => c.campaign_grade === g).map(c => c.id), on: '2027-01-06' } as never, g)
    const p = await w.db.tx(q => changePacing(q, w.teacher, done, false, undefined, '2027-01-06')); await w.db.tx(q => changePacing(q, w.teacher, done, true, p.token, '2027-01-06'))
  }
  await w.now(EARLY)
  const history = () => w.db.query("select id::text, status, completed_on::text, planned_date::text, published_at is not null as published from pacing_entries where status = 'completed' order by id"), links = () => w.db.query("select id::text, bell_session_id::text from pacing_entries where bell_session_id is not null order by id")
  const confirm = (grade: string, item: { id: string; version: number }) => w.db.tx(q => lockGradeDay(q, w.teacher, { grade, date: DAY, itemId: item.id, version: Number(item.version), custom: null }))
  const lessonOf = async (grade: string, day: string) => (await w.db.query<{ id: string; version: number }>("select i.id::text, i.version from pacing_entries e join curriculum_items i on i.id = e.item_id join classrooms c on c.id = e.classroom_id where c.campaign_grade = $1 and e.planned_date = $2 and e.status <> 'skipped' limit 1", [grade, day]))[0]
  for (const day of [DAY, '2027-01-08']) { // the teacher confirms the same lesson again, or already the next one
    await confirm('6th', await lessonOf('6th', day)); await confirm('8th', await lessonOf('8th', day))
    const before = await w.rows(), past = await history(), tied = await links(); assert.equal(before.bell_sessions.length, 2)
    await w.cal(DAY, 'non-instructional'); for (const [t, list] of Object.entries(await w.rows())) assert.equal(list.length, 0, t)
    assert.deepEqual(await history(), past, 'what was taught stays taught'); assert.equal((await links()).length, 0)
    const back = await w.cal(DAY, null); assert.deepEqual(back.reopened.map(r => r.reason), back.reopened.map(() => '')); assert.equal(back.reopened.length, 4)
    same(before, await w.rows()); assert.deepEqual(await links(), tied); assert.deepEqual(await history(), past)
    for (const scope of [{ grade: '8th' }, { classroomId: w.b.id }]) { // one grade or one class goes through the class plans instead of the quarter
      await w.cal(DAY, 'non-instructional', scope); assert.equal((await w.rows()).bell_sessions.length, 'grade' in scope ? 0 : 1); assert.deepEqual(await history(), past)
      await w.cal(DAY, null, scope); same(before, await w.rows()); assert.deepEqual(await links(), tied); assert.deepEqual(await history(), past)
    }
    // Start over for the second round: the day is closed and opened without its prepared work.
    await w.cal(DAY, 'non-instructional'); await w.db.query('delete from bell_day_closures'); await w.cal(DAY, null)
  }
  // Taught today is history of today.
  await confirm('8th', await lessonOf('8th', DAY)); await w.db.query("update pacing_entries set completed_on = $1 where status = 'completed'", [DAY]); await assert.rejects(w.cal(DAY, 'non-instructional'), /marked taught/)
})

run('opened, answered or taught work is history: the day cannot be closed, and answers, punctuality, approved times and XP stay', async w => {
  await w.lock(); await w.now(OPEN)
  const [s, t] = await w.students(w.a), x = await w.session(w.a); await w.approve(w.a, t, '2027-01-07T14:40:00Z', '2027-01-07T15:00:00Z')
  const [{ q: question }] = await w.db.query("select snapshot->'body'->>'bellWork' as q from bell_sessions where id = $1", [x.id])
  await w.db.tx(q => submitBell(q, w.user(s), x.id, 'A fictional answer', 0, question))
  const before = await w.rows(), answers = await w.db.query('select to_jsonb(r)::text as x from bell_responses r'), xp = await w.xp()
  await assert.rejects(w.cal(DAY, 'non-instructional'), /already has student work.*teaching history/)
  await w.cal(DAY, 'non-instructional', { classroomId: w.b.id }) // period 2 has not opened: it can still be closed alone
  assert.equal(await w.session(w.b), undefined); assert.deepEqual(await w.ledger(w.b), [])
  // The Bell Work page can still say "No school"; opened work stays and the teacher is told.
  const [r] = await w.db.tx(q => setSchoolDay(q, w.teacher, [w.a.id], DAY, 'none')); assert.deepEqual([r.existingSession, r.takenBack], [true, null])
  const mine = (l: string[]) => l.filter(v => v.includes(x.id)); for (const k of TABLES) assert.deepEqual(mine((await w.rows())[k]), mine(before[k]), k)
  assert.deepEqual(await w.db.query('select to_jsonb(r)::text as x from bell_responses r'), answers); assert.deepEqual(await w.xp(), xp)
  // Someone approved now for a class whose opened day became "No school" does not owe it.
  const later = await w.add(w.a, 'LaterStudent'); await w.db.tx(q => openEnrollment(q, later.user_id, w.a.id, 'registration', w.teacher.id))
  assert.deepEqual(await w.db.query('select disposition from bell_roster where student_id = $1', [later.user_id]), [{ disposition: 'not required' }])
})

run('another lesson is planned when the day opens again: nothing is forced back, approved times carry over to the new Bell Work', async w => {
  await w.lock(); const [s] = await w.students(w.a), old = await w.session(w.a); await w.approve(w.a, s, '2027-01-07T14:40:00Z', '2027-01-07T15:00:00Z')
  await w.cal(DAY, 'non-instructional')
  const next = (await w.on('2027-01-08'))!, other = (await w.on('2027-01-11'))!; await w.change({ op: 'swap', id: next.id, with: other.id })
  const r = await w.cal(DAY, null); assert.deepEqual(r.reopened.map(x => [x.restored, x.reason]), w.eight.map(() => [false, 'Another lesson is planned for that day now.'])); assert.equal(await w.session(w.a), undefined)
  await w.lock(); const now = await w.session(w.a); assert.notEqual(now.id, old.id)
  const [row] = await w.db.query('select deadline, closes_at, exception_note from bell_roster where session_id = $1 and student_id = $2', [now.id, s.user_id])
  assert.deepEqual([+new Date(row.deadline), +new Date(row.closes_at), row.exception_note], [Date.parse('2027-01-07T14:40:00Z'), Date.parse('2027-01-07T15:00:00Z'), 'Fictional approval'])
  // The carried time is an approval again: a delay does not move it.
  await w.cal(DAY, 'two-hour-delay'); const [kept] = await w.db.query('select deadline from bell_roster where session_id = $1 and student_id = $2', [now.id, s.user_id]); assert.equal(+new Date(kept.deadline), Date.parse('2027-01-07T14:40:00Z'))
})

run('the same rule from the Bell Work page, the class schedule editor and Class Pacing', async w => {
  await w.lock(); const before = await w.rows(), ids = w.eight.map(c => c.id)
  const off = await w.db.tx(q => setSchoolDay(q, w.teacher, ids, DAY, 'none')); assert.ok(off.every(r => r.takenBack)); assert.equal((await w.rows()).bell_sessions.length, 0)
  assert.equal((await w.lesson(w.a)).published, false, 'the lesson stays planned and is not taught')
  const on = await w.db.tx(q => setSchoolDay(q, w.teacher, ids, DAY, 'automatic')); assert.ok(on.every(r => r.reopened?.restored)); same(before, await w.rows())
  const cfg = (await classSchedule(w.db, w.a))!, edit = (config: unknown, expected: unknown) => w.db.tx(q => saveSchedule(q, w.teacher, w.a.id, config, expected)), closed = { ...cfg, overrides: { [DAY]: null } }
  await edit(closed, cfg); assert.equal(await w.session(w.a), undefined); assert.ok(await w.session(w.b)); await edit(cfg, closed); same(before, await w.rows())
  await edit({ ...cfg, types: { ...cfg.types, standard: { start: '09:20', end: '10:00' } } }, cfg); same(before, await w.rows()) // other edits still leave prepared work alone
  // Class Pacing: the closure of one class moves its lessons too; an absence keeps the prepared Bell Work for the substitute.
  const [{ version }] = await w.db.query('select version from pacing_plans where classroom_id = $1', [w.b.id]), label = (await w.lesson(w.b)).label
  const absent = await w.db.tx(q => pacingOp(q, w.teacher, w.b.id, { op: 'closure', date: DAY }, { apply: false, absence: true })); assert.equal(absent.takenBack.length, 0)
  const r = await w.db.tx(q => pacingOp(q, w.teacher, w.b.id, { op: 'closure', date: DAY }, { apply: true, version })); assert.equal(r.takenBack.length, 1); assert.equal(await w.session(w.b), undefined)
  assert.equal(r.preview.entries.find(e => e.label === label)!.plannedDate, '2027-01-08')
})

run('one class off: its lesson is still needed, the other class keeps its Bell Work; 6th grade follows the same rule without Bell Work', async w => {
  await w.lock(); const other = (await w.session(w.a)).id
  const p = await w.cal(DAY, 'non-instructional', { classroomId: w.b.id }); assert.deepEqual(p.needs.map(n => n.name), [w.b.name]); assert.equal((await w.session(w.a)).id, other)
  assert.deepEqual([(await w.lesson(w.a)).published, (await w.lesson(w.b)).published], [true, false])
  await w.cal(DAY, null, { classroomId: w.b.id }); assert.ok(await w.session(w.b)); assert.equal((await w.lesson(w.b)).published, true)
})

run('deleting a student’s records also removes what a closed day keeps about them', async w => {
  await w.lock(); const [s] = await w.students(w.a); await w.cal(DAY, 'non-instructional'); const kept = async () => (await w.db.query('select 1 from bell_day_closure_rows where student_id = $1', [s.user_id])).length
  assert.equal(await kept(), 1)
  const [u] = await w.db.query<{ id: string }>("insert into app_users(role, username, display_name) values ('admin', 'closure-admin', 'Fictional Admin') returning id::text"), admin = { id: u.id, role: 'admin' } as SessionUser
  const [{ student_code }] = await w.db.query('select student_code from students where user_id = $1', [s.user_id]), p = await previewStudentDeletion(w.db, admin, [student_code])
  await w.db.tx(q => deleteStudentRecords(q, admin, { codes: [student_code], confirm: p.confirmation, target: 'fictional', backup: { sha256: 'a'.repeat(64), verifiedAt: new Date(Date.now() - 3_600_000).toISOString(), target: 'fictional' } }))
  assert.equal(await kept(), 0); const r = await w.cal(DAY, null); assert.ok(r.reopened.every(x => x.restored)); assert.equal((await w.db.query('select 1 from bell_roster where student_id = $1', [s.user_id])).length, 0)
})

test('migration 105 is additive and protected; its rollback refuses while it holds data', { skip: process.env.TEST_DATABASE_URL ? false : 'needs psql and PostgreSQL' }, async () => {
  const sql = readFileSync('db/migrations/105_day_closures_and_class_makeups.sql', 'utf8').replace(/--.*$/gm, ''); assert.doesNotMatch(sql, /\b(drop \w|delete from|truncate|update \w+ set|alter column)/i)
  const w = await world()
  try {
    const roll = () => { try { return execFileSync('psql', [(w.db as unknown as { url: string }).url, '-X', '-v', 'ON_ERROR_STOP=1', '-f', 'db/ops/rollback-105.sql'], { encoding: 'utf8', stdio: 'pipe' }) } catch (e) { return String((e as { stderr: string }).stderr) } }
    assert.equal((await w.db.query("select 1 from pg_class where relname like 'bell_day_closure%' and relkind = 'r' and relrowsecurity")).length, 2)
    await w.lock(); await w.cal(DAY, 'non-instructional'); assert.match(roll(), /Refusing: closed days or prepared makeups are recorded/)
    await w.db.query('delete from bell_day_closures'); assert.match(roll(), /ROLLBACK 105 DONE/); assert.equal((await w.db.query("select 1 from schema_migrations where name like '105_%'")).length, 0)
    // Without 105 the earlier rule stands: a prepared day refuses, everything else works.
    await w.cal(DAY, null); await w.lock(); await assert.rejects(w.cal(DAY, 'non-instructional'), /teaching history and cannot be closed/)
  } finally { await w.close() }
})
