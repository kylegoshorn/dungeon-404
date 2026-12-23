// Convergence Milestone B: daily classroom operations on top of the Intelligent Classroom.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { saveLesson, saveDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { publishWithBell, submitBell } from '../src/lib/bell-work/server.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { enrollmentReview, applyEnrollmentReview } from '../src/lib/bell-work/enrollment-review.ts'
import { transferStudents } from '../src/lib/intake/students.ts'
import type { SessionUser } from '../src/lib/auth.ts'

async function setup() {
  const db = await freshDb()
  const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
  const [other] = await db.query('select * from classrooms where id<>$1 order by campaign_grade desc limit 1', [cls.id])
  const [admin] = await db.query("select id from app_users where role='admin' limit 1")
  await db.query("update seasons set starts_on='2026-11-01',ends_on='2027-02-01' where status='active'")
  const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
  return { db, cls, other, teacher, admin: { id: admin.id, role: 'admin' } as SessionUser }
}
const lesson = (bellWork: string) => lessonInput.parse({ grade: '8th', course: 'CS', week: 4, lessonNumber: 7, instructionalDay: 1, title: 'Daily ops', body: { bellWork } })
const openNow = async (db: Awaited<ReturnType<typeof freshDb>>, sessionId: string) => {
  await db.query("update bell_sessions set opens_at=now()-interval '1 hour',deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where id=$1", [sessionId])
  await db.query("update bell_roster set deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where session_id=$1", [sessionId])
}

test('publish display + Bell Work together; a failed preparation leaves nothing published', async () => {
  const { db, cls, teacher } = await setup()
  try {
    // No question: preparation must fail and the publish must roll back with it.
    const empty = lesson('')
    const t0 = await saveLesson(db, teacher, empty)
    const d0 = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', empty, t0.id, 0))
    await assert.rejects(() => db.tx(q => publishWithBell(q, teacher, cls.id, d0.version, '2026-12-14')))
    const [still] = await db.query('select published from classroom_lessons where classroom_id=$1', [cls.id])
    assert.equal(still.published, null)

    const l = lesson('What does a loop repeat?')
    const t = await saveLesson(db, teacher, l)
    const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, d0.version))
    const r = await db.tx(q => publishWithBell(q, teacher, cls.id, d.version, '2026-12-14'))
    const [pub] = await db.query('select published from classroom_lessons where classroom_id=$1', [cls.id])
    const [s] = await db.query('select snapshot from bell_sessions where id=$1', [r.sessionId])
    assert.equal(pub.published.bellWork, 'What does a loop repeat?')
    assert.equal(s.snapshot.body.bellWork, 'What does a loop repeat?')
    // Wednesday late start keeps working through the combined path (deadline = bell + 3 minutes).
    const [{ v }] = await db.query('select version as v from classroom_lessons where classroom_id=$1', [cls.id])
    const d2 = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, v))
    const w = await db.tx(q => publishWithBell(q, teacher, cls.id, d2.version, '2026-12-16'))
    assert.equal(new Date(w.deadline).toISOString(), '2026-12-16T14:58:00.000Z')
    // Another teacher cannot publish into this classroom.
    const [stranger] = await db.query("select id from app_users where role='teacher' and id<>$1 limit 1", [cls.teacher_id])
    if (stranger) await assert.rejects(() => db.tx(q => publishWithBell(q, { id: stranger.id, role: 'teacher' } as SessionUser, cls.id, d2.version + 1, '2026-12-17')))
  } finally { await db.close() }
})

test('absence can be marked before, during and after Bell Work without touching submissions', async () => {
  const { db, cls, teacher } = await setup()
  try {
    const l = lesson('Name one input device.')
    const t = await saveLesson(db, teacher, l)
    const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, 0))
    const { sessionId } = await db.tx(q => publishWithBell(q, teacher, cls.id, d.version, '2026-12-14'))
    const [a, b] = await db.query('select student_id from bell_roster where session_id=$1 order by student_id limit 2', [sessionId])
    // Before the window opens.
    await db.query("update bell_sessions set opens_at=now()+interval '1 hour',deadline=now()+interval '2 hours',closes_at=now()+interval '3 hours' where id=$1", [sessionId])
    await db.tx(q => attendanceAction(q, teacher, { sessionId, ids: [a.student_id], kind: 'attendance', value: 'absent' }))
    // During: the absent student still submits; attendance stays as the teacher set it (a discrepancy to review).
    await openNow(db, sessionId)
    const sub = await db.tx(q => submitBell(q, { id: a.student_id, role: 'student' } as SessionUser, sessionId, 'keyboard', 0))
    assert.equal(sub.status, 'on time')
    await db.tx(q => attendanceAction(q, teacher, { sessionId, ids: [b.student_id], kind: 'attendance', value: 'absent' }))
    // After class ends.
    await db.query("update bell_sessions set closes_at=now()-interval '1 minute',deadline=now()-interval '2 minutes',opens_at=now()-interval '1 hour' where id=$1", [sessionId])
    await db.tx(q => attendanceAction(q, teacher, { sessionId, ids: [b.student_id], kind: 'attendance', value: 'present', note: 'correction' }))
    const att = await db.query('select student_id,status from bell_attendance where session_id=$1 order by student_id', [sessionId])
    assert.deepEqual(att.map(r => r.status), ['absent', 'present'])
    const [resp] = await db.query('select original_response,status,submitted_at from bell_responses where session_id=$1 and student_id=$2', [sessionId, a.student_id])
    assert.equal(resp.original_response, 'keyboard'); assert.equal(resp.status, 'on time')
  } finally { await db.close() }
})

test('reviewed late enrollment and departures; forged or stale decisions are refused', async () => {
  const { db, cls, other, teacher, admin } = await setup()
  try {
    const l = lesson('Fictional prompt')
    const t = await saveLesson(db, teacher, l)
    const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, 0))
    const { sessionId } = await db.tx(q => publishWithBell(q, teacher, cls.id, d.version, '2026-12-14'))
    await openNow(db, sessionId)
    const [newcomer] = await db.query('select user_id from students where classroom_id=$1 limit 1', [other.id])
    const [leaver, responder] = await db.query('select student_id from bell_roster where session_id=$1 order by student_id limit 2', [sessionId])
    await db.tx(q => submitBell(q, { id: responder.student_id, role: 'student' } as SessionUser, sessionId, 'done', 0))
    // Joining open Bell Work is automatic (bell-eligibility.test.ts). The review covers a day that had already closed.
    await db.query("update bell_sessions set opens_at=now()-interval '3 hours', deadline=now()-interval '2 hours', closes_at=now()-interval '1 hour' where id=$1", [sessionId])
    await db.tx(q => transferStudents(q, admin, [newcomer.user_id], cls.id))
    await db.tx(q => transferStudents(q, admin, [leaver.student_id, responder.student_id], other.id))

    await openNow(db, sessionId)
    // Nothing happened automatically for the closed day.
    const [none] = await db.query('select count(*)::int n from bell_roster where session_id=$1 and student_id=$2', [sessionId, newcomer.user_id])
    assert.equal(none.n, 0)
    const review = await enrollmentReview(db, teacher, sessionId)
    assert.deepEqual(review.joined.map(r => r.student_id), [newcomer.user_id])
    assert.deepEqual(review.departed.map(r => r.student_id), [leaver.student_id]) // the responder keeps their evidence and is not offered

    // Forged: a student from another class, or releasing the responder.
    const [outsider] = await db.query('select user_id from students where classroom_id=$1 limit 1', [other.id])
    await assert.rejects(() => db.tx(q => applyEnrollmentReview(q, teacher, { sessionId, add: [{ id: outsider.user_id, disposition: 'required' }] })))
    await assert.rejects(() => db.tx(q => applyEnrollmentReview(q, teacher, { sessionId, release: [responder.student_id] })))

    const done = await db.tx(q => applyEnrollmentReview(q, teacher, { sessionId, add: [{ id: newcomer.user_id, disposition: 'required' }], release: [leaver.student_id] }))
    assert.deepEqual(done, { added: 1, released: 1 })
    const late = await db.tx(q => submitBell(q, { id: newcomer.user_id, role: 'student' } as SessionUser, sessionId, 'joined late', 0))
    assert.equal(late.status, 'on time')
    const [rel] = await db.query('select disposition from bell_roster where session_id=$1 and student_id=$2', [sessionId, leaver.student_id])
    assert.equal(rel.disposition, 'not required')
    const audits = await db.query("select action from audit_log where action in ('bell.late-enrollment','bell.departure')")
    assert.equal(audits.length, 2)
  } finally { await db.close() }
})
