// Sprint 19 · Classroom phase transitions: teacher-controlled, per class, audited, and independent of
// Bell Work timing and the Mission Timer. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { currentPhase, setPhase, PHASES } from '../src/lib/classroom/phase.ts'
import { timerOp } from '../src/lib/classroom/timer.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('classroom phase: every transition, one class only, staff-only, never touches Bell Work or the timer', async () => {
  const db = await freshDb()
  const [t] = await db.query("select id from app_users where username='demo.teacher'")
  const teacher = { id: t.id, role: 'teacher' } as SessionUser
  const [a, b] = await db.query("select id from classrooms order by period limit 2")
  assert.deepEqual(await currentPhase(db, a.id), { phase: 'before', since: null })
  await db.tx(q => timerOp(q, teacher, a.id, { op: 'start', ms: 5 * 60_000, label: 'Exit ticket', sound: false }, 0))
  const timer = await db.query('select state, ends_at, version from mission_timers where classroom_id=$1', [a.id])
  const bell = await db.query('select id, deadline, closes_at from bell_sessions order by id')
  // Walk forward through every phase, then jump backwards (the teacher may revisit any phase).
  for (const [id] of [...PHASES.slice(1), PHASES[2]]) {
    const r = await db.tx(q => setPhase(q, teacher, a.id, id))
    assert.equal(r.phase, id)
    assert.equal((await currentPhase(db, a.id)).phase, id)
  }
  // Other class unaffected; repeat of the same phase is a no-op.
  assert.equal((await currentPhase(db, b.id)).phase, 'before')
  const n = (await db.query("select count(*)::int n from audit_log where action='classroom.phase'"))[0].n
  await db.tx(q => setPhase(q, teacher, a.id, 'instruction'))
  assert.equal((await db.query("select count(*)::int n from audit_log where action='classroom.phase'"))[0].n, n)
  assert.equal(n, PHASES.length)
  // Refusals.
  await assert.rejects(db.tx(q => setPhase(q, teacher, a.id, 'recess')), /Unknown classroom phase/)
  const student = { id: (await db.query('select user_id from students limit 1'))[0].user_id, role: 'student' } as SessionUser
  await assert.rejects(db.tx(q => setPhase(q, student, a.id, 'cleanup')), /Staff/)
  const [other] = await db.query("insert into app_users(role,username,display_name) values('teacher','phase-other','Other') returning id")
  await assert.rejects(db.tx(q => setPhase(q, { id: other.id, role: 'teacher' } as SessionUser, a.id, 'cleanup')))
  assert.equal((await currentPhase(db, a.id)).phase, 'instruction')
  // Bell Work clocks and the Mission Timer are untouched by phase changes.
  assert.deepEqual(await db.query('select state, ends_at, version from mission_timers where classroom_id=$1', [a.id]), timer)
  assert.deepEqual(await db.query('select id, deadline, closes_at from bell_sessions order by id'), bell)
  // A new school day starts at "Before class".
  assert.equal((await currentPhase(db, a.id, new Date(Date.now() + 36 * 3600_000))).phase, 'before')
})
