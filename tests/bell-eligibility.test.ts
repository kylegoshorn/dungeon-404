// Part A2 regression: a student approved after Bell Work was prepared gets it at once. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bellWeek, openWindow, closeWindow, submit, type Db } from './helpers-bell.ts'
import { uuid } from './helpers.ts'
import { setRegistrationOpen, registerStudent, pendingRegistrations, approveRegistration } from '../src/lib/enrollment/registration.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { joinOpenBellWork } from '../src/lib/bell-work/roster.ts'
import { enrollmentReview } from '../src/lib/bell-work/enrollment-review.ts'
import { transferStudent, setStudentActive } from '../src/lib/intake/enrollment.ts'
import { weeklyLedger } from '../src/lib/grading/ledger.ts'
import { openBell } from '../src/lib/bell-work/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

type W = Awaited<ReturnType<typeof bellWeek>>
let n = 0
/** The real path: the student registers with the class code and the teacher approves. No seat is assigned. */
async function approve(db: Db, teacher: SessionUser, classroomId: string) {
  await db.tx(q => setRegistrationOpen(q, teacher, classroomId, true, 30))
  const [{ join_code }] = await db.query<{ join_code: string }>('select join_code from classroom_registration where classroom_id=$1', [classroomId])
  const r = await registerStudent(db, { first: 'Morgan' + String.fromCharCode(97 + n++), initial: 'G', code: join_code, pin: '482913', confirm: '482913', requestId: uuid() })
  assert.equal(r.status, 'pending')
  const [p] = await db.tx(q => pendingRegistrations(q, teacher, classroomId))
  return (await db.tx(q => approveRegistration(q, teacher, p.id, { isDemo: false }))).studentId
}
const rosterOf = (db: Db, id: string) => db.query('select r.session_id, r.classroom_id, r.disposition, r.exception_note, r.deadline, r.closes_at from bell_roster r where r.student_id=$1', [id])
const later = (m: number) => new Date(Date.now() + m * 60_000).toISOString()

test('approved after publication, before the cutoff: Bell Work is there with the class deadline, and on time earns 5 XP', async () => {
  const w = await bellWeek(); const { db, sessions, cls, teacher } = w
  try {
    await openWindow(db, sessions[0])
    const seats = await db.query('select cells from seating_charts where classroom_id=$1', [cls.id])
    const id = await approve(db, teacher, cls.id)
    const rows = await rosterOf(db, id)
    assert.equal(rows.length, 1, 'only the open session, not days that closed before they joined'); assert.equal(rows[0].session_id, sessions[0]); assert.equal(rows[0].disposition, 'required')
    const [s] = await db.query('select deadline, closes_at from bell_sessions where id=$1', [sessions[0]])
    assert.equal(String(rows[0].deadline), String(s.deadline)); assert.equal(String(rows[0].closes_at), String(s.closes_at))
    assert.deepEqual(await db.query('select cells from seating_charts where classroom_id=$1', [cls.id]), seats, 'no seat was needed or assigned')
    const r = await submit(db, sessions[0], id, 'First day answer')
    assert.equal(r.status, 'on time'); assert.equal(r.xpAwarded, 5)
    assert.deepEqual((await enrollmentReview(db, teacher, sessions[0])).joined, [])
    // Repeating the join changes nothing and never disturbs the submission.
    assert.deepEqual(await db.tx(q => joinOpenBellWork(q, id, null)), [])
    assert.equal((await db.query('select response from bell_responses where student_id=$1', [id]))[0].response, 'First day answer')
  } finally { await db.close() }
})

test('approved after the cutoff: can still answer, is late, earns no XP; approved after close: nothing is owed', async () => {
  const w = await bellWeek(); const { db, sessions, cls, teacher } = w
  try {
    await openWindow(db, sessions[0], false)
    const late = await approve(db, teacher, cls.id)
    const [row] = await rosterOf(db, late); assert.match(row.exception_note, /after the on-time cutoff/)
    const r = await submit(db, sessions[0], late, 'late first day'); assert.equal(r.status, 'late'); assert.equal(r.xpAwarded, 0)
    await closeWindow(db, sessions[0])
    const after = await approve(db, teacher, cls.id)
    assert.deepEqual(await rosterOf(db, after), [])
    await assert.rejects(() => submit(db, sessions[0], after, 'x'), /unavailable/)
    assert.deepEqual(await weeklyLedger(db, teacher, { seasonId: w.season, week: w.week, studentId: after }), [], 'never missing for a day before they joined')
    assert.ok((await enrollmentReview(db, teacher, sessions[0])).joined.some(j => j.student_id === after), 'the teacher can still add them deliberately')
  } finally { await db.close() }
})

test('registered before publication is copied in; before the window opens the student already belongs', async () => {
  const w = await bellWeek({ days: ['2026-12-14'] }); const { db, sessions, cls, teacher } = w
  try {
    const early = await approve(db, teacher, cls.id)
    await db.query("update seasons set ends_on='2027-06-01' where status='active'")
    const next = await db.tx(q => openBell(q, teacher, cls.id, '2027-05-04'))       // prepared after they joined
    assert.deepEqual((await rosterOf(db, early)).map(r => r.session_id), [next.id])
    const waiting = await approve(db, teacher, cls.id)                                // joined while it is waiting to open
    assert.deepEqual((await rosterOf(db, waiting)).map(r => r.session_id), [next.id])
    await assert.rejects(() => submit(db, next.id, waiting, 'early'), /closed/)
    assert.equal(sessions.length, 1)
  } finally { await db.close() }
})

test('no access to another class; moving class follows the student; same-day work is never asked for twice', async () => {
  const w = await bellWeek(); const { db, sessions, cls, teacher, admin, students } = w
  try {
    await openWindow(db, sessions[0])
    const [other] = await db.query("select * from classrooms where campaign_grade='7th' and teacher_id=$1 limit 1", [teacher.id])
    const outsider = await approve(db, teacher, other.id)
    assert.deepEqual(await rosterOf(db, outsider), [])
    await assert.rejects(() => submit(db, sessions[0], outsider, 'not my class'), /unavailable/)
    await db.tx(q => transferStudent(q, admin.id, outsider, cls.id))
    assert.deepEqual((await rosterOf(db, outsider)).map(r => r.session_id), [sessions[0]])
    assert.equal((await submit(db, sessions[0], outsider, 'moved in')).status, 'on time')
    // A student who already answered today moves to a class with its own open Bell Work: shown as not required there.
    const [{ id: twin }] = await db.query<{ id: string }>(`insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by)
      select $2,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by from bell_sessions where id=$1 returning id`, [sessions[0], other.id])
    await submit(db, sessions[0], students[0], 'done here')
    await db.tx(q => transferStudent(q, admin.id, students[0], other.id))
    const [t] = (await rosterOf(db, students[0])).filter(r => r.session_id === twin)
    assert.equal(t.disposition, 'not required')
    assert.equal((await db.query('select count(*)::int as n from bell_responses where student_id=$1', [students[0]]))[0].n, 1, 'the earlier submission is untouched')
  } finally { await db.close() }
})

test('teacher decisions survive a deactivate and return; the race with preparation leaves nobody out', async () => {
  const w = await bellWeek(); const { db, sessions, cls, teacher, admin, students } = w
  try {
    await openWindow(db, sessions[0])
    const deadline = later(30), closesAt = later(90)
    await db.tx(q => attendanceAction(q, teacher, { sessionId: sessions[0], ids: [students[0]], kind: 'timing', note: 'Extra time', deadline, closesAt }))
    await db.tx(q => setStudentActive(q, admin.id, students[0], false)); await db.tx(q => setStudentActive(q, admin.id, students[0], true))
    const mine = (await rosterOf(db, students[0])).find(r => r.session_id === sessions[0])!
    assert.equal(new Date(mine.deadline).toISOString(), deadline); assert.equal(mine.exception_note, 'Extra time')
    await db.query("update seasons set ends_on='2027-06-01' where status='active'")
    // Approval and preparation at the same moment (truly concurrent on PostgreSQL).
    const [id, session] = await Promise.all([approve(db, teacher, cls.id), new Promise(r => setTimeout(r, 40)).then(() => db.tx(q => openBell(q, teacher, cls.id, '2027-05-04')))])
    assert.ok((await rosterOf(db, id)).some(r => r.session_id === session.id))
  } finally { await db.close() }
})
