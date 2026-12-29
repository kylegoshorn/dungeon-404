// P1, December 26: an individually approved Bell Work time must survive every school-day change, even when it equals a
// class time, while everybody else keeps following the class. Fictional data. Tests that need two connections run with
// TEST_DATABASE_URL (disposable PostgreSQL 17) and are reported as skipped without it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { setSchoolDay, approvedTimes } from '../src/lib/bell-work/school-day.ts'
import { tooEarlyNotice, type DayKind } from '../src/lib/bell-work/school-day-model.ts'
import { defaultSchedule, sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { attendanceAction, excuseBatch } from '../src/lib/bell-work/attendance.ts'
import { joinOpenBellWork } from '../src/lib/bell-work/roster.ts'
import { applyEnrollmentReview } from '../src/lib/bell-work/enrollment-review.ts'
import { planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import { createWeeklyExport } from '../src/lib/bell-work/weekly-export.ts'
import { weeklyLedger } from '../src/lib/grading/ledger.ts'
import { readXlsx } from '../src/lib/sheets/xlsx-read.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const DAY = '2035-01-08' // a Monday far ahead, so nothing has opened
const at = (hhmm: string) => new Date(`${DAY}T${hhmm}:00-05:00`).toISOString()
const STANDARD = [at('09:18'), at('10:00')], DELAY = [at('10:43'), at('11:10')], WEDNESDAY = [at('09:58'), at('10:30')]
const CLASS: Partial<Record<DayKind, string[]>> = { normal: STANDARD, automatic: STANDARD, delay: DELAY, wednesday: WEDNESDAY }

async function world() {
  const db = await freshDb()
  const [c] = await db.query("select id, name, teacher_id from classrooms where campaign_grade='8th' and period='1' limit 1")
  const [season] = await db.query("select id from seasons where status='active'")
  const [other] = await db.query('select id from classrooms where id<>$1 order by id limit 1', [c.id])
  // Eight students in this class; anyone else is moved out so each has one clear role.
  const all = (await db.query('select user_id from students order by user_id')).map(r => r.user_id as string)
  await db.query('update students set classroom_id=$1', [other.id])
  const ids = all.slice(0, 8), spare = all.slice(8, 11)
  await db.query('update students set classroom_id=$1 where user_id=any($2::uuid[])', [c.id, ids])
  const teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser
  const w = sessionWindow(defaultSchedule('8th', '1'), DAY)
  const prepare = async (day: string, x = w) => {
    const [s] = await db.query('insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,$5,$6,$7,$8) returning id', [c.id, season.id, day, '{"title":"Fictional lesson","week":1,"body":{"bellWork":"Fictional?"}}', x.opensAt, x.deadline, x.closesAt, teacher.id])
    await db.query('insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,user_id,classroom_id,$2,$3 from students where classroom_id=$4', [s.id, x.deadline, x.closesAt, c.id])
    return s.id as string
  }
  const s = await prepare(DAY)
  const set = async (kind: DayKind) => (await db.tx(q => setSchoolDay(q, teacher, [c.id], DAY, kind)))[0]
  const approve = (id: string, t: string[], kind: 'timing' | 'makeup' = 'timing') => db.tx(q => attendanceAction(q, teacher, { sessionId: s, ids: [id], kind, note: 'Fictional approved time', deadline: t[0], closesAt: t[1] }))
  const row = async (id: string) => { const [r] = await db.query('select deadline,closes_at from bell_roster where session_id=$1 and student_id=$2', [s, id]); return [r.deadline, r.closes_at].map(x => new Date(x).toISOString()) }
  const klass = async () => { const [r] = await db.query('select deadline,closes_at from bell_sessions where id=$1', [s]); return [r.deadline, r.closes_at].map(x => new Date(x).toISOString()) }
  /** Slide the whole prepared day so that this moment is `hhmm` on it. Differences between times stay exactly the same. */
  let clock = 0
  const nowIs = async (hhmm: string) => {
    const by = Math.floor((Date.now() - Date.parse(at(hhmm)) - clock) / 1000) * 1000; clock += by // whole seconds, like real bell times
    await db.query("update bell_sessions set opens_at=opens_at+$2::float8*interval '1 ms', deadline=deadline+$2::float8*interval '1 ms', closes_at=closes_at+$2::float8*interval '1 ms' where id=$1", [s, by])
    await db.query("update bell_roster set deadline=deadline+$2::float8*interval '1 ms', closes_at=closes_at+$2::float8*interval '1 ms' where session_id=$1", [s, by])
  }
  const submit = (id: string, text = 'Fictional answer', revision = 0) => db.tx(q => submitBell(q, { id, role: 'student' } as SessionUser, s, text, revision))
  return { db, c, season, teacher, s, ids, spare, set, approve, row, klass, nowIs, submit, prepare }
}
type World = Awaited<ReturnType<typeof world>>
async function using(f: (w: World) => Promise<void>) { const w = await world(); try { await f(w) } finally { await w.db.close() } }

test('the reported sequence: approve 10:43/11:10, two-hour delay, back to standard', () => using(async ({ ids, approve, set, row, klass }) => {
  await approve(ids[0], DELAY)
  assert.equal((await set('delay')).moved, true); assert.deepEqual([await klass(), await row(ids[0]), await row(ids[1])], [DELAY, DELAY, DELAY])
  assert.equal((await set('normal')).moved, true); assert.deepEqual([await klass(), await row(ids[0]), await row(ids[1])], [STANDARD, DELAY, STANDARD])
}))

test('every kind of approval survives repeated schedule changes; ordinary students follow the class each time', () => using(async ({ db, s, ids, approve, set, row, klass, teacher }) => {
  const [likeStandard, likeDelay, likeWednesday, deadlineOnly, closingOnly, makeup, noted, ordinary] = ids
  const own: [string, string[]][] = [[likeStandard, STANDARD], [likeDelay, DELAY], [likeWednesday, WEDNESDAY], [deadlineOnly, [at('09:40'), STANDARD[1]]], [closingOnly, [STANDARD[0], at('10:20')]]]
  for (const [id, t] of own) await approve(id, t)
  await approve(makeup, DELAY, 'makeup'); own.push([makeup, DELAY])
  // A private note, an attendance mark and an excuse are not timing approvals: this student still follows the class.
  await db.tx(q => attendanceAction(q, teacher, { sessionId: s, ids: [noted], kind: 'disposition', value: 'required', note: 'Approved time 10:43? Ask first' }))
  await db.tx(q => attendanceAction(q, teacher, { sessionId: s, ids: [noted], kind: 'attendance', value: 'present', note: 'Approved' }))
  await db.tx(q => excuseBatch(q, teacher, { sessionId: s, ids: [noted] }))
  assert.deepEqual((await db.tx(q => approvedTimes(q, s))).sort(), own.map(x => x[0]).sort())
  const paper = async () => JSON.stringify([await db.query("select id,metadata,created_at from audit_log where entity_id=$1 and action in ('bell.timing','bell.makeup') order by id", [s]), await db.query('select student_id,exception_note,makeup_id from bell_roster where session_id=$1 order by student_id', [s]), await db.query('select * from bell_makeups order by id')])
  const before = await paper()
  for (const kind of ['delay', 'normal', 'wednesday', 'normal', 'delay', 'wednesday', 'delay', 'none', 'automatic', 'delay', 'delay', 'normal'] as DayKind[]) {
    await set(kind)
    if (kind === 'none') { // Off (order of December 29, section B): unopened work is put away whole. The next change brings all of it back.
      for (const t of ['bell_sessions where id=$1', 'bell_roster where session_id=$1']) assert.equal((await db.query(`select 1 from ${t}`, [s])).length, 0, 'nobody is on a list for a day off')
      continue
    }
    assert.deepEqual(await klass(), CLASS[kind], kind)
    assert.deepEqual([await row(ordinary), await row(noted)], [await klass(), await klass()], `ordinary, ${kind}`)
    for (const [i, [id, t]] of own.entries()) assert.deepEqual(await row(id), t, `approval ${i}, ${kind}`)
  }
  assert.equal(await paper(), before, 'approval notes, makeup records and audit entries are untouched')
}))

test('an approval belongs to its own day, and a second approval replaces the first', () => using(async ({ db, c, teacher, ids, approve, set, row, prepare }) => {
  const day = '2035-01-09', next = await prepare(day, sessionWindow(defaultSchedule('8th', '1'), day))
  await approve(ids[0], DELAY); await approve(ids[0], WEDNESDAY)
  await set('wednesday'); await set('delay'); assert.deepEqual(await row(ids[0]), WEDNESDAY)
  await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'delay'))
  const [r] = await db.query('select r.deadline=s.deadline and r.closes_at=s.closes_at as same from bell_roster r join bell_sessions s on s.id=r.session_id where s.id=$1 and r.student_id=$2', [next, ids[0]])
  assert.equal(r.same, true, 'the next day follows the class')
}))

test('students added after preparation follow the class; an approval for a new student is kept', () => using(async ({ db, c, s, teacher, spare, approve, set, row }) => {
  await set('delay')
  await db.query('update students set classroom_id=$1 where user_id=any($2::uuid[])', [c.id, spare])
  await db.tx(q => joinOpenBellWork(q, spare[0], teacher.id))
  await db.tx(q => applyEnrollmentReview(q, teacher, { sessionId: s, add: [{ id: spare[1], disposition: 'required' }, { id: spare[2], disposition: 'required' }] }))
  for (const id of spare) assert.deepEqual(await row(id), DELAY)
  await approve(spare[2], DELAY); await set('normal')
  assert.deepEqual([await row(spare[0]), await row(spare[1]), await row(spare[2])], [STANDARD, STANDARD, DELAY])
}))

test('the calendar page uses the same rule', () => using(async ({ db, teacher, ids, approve, row, klass }) => {
  await approve(ids[0], DELAY); await approve(ids[2], STANDARD)
  const save = async (kind: 'two-hour-delay' | null) => { const input = { changes: [{ day: DAY, kind, label: '' }] } as never; const p = await db.tx(q => planAcademicCalendar(q, teacher, input, false)); return db.tx(q => planAcademicCalendar(q, teacher, input, true, p.token)) }
  const r = await save('two-hour-delay'); assert.deepEqual([await klass(), await row(ids[0]), await row(ids[1]), await row(ids[2])], [DELAY, DELAY, DELAY, STANDARD])
  assert.deepEqual(r.tooEarly.map(x => x.tooEarly), [1])
  await save(null); assert.deepEqual([await klass(), await row(ids[0]), await row(ids[1]), await row(ids[2])], [STANDARD, DELAY, STANDARD, STANDARD])
}))

test('the teacher is told when a kept approval ends before Bell Work now opens', () => using(async ({ ids, approve, set, row }) => {
  await approve(ids[0], STANDARD); await approve(ids[1], DELAY)
  const r = await set('delay'); assert.equal(r.tooEarly, 1); assert.deepEqual(await row(ids[0]), STANDARD)
  assert.match(tooEarlyNotice([r]), new RegExp(`now end before Bell Work opens: 1 in ${r.name}\\. Approve a new time`))
  const back = await set('normal'); assert.equal(back.tooEarly, 0); assert.equal(tooEarlyNotice([back]), '')
}))

test('after delay and back: access until the approved closing time, punctuality by the approved deadline, one on-time award, same in the export', () => using(async ({ db, s, teacher, ids, approve, set, nowIs, submit, row }) => {
  const [early, late, closed, ordinary, ordinaryLate, ordinaryClosed, closingOnly] = ids
  for (const id of [early, late, closed]) await approve(id, DELAY)
  await approve(closingOnly, [STANDARD[0], at('10:40')])
  await set('delay'); await set('normal')
  const xp = async (id: string) => Number((await db.query('select xp from students where user_id=$1', [id]))[0].xp), start = await xp(early), startLate = await xp(late)
  await nowIs('09:10'); assert.equal((await submit(ordinary)).status, 'on time')
  await nowIs('09:30'); assert.equal((await submit(ordinaryLate)).status, 'late')
  await nowIs('10:20') // the class closed at 10:00
  await assert.rejects(submit(ordinaryClosed), /window is closed/)
  assert.equal((await submit(closingOnly)).status, 'late', 'a later closing time gives access, not a later deadline')
  assert.equal((await submit(early)).status, 'on time'); assert.ok(await xp(early) > start)
  await nowIs('10:50'); assert.equal((await submit(late)).status, 'late'); assert.equal(await xp(late), startLate)
  await nowIs('11:11'); await assert.rejects(submit(closed), /window is closed/)

  // Grading record and weekly Excel file. Expected times come from the approval and the class, not from the roster row.
  const [shown] = await db.query('select opens_at from bell_sessions where id=$1', [s]), by = new Date(shown.opens_at).getTime() - Date.parse(at('09:00'))
  const due = (t: string) => new Date(Date.parse(t) + by).toISOString()
  assert.equal((await row(early))[0], due(DELAY[0]))
  const days = new Map((await db.tx(q => weeklyLedger(q, teacher, { from: DAY, to: DAY }))).flatMap(g => g.days).filter(d => d.sessionId === s).map(d => [d.studentId, [d.status, d.deadline]]))
  const expected: [string, string, string][] = [[early, 'on time', DELAY[0]], [late, 'late', DELAY[0]], [closed, 'missing', DELAY[0]], [ordinary, 'on time', STANDARD[0]], [ordinaryLate, 'late', STANDARD[0]], [ordinaryClosed, 'missing', STANDARD[0]], [closingOnly, 'late', STANDARD[0]], [ids[7], 'missing', STANDARD[0]]]
  for (const [id, status, t] of expected) assert.deepEqual(days.get(id), [status, due(t)])
  const book = await db.tx(q => createWeeklyExport(q, teacher, { grade: '8th', monday: DAY })), sheet = readXlsx(book.workbook).sheets.find(x => x.name === 'Bell Work Responses')!, head = sheet.rows[0].map(x => String(x.value))
  const rows = sheet.rows.slice(1).filter(r => r[0]?.value).map(r => ['assignment_status', 'accommodation'].map(n => String(r[head.indexOf(n)]?.value ?? '')).join('|')).sort()
  assert.deepEqual(rows, ['late|', 'late|', 'late|adjusted deadline', 'missing|', 'missing|', 'missing|adjusted deadline', 'on time|', 'on time|adjusted deadline'])
}))

test('once opened, or once anyone has answered, a schedule change alters nothing: answers, times, punctuality, XP, approvals', () => using(async ({ db, s, ids, approve, set, nowIs, submit }) => {
  await approve(ids[0], DELAY); await nowIs('09:10'); await submit(ids[1]); await submit(ids[0], 'Approved student, early')
  await submit(ids[0], 'Approved student, changed', 1)
  const all = async () => JSON.stringify([await db.query('select * from bell_sessions where id=$1', [s]), await db.query('select * from bell_roster where session_id=$1 order by student_id', [s]), await db.query('select * from bell_responses order by id'), await db.query('select * from bell_response_revisions order by response_id,revision'), await db.query('select * from xp_events order by id'), await db.query('select user_id,xp from students order by user_id')])
  const before = await all()
  for (const kind of ['delay', 'wednesday', 'normal'] as DayKind[]) { assert.equal((await set(kind)).moved, false); assert.equal(await all(), before, kind) }
  await db.query("update bell_sessions set opens_at=now()+interval '1 minute', deadline=now()+interval '2 minutes', closes_at=now()+interval '3 minutes' where id=$1", [s]) // answered, but not open
  const answered = await all(); assert.equal((await set('delay')).moved, false); assert.equal(await all(), answered)
}))

// ---- two database connections -------------------------------------------------------------------------------------
const two = { skip: process.env.TEST_DATABASE_URL ? false : 'needs two PostgreSQL connections' }
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r }); return { open, wait } }
const pause = (ms: number) => new Promise(r => setTimeout(r, ms))

test('an approval being saved while the schedule changes is kept, even when it equals the old class times', two, () => using(async ({ db, s, teacher, ids, set, row }) => {
  const held = gate(), go = gate()
  const approval = db.tx(async q => { await attendanceAction(q, teacher, { sessionId: s, ids: [ids[0]], kind: 'timing', note: 'Fictional', deadline: STANDARD[0], closesAt: STANDARD[1] }); held.open(); await go.wait })
  await held.wait; const change = set('delay'); let done = false; void change.then(() => { done = true })
  await pause(500); assert.equal(done, false, 'the change waits for the approval'); go.open()
  const [, r] = await Promise.all([approval, change]); assert.equal(r.moved, true)
  assert.deepEqual([await row(ids[0]), await row(ids[1])], [STANDARD, DELAY])
}))

test('an approval that arrives during the change waits, is kept, and is checked against the new opening time', two, () => using(async ({ db, c, teacher, ids, approve, row }) => {
  const held = gate(), go = gate()
  const change = db.tx(async q => { await setSchoolDay(q, teacher, [c.id], DAY, 'delay'); held.open(); await go.wait })
  await held.wait; const good = approve(ids[0], [at('10:50'), at('11:20')]), early = approve(ids[1], STANDARD)
  const results = Promise.allSettled([good, early]); await pause(500); go.open(); await change
  assert.deepEqual((await results).map(r => r.status), ['fulfilled', 'rejected'], 'an approval that would end before the new opening is refused, not saved unusable')
  assert.deepEqual([await row(ids[0]), await row(ids[1])], [[at('10:50'), at('11:20')], DELAY])
}))

test('a student added during the change gets the new class times', two, () => using(async ({ db, c, s, teacher, spare, row, klass }) => {
  await db.query('update students set classroom_id=$1 where user_id=any($2::uuid[])', [c.id, spare])
  const held = gate(), go = gate()
  const change = db.tx(async q => { await setSchoolDay(q, teacher, [c.id], DAY, 'delay'); held.open(); await go.wait })
  await held.wait
  const adds = [db.tx(q => applyEnrollmentReview(q, teacher, { sessionId: s, add: [{ id: spare[0], disposition: 'required' }] })), db.tx(q => joinOpenBellWork(q, spare[1], teacher.id))]
  await pause(500); go.open(); await Promise.all([change, ...adds])
  assert.deepEqual([await klass(), await row(spare[0]), await row(spare[1])], [DELAY, DELAY, DELAY])
}))

test('many schedule changes and approvals at once: no deadlock, nothing lost', two, () => using(async ({ ids, approve, set, row, klass }) => {
  const own = ids.slice(0, 4).map((id, i) => [id, [at(`10:4${i}`), at(`11:1${i}`)]] as [string, string[]]), kinds: DayKind[] = ['delay', 'normal', 'wednesday', 'delay', 'normal', 'delay']
  const all = await Promise.allSettled([...kinds.map(k => set(k)), ...own.map(([id, t]) => approve(id, t))])
  assert.deepEqual(all.filter(r => r.status === 'rejected').map(r => String((r as PromiseRejectedResult).reason)), [])
  for (const [id, t] of own) assert.deepEqual(await row(id), t)
  for (const id of ids.slice(4)) assert.deepEqual(await row(id), await klass())
}))
