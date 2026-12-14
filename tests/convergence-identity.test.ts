// Convergence: one stable student identity across intake (060) and Bell Work (007–009).
// Bell Work evidence is keyed to students.user_id and the classroom at preparation time, so
// transfers, deactivation and return in a later quarter must never rewrite or drop it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { saveLesson, saveDisplay, publishDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { openBell, submitBell } from '../src/lib/bell-work/server.ts'
import { transferStudents, setStudentsActive, studentHistory } from '../src/lib/intake/students.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('Bell Work history survives transfer, deactivation and return; old classroom stays closed to the student', async () => {
  const db = await freshDb()
  try {
    const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
    const [other] = await db.query("select * from classrooms where id<>$1 order by campaign_grade desc limit 1", [cls.id])
    const [admin] = await db.query("select id from app_users where role='admin' limit 1")
    const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
    const adminUser = { id: admin.id, role: 'admin' } as SessionUser
    await db.query("update seasons set starts_on='2026-11-01',ends_on='2027-02-01' where status='active'")
    const l = lessonInput.parse({ grade: '8th', course: 'CS', week: 2, lessonNumber: 4, instructionalDay: 1, title: 'Identity check', body: { bellWork: 'Fictional question' } })
    const t = await saveLesson(db, teacher, l)
    const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, 0))
    await db.tx(q => publishDisplay(q, teacher, cls.id, d.version))
    const session = await db.tx(q => openBell(q, teacher, cls.id, '2026-12-14'))
    await db.query("update bell_sessions set opens_at=now()-interval '1 hour',deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where id=$1", [session.id])
    await db.query("update bell_roster set deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where session_id=$1", [session.id])

    const [st] = await db.query('select user_id from students where classroom_id=$1 limit 1', [cls.id])
    const student = { id: st.user_id, role: 'student' } as SessionUser
    await db.tx(q => submitBell(q, student, session.id, 'my original answer', 0))
    const before = await db.query('select r.*, b.classroom_id from bell_responses r join bell_roster b using(session_id,student_id) where r.student_id=$1', [st.user_id])

    // Transfer: the evidence stays with the original classroom and is unchanged.
    await db.tx(q => transferStudents(q, adminUser, [st.user_id], other.id))
    const afterMove = await db.query('select r.*, b.classroom_id from bell_responses r join bell_roster b using(session_id,student_id) where r.student_id=$1', [st.user_id])
    assert.deepEqual(afterMove, before)
    assert.equal(afterMove[0].classroom_id, cls.id)
    // …and the student can no longer write into the old classroom's session.
    await assert.rejects(() => db.tx(q => submitBell(q, student, session.id, 'revise after transfer', 1)))

    // Deactivate and restore (a returning student): nothing is deleted or rewritten.
    await db.tx(q => setStudentsActive(q, adminUser, [st.user_id], false))
    await db.tx(q => setStudentsActive(q, adminUser, [st.user_id], true))
    const afterReturn = await db.query('select r.*, b.classroom_id from bell_responses r join bell_roster b using(session_id,student_id) where r.student_id=$1', [st.user_id])
    assert.deepEqual(afterReturn, before)
    const [rev] = await db.query('select count(*)::int as n from bell_response_revisions where response_id=$1', [before[0].id])
    assert.equal(rev.n, 1)

    // Enrollment history records the move; the student row cannot be deleted while evidence exists.
    const h = await studentHistory(db, adminUser, st.user_id)
    assert.ok(h.enrollments.length >= 2)
    await assert.rejects(() => db.query('delete from students where user_id=$1', [st.user_id]))
  } finally { await db.close() }
})
