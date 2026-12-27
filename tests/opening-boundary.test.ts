// P1 and P2, December 27. P1: Bell Work must never move once it has opened or been answered, also when the schedule change had
// to wait for a lock across the opening. P2: the teacher message tells "late is still possible" from "nothing can be submitted".
// Fictional data. Tests that need two connections run with TEST_DATABASE_URL (disposable PostgreSQL 17), otherwise skipped.
import test from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import type { Queryable } from '../src/lib/db.ts'
import { confirmUnopened, holdPreparedDays, moveUnopenedSession, setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { tooEarlyNotice, withDayKind, type DayKind } from '../src/lib/bell-work/school-day-model.ts'
import { defaultSchedule, sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const DAY = '2035-01-08', at = (t: string) => `${DAY}T${t}:00-05:00`, iso = (x: unknown) => new Date(x as string).toISOString()
const two = { skip: process.env.TEST_DATABASE_URL ? false : 'needs two PostgreSQL connections' }
const pause = (ms: number) => new Promise(r => setTimeout(r, ms))
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r }); return { open, wait } }

async function world() {
  const db = await freshDb()
  const [season] = await db.query("select id from seasons where status='active'")
  const [p1] = await db.query("select id, name, period, teacher_id from classrooms where campaign_grade='8th' and period='1'")
  const teacher = { id: p1.teacher_id, role: 'teacher' } as SessionUser
  const [p2] = await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values('8th Grade · Period 2','8th','2','8th',$1) returning id, name, period, teacher_id", [teacher.id])
  const students = (await db.query('select user_id from students order by user_id limit 6')).map(r => r.user_id as string)
  const prepared: { id: string; classId: string; name: string; ids: string[] }[] = []
  for (const [i, c] of [p1, p2].entries()) {
    const w = sessionWindow(defaultSchedule('8th', String(c.period)), DAY), ids = students.slice(i * 3, i * 3 + 3)
    await db.query('update students set classroom_id=$1 where user_id=any($2::uuid[])', [c.id, ids])
    const [s] = await db.query('insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,$5,$6,$7,$8) returning id', [c.id, season.id, DAY, '{"title":"Fictional","week":1,"body":{"bellWork":"Fictional?"}}', w.opensAt, w.deadline, w.closesAt, teacher.id])
    await db.query('insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,unnest($4::uuid[]),$5,$2,$3', [s.id, w.deadline, w.closesAt, ids, c.id])
    prepared.push({ id: s.id as string, classId: c.id as string, name: c.name as string, ids })
  }
  /** This class's Bell Work opens `ms` from now, 18 minutes on time, one hour open. */
  const opensIn = async (s: string, ms: number) => {
    await db.query("update bell_sessions set opens_at=clock_timestamp()+$2::float8*interval '1 ms', deadline=clock_timestamp()+interval '18 minutes', closes_at=clock_timestamp()+interval '60 minutes' where id=$1", [s, ms])
    await db.query('update bell_roster r set deadline=s.deadline, closes_at=s.closes_at from bell_sessions s where s.id=r.session_id and s.id=$1', [s])
  }
  const untilOpen = async (s: string) => { while (!(await db.query('select opens_at <= clock_timestamp() as open from bell_sessions where id=$1', [s]))[0].open) await pause(50) }
  const times = async (s: string) => JSON.stringify([await db.query('select opens_at::text, deadline::text, closes_at::text from bell_sessions where id=$1', [s]), await db.query('select student_id, deadline::text, closes_at::text from bell_roster where session_id=$1 order by student_id', [s])])
  const submitIn = (q: Queryable, s: string, id: string, text = 'Fictional answer', revision = 0) => submitBell(q, { id, role: 'student' } as SessionUser, s, text, revision)
  const submit = (s: string, id: string, text?: string, revision?: number) => db.tx(q => submitIn(q, s, id, text, revision))
  const setDay = (kind: DayKind, ids = [prepared[0].classId]) => db.tx(q => setSchoolDay(q, teacher, ids, DAY, kind))
  const calendar = async () => { const input = { changes: [{ day: DAY, kind: 'two-hour-delay', label: '' }] } as never; const p = await db.tx(q => planAcademicCalendar(q, teacher, input, false)); return () => db.tx(q => planAcademicCalendar(q, teacher, input, true, p.token)) }
  /** Another transaction that holds one student's row (a teacher saving attendance) until released. */
  const holdRow = async (s: string, id: string) => { const held = gate(), go = gate(); const done = db.tx(async q => { await q.query('select 1 from bell_roster where session_id=$1 and student_id=$2 for update', [s, id]); held.open(); await go.wait }); await held.wait; return async () => { go.open(); await done } }
  return { db, teacher, first: prepared[0], second: prepared[1], opensIn, untilOpen, times, submit, submitIn, setDay, calendar, holdRow }
}
type World = Awaited<ReturnType<typeof world>>
async function using(f: (w: World) => Promise<void>) { const w = await world(); try { await f(w) } finally { await w.db.close() } }

// The School day control and Today's schedule both call setSchoolDay; the calendar page has its own path.
const PATHS: [string, (w: World) => Promise<() => Promise<unknown>>][] = [['Today’s schedule and School day', async w => () => w.setDay('delay')], ['the calendar', w => w.calendar()]]

for (const [path, prepare] of PATHS) {
  test(`${path}: a change that waits for a submission across the opening leaves Bell Work alone`, two, () => using(async w => {
    const { db, first: { id: s, ids }, submit, submitIn } = w, change = await prepare(w)
    await w.opensIn(s, 1200); const before = await w.times(s), held = gate()
    const answer = db.tx(async q => { await q.query('select id from bell_sessions where id=$1 for share', [s]); held.open(); await w.untilOpen(s); await pause(150); return submitIn(q, s, ids[0]) })
    await held.wait; const changing = change(); const [saved] = await Promise.all([answer, changing])
    assert.equal(saved.status, 'on time'); assert.equal(await w.times(s), before, 'the session and every student row keep their times')
    const record = async () => (await db.query('select original_response, response, revision, status, submitted_at::text, deadline::text from bell_responses where session_id=$1', [s]))
    const [r, ...more] = await record(); assert.equal(more.length, 0); assert.equal(r.revision, 1)
    assert.equal(iso(r.deadline), iso((await db.query('select deadline from bell_roster where session_id=$1 and student_id=$2', [s, ids[0]]))[0].deadline))
    const awards = async () => (await db.query("select count(*)::int as n from xp_events where student_id=$1 and category='bell-work'", [ids[0]]))[0].n
    assert.equal(await awards(), 1)
    await submit(s, ids[0], 'Fictional revision', 1) // the window is open, so revising works
    const [after] = await record(); assert.deepEqual([after.original_response, after.response, after.revision, after.status, after.submitted_at], ['Fictional answer', 'Fictional revision', 2, 'on time', r.submitted_at]); assert.equal(await awards(), 1)
  }))

  test(`${path}: a change that waits for a student row across the opening leaves Bell Work alone, and a classmate can submit`, two, () => using(async w => {
    const { first: { id: s, ids } } = w, change = await prepare(w)
    await w.opensIn(s, 1200); const before = await w.times(s), release = await w.holdRow(s, ids[1])
    const changing = change(); await w.untilOpen(s)
    const classmate = w.submit(s, ids[0]); await pause(200); await release()
    assert.equal((await classmate).status, 'on time'); await changing; assert.equal(await w.times(s), before)
  }))

  test(`${path}: a class is not moved early and then held past its opening while the change waits for another class`, two, () => using(async w => {
    const { first, second } = w, change = path === 'the calendar' ? await prepare(w) : async () => w.setDay('delay', [first.classId, second.classId])
    const opening = first, waiting = second
    await w.opensIn(opening.id, 1200); const before = await w.times(opening.id), other = await w.times(waiting.id), release = await w.holdRow(waiting.id, waiting.ids[0])
    const changing = change(); await w.untilOpen(opening.id)
    const student = w.submit(opening.id, opening.ids[0]); await pause(200); await release()
    assert.equal((await student).status, 'on time'); await changing
    assert.equal(await w.times(opening.id), before, 'the open class keeps its times'); assert.notEqual(await w.times(waiting.id), other, 'the class that has not opened still moves')
  }))
}

test('the other class order gives the same result', two, () => using(async w => {
  const { first, second } = w
  await w.opensIn(second.id, 1200); const before = await w.times(second.id), release = await w.holdRow(first.id, first.ids[0])
  const changing = w.setDay('delay', [second.classId, first.classId]); await w.untilOpen(second.id)
  const student = w.submit(second.id, second.ids[0]); await pause(200); await release()
  assert.equal((await student).status, 'on time'); const r = await changing
  assert.deepEqual(r.map(x => [x.name, x.moved]), [[second.name, false], [first.name, true]]); assert.equal(await w.times(second.id), before)
}))

test('last check before saving: a moved class that reached its opening meanwhile undoes the whole change', () => using(async w => {
  const { db, teacher, first, second } = w, cfg = withDayKind(defaultSchedule('8th', '1'), DAY, 'delay')
  await w.opensIn(first.id, 2500); const before = [await w.times(first.id), await w.times(second.id)], audits = async () => (await db.query('select count(*)::int as n from audit_log'))[0].n, n = await audits()
  await assert.rejects(db.tx(async q => {
    const held = await holdPreparedDays(q, [first.classId, second.classId], [DAY])
    assert.equal(await moveUnopenedSession(q, teacher, first.classId, cfg, DAY), true); await confirmUnopened(q, held) // still before the opening: fine
    await pause(2600); await confirmUnopened(q, held)
  }), /Bell Work opened while saving\. Nothing changed/)
  assert.deepEqual([await w.times(first.id), await w.times(second.id)], before); assert.equal(await audits(), n)
  // Saving again works: the open class keeps its times, the other one moves.
  assert.deepEqual((await w.setDay('delay', [first.classId, second.classId])).map(r => r.moved), [false, true]); assert.equal(await w.times(first.id), before[0])
}))

test('without a wait nothing changes: moves before the opening, stays after it', () => using(async w => {
  await w.opensIn(w.first.id, 60000); assert.equal((await w.setDay('delay'))[0].moved, true)
  await w.opensIn(w.first.id, -1000); const open = await w.times(w.first.id); assert.equal((await w.setDay('normal'))[0].moved, false); assert.equal(await w.times(w.first.id), open)
}))

test('changes, submissions, approvals and attendance all at once around the opening: no deadlock, one consistent result', two, () => using(async w => {
  const { db, teacher, first, second } = w, both = [first.classId, second.classId]
  await w.opensIn(first.id, 400); await w.opensIn(second.id, 400); const before = [await w.times(first.id), await w.times(second.id)]
  const calendar = await w.calendar(), jobs: Promise<unknown>[] = [], refused: string[] = []
  const go = (p: Promise<unknown>) => jobs.push(p.catch(e => { refused.push(String(e?.message ?? e)) }))
  for (let i = 0; i < 12; i++) {
    go(w.setDay(i % 2 ? 'delay' : 'automatic', i % 3 ? both : [...both].reverse())); if (i === 4) go(calendar())
    for (const c of [first, second]) { go(db.tx(q => attendanceAction(q, teacher, { sessionId: c.id, ids: [...c.ids].reverse(), kind: 'attendance', value: 'present' }))); go(w.submit(c.id, c.ids[i % 3])) }
    await pause(60)
  }
  await Promise.all(jobs)
  assert.deepEqual(refused.filter(m => /deadlock|timeout|connection/i.test(m)), [])
  for (const [i, c] of [first, second].entries()) {
    const answers = await db.query('select b.status, b.deadline = r.deadline as same from bell_responses b join bell_roster r on r.session_id=b.session_id and r.student_id=b.student_id where b.session_id=$1', [c.id])
    assert.ok(answers.every(a => a.same), 'every answer still matches the time it was given under')
    if (answers.length) assert.equal(await w.times(c.id), before[i], 'a class that was answered has not moved')
  }
}))

// ---- P2 ----------------------------------------------------------------------------------------------------------
const SHUT = /Approved student times that now end before Bell Work opens: (.+?)\. Approve a new time for them on the Bell Work page; until then they cannot submit\./
const LATE = /Approved on-time deadlines that now pass before Bell Work opens: (.+?)\. These students can still submit until their approved closing time, but not on time\./

test('the teacher message separates a closed window from a deadline that only makes the answer late', () => using(async w => {
  const { db, teacher, first: { id: s, classId, name, ids } } = w
  const approve = (id: string, deadline: string, closesAt: string) => db.tx(q => attendanceAction(q, teacher, { sessionId: s, ids: [id], kind: 'timing', note: 'Fictional', deadline: at(deadline), closesAt: at(closesAt) }))
  await approve(ids[0], '09:18', '10:00'); await approve(ids[1], '09:18', '11:00'); await approve(ids[2], '10:50', '11:10')
  const [r] = await w.setDay('delay'); assert.deepEqual([r.tooEarly, r.closed], [2, 1])
  const text = tooEarlyNotice([r]); assert.equal(text.match(SHUT)?.[1], `1 in ${name}`); assert.equal(text.match(LATE)?.[1], `1 in ${name}`)
  // The calendar page says the same.
  await w.setDay('automatic'); const saved = await (await w.calendar())(); assert.deepEqual(saved.tooEarly.filter(x => x.name === name), [{ ...saved.tooEarly[0], name, tooEarly: 2, closed: 1 }]); assert.equal(tooEarlyNotice(saved.tooEarly.filter(x => x.name === name)), text)
  // And it is true: one minute after the delayed opening, the first student is refused and the second is accepted as late.
  const [{ opens_at }] = await db.query('select opens_at from bell_sessions where classroom_id=$1 and instructional_date=$2', [classId, DAY]), by = Date.now() - 60000 - new Date(opens_at).getTime()
  await db.query("update bell_sessions set opens_at=opens_at+$2::float8*interval '1 ms',deadline=deadline+$2::float8*interval '1 ms',closes_at=closes_at+$2::float8*interval '1 ms' where id=$1", [s, by])
  await db.query("update bell_roster set deadline=deadline+$2::float8*interval '1 ms',closes_at=closes_at+$2::float8*interval '1 ms' where session_id=$1", [s, by])
  await assert.rejects(w.submit(s, ids[0]), /window is closed/); assert.equal((await w.submit(s, ids[1])).status, 'late'); assert.equal((await w.submit(s, ids[2])).status, 'on time')
}))

test('each message appears only when it applies, with the right classes', () => {
  assert.equal(tooEarlyNotice([]), ''); assert.equal(tooEarlyNotice([{ name: '8.1', tooEarly: 0, closed: 0 }]), '')
  const shut = tooEarlyNotice([{ name: '8.1', tooEarly: 2, closed: 2 }]); assert.equal(shut.match(SHUT)?.[1], '2 in 8.1'); assert.doesNotMatch(shut, LATE)
  const late = tooEarlyNotice([{ name: '8.1', tooEarly: 1, closed: 0 }]); assert.equal(late.match(LATE)?.[1], '1 in 8.1'); assert.doesNotMatch(late, SHUT)
  const mixed = tooEarlyNotice([{ name: '8.1', tooEarly: 3, closed: 1 }, { name: '8.2', tooEarly: 1, closed: 1 }, { name: '7.3' }])
  assert.equal(mixed.match(SHUT)?.[1], '1 in 8.1, 1 in 8.2'); assert.equal(mixed.match(LATE)?.[1], '2 in 8.1')
})
