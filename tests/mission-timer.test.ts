// Sprint 18 · Mission Timer: server-stored, refresh-safe timing; separate from Bell Work. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { applyTimer, viewTimer, IDLE, TIMER_PRESETS, hallTimerLine, formatClock } from '../src/lib/classroom/timer-model.ts'
import { timerOp, loadTimer } from '../src/lib/classroom/timer.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const at = (s: number) => new Date(Date.UTC(2027, 1, 12, 16, 0, s))

test('timer model: start, pause, resume, extend and reset derive from stored times', () => {
  assert.deepEqual([...TIMER_PRESETS], [1, 2, 3, 5, 10, 15, 20, 30])
  let r = applyTimer(IDLE, { op: 'start', ms: 5 * 60_000, label: 'Partner coding' }, at(0))
  assert.equal(viewTimer(r, at(30)).remainingMs, 270_000)
  r = applyTimer(r, { op: 'pause' }, at(60))
  assert.equal(r.remaining_ms, 240_000)
  assert.equal(viewTimer(r, at(600)).remainingMs, 240_000, 'a paused timer does not count down')
  assert.throws(() => applyTimer(r, { op: 'pause' }, at(61)), /not running/)
  r = applyTimer(r, { op: 'resume' }, at(100))
  assert.equal(viewTimer(r, at(100)).remainingMs, 240_000)
  r = applyTimer(r, { op: 'extend', ms: 60_000 }, at(100))
  assert.equal(viewTimer(r, at(100)).remainingMs, 300_000)
  assert.equal(viewTimer(r, at(400)).state, 'finished')
  const again = applyTimer(r, { op: 'extend', ms: 60_000 }, at(500))
  assert.equal(viewTimer(again, at(500)).state, 'running', 'extending a finished timer restarts it with the added time')
  const reset = applyTimer(again, { op: 'reset' }, at(501))
  assert.equal(reset.state, 'idle'); assert.equal(reset.label, 'Partner coding')
  assert.throws(() => applyTimer(IDLE, { op: 'start', ms: 0 }, at(0)), /between/)
  assert.throws(() => applyTimer(IDLE, { op: 'start', ms: 181 * 60_000 }, at(0)), /between/)
  assert.equal(formatClock(61_000), '1:01'); assert.equal(formatClock(3_600_000), '1:00:00')
  assert.match(hallTimerLine(viewTimer(r, at(400))).text, /time|Time|expired/i)
})

test('timer server: refresh-safe, versioned, staff-only, audited, and never touches Bell Work', async () => {
  const db = await freshDb()
  try {
    const [t] = await db.query("select id from app_users where username='demo.teacher'")
    const teacher = { id: t.id, role: 'teacher' } as SessionUser
    const [c] = await db.query("select id from classrooms where campaign_grade='7th' limit 1")
    const bellBefore = await db.query('select count(*)::int n from bell_sessions')
    const started = await db.tx(q => timerOp(q, teacher, c.id, { op: 'start', ms: 3 * 60_000, label: 'Exit ticket', sound: true }, 0, at(0)))
    assert.equal(started.state, 'running'); assert.equal(started.version, 1)
    // A "refresh" (a fresh load from the database) 45 s later shows the same countdown.
    const reloaded = await loadTimer(db, teacher, c.id, at(45))
    assert.equal(reloaded.remainingMs, 135_000); assert.equal(reloaded.label, 'Exit ticket'); assert.equal(reloaded.sound, true)
    await assert.rejects(db.tx(q => timerOp(q, teacher, c.id, { op: 'pause' }, 0, at(50))), /another screen/)
    const paused = await db.tx(q => timerOp(q, teacher, c.id, { op: 'pause' }, 1, at(50)))
    assert.equal(paused.remainingMs, 130_000)
    const student = { id: (await db.query("select user_id from students limit 1"))[0].user_id, role: 'student' } as SessionUser
    await assert.rejects(db.tx(q => timerOp(q, student, c.id, { op: 'resume' }, 2, at(60))), /Staff/)
    await assert.rejects(loadTimer(db, student, c.id), /Staff/)
    assert.deepEqual(await db.query('select count(*)::int n from bell_sessions'), bellBefore)
    const audits = await db.query("select action from audit_log where action like 'timer.%' order by id")
    assert.deepEqual(audits.map(a => a.action), ['timer.start', 'timer.pause'])
  } finally { // freshDb instances are disposable
  }
})
