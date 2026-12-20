// Convergence Milestone C: Weekly Bell Work Grading Center.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bellWeek, openWindow, closeWindow, submit } from './helpers-bell.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { savePolicy, getPolicy, completionPoints, policyConfig } from '../src/lib/grading/policy.ts'
import { weeklyLedger, suggestedWeek, approveDaily, approveWeek, addFlag, resolveFlag, completionSummary } from '../src/lib/grading/ledger.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { approvedGradesForCanvas } from '../src/lib/grading/canvas-approved.ts'

const config = { dailyPoints: 2, weeklyMax: null, late: { mode: 'percent of daily', value: 50 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional rubric: complete sentence, on topic.', levels: [] }

test('completion summaries and policy arithmetic (no assumed values)', () => {
  assert.equal(completionSummary(5, 5, 0), '5/5')
  assert.equal(completionSummary(4, 5, 1), '4/5*')
  assert.equal(completionSummary(3, 5, 2), '3/5**')
  assert.equal(completionSummary(4, 4, 0), '4/4')
  assert.equal(completionSummary(2, 3, 0, 1), '2/3 (1 open)')
  assert.throws(() => policyConfig.parse({ ...config, dailyPoints: undefined }))
  assert.throws(() => policyConfig.parse({ ...config, rubric: '' }))
  const c = policyConfig.parse(config)
  assert.equal(completionPoints(c, 'on time'), 2)
  assert.equal(completionPoints(c, 'late'), 1)
  assert.equal(completionPoints(c, 'missing'), 0)
  assert.equal(completionPoints(policyConfig.parse({ ...config, late: { mode: 'teacher decides', value: 0 } }), 'late'), null)
  assert.equal(completionPoints(policyConfig.parse({ ...config, late: { mode: 'points deducted', value: 0.5 } }), 'late'), 1.5)
})

test('weekly ledger: on time, late, missing, open, excused; completion separate from quality; approvals and versions', async () => {
  const { db, cls, season, teacher, sessions, students } = await bellWeek()
  try {
    const [a, b, c] = students
    // Day 1: A on time, B on time. Day 2: A late (revision keeps first text), B excused. Day 3: still open.
    await openWindow(db, sessions[0]); await submit(db, sessions[0], a, 'A day 1'); await submit(db, sessions[0], b, 'B day 1'); await closeWindow(db, sessions[0])
    await openWindow(db, sessions[1], false); await submit(db, sessions[1], a, 'A day 2 late')
    await db.tx(q => attendanceAction(q, teacher, { sessionId: sessions[1], ids: [b], kind: 'disposition', value: 'excused', note: 'fictional field trip' }))
    await db.tx(q => attendanceAction(q, teacher, { sessionId: sessions[1], ids: [c], kind: 'attendance', value: 'absent' }))
    await closeWindow(db, sessions[1])
    await openWindow(db, sessions[2])

    const ledger = await weeklyLedger(db, teacher, { classroomIds: [cls.id], seasonId: season, week: 5 })
    const byId = new Map(ledger.map(g => [g.studentId, g]))
    const A = byId.get(a)!, B = byId.get(b)!, C = byId.get(c)!
    assert.equal(A.summary, '2/3 (1 open)'); assert.equal(A.onTime, 1); assert.equal(A.late, 1); assert.equal(A.missing, 0)
    assert.equal(B.summary, '1/2 (1 open)'); assert.equal(B.excused, 1)
    assert.equal(C.summary, '0/3** (1 open)'); assert.equal(C.attendanceExceptions, 1)
    // World and date filters find the same records; another world finds none.
    assert.equal((await weeklyLedger(db, teacher, { classroomIds: [cls.id], world: 2 })).length, ledger.length)
    assert.equal((await weeklyLedger(db, teacher, { classroomIds: [cls.id], world: 3 })).length, 0)
    assert.equal((await weeklyLedger(db, teacher, { classroomIds: [cls.id], from: '2026-12-15', to: '2026-12-15', studentId: a })).at(0)?.days.length, 1)

    // Weekly approval waits for open activities.
    const p1 = await savePolicy(db, teacher, { name: 'Fictional policy', config })
    await assert.rejects(() => db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: p1.id, points: 3 })))
    await closeWindow(db, sessions[2])
    const closed = new Map((await weeklyLedger(db, teacher, { classroomIds: [cls.id], week: 5 })).map(g => [g.studentId, g]))
    assert.equal(closed.get(a)!.summary, '2/3*')
    assert.equal(closed.get(b)!.summary, '1/2*')
    const pol = await getPolicy(db, teacher, p1.id)
    assert.deepEqual(suggestedWeek(closed.get(a)!, pol.config), { points: 3, maxPoints: 6, undecided: 0 }) // 2 + 1 (late 50%) + 0
    assert.deepEqual(suggestedWeek(closed.get(b)!, pol.config), { points: 2, maxPoints: 4, undecided: 0 }) // excused day out of the denominator

    // Daily approval is separate from completion and bounded by the policy.
    await assert.rejects(() => db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: a, policyId: p1.id, points: 3 })))
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: a, policyId: p1.id, points: 1.5, comment: 'Good start' }))
    const wk = await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: p1.id, points: 3, comment: 'Fictional' }))
    assert.deepEqual(wk, { points: 3, maxPoints: 6, completion: '2/3*' })
    const canvasSnapshot = await approvedGradesForCanvas(db, teacher, season, 5)
    assert.deepEqual(canvasSnapshot.find(x => x.id === a) && {points: canvasSnapshot.find(x => x.id === a)!.points, maxPoints: canvasSnapshot.find(x => x.id === a)!.maxPoints, stale: canvasSnapshot.find(x => x.id === a)!.stale}, {points:3, maxPoints:6, stale:false})
    assert.equal(canvasSnapshot.find(x => x.id === b)!.points, null)
    await assert.rejects(() => approvedGradesForCanvas(db, {id:a,role:'student'} as SessionUser, season, 5))
    await assert.rejects(() => db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: p1.id, points: 7 })))

    // A new policy version leaves the approved grade on v1.
    const p2 = await savePolicy(db, teacher, { name: 'Fictional policy', config: { ...config, dailyPoints: 5 }, policyKey: p1.policy_key })
    assert.equal(p2.version, 2)
    const [g] = await db.query('select policy_id from bell_week_grades where student_id=$1', [a])
    assert.equal(g.policy_id, p1.id)
    assert.equal((await getPolicy(db, teacher, p1.id)).config.dailyPoints, 2)

    // Response text and times are untouched by grading.
    const [resp] = await db.query('select original_response, status from bell_responses where session_id=$1 and student_id=$2', [sessions[1], a])
    assert.deepEqual(resp, { original_response: 'A day 2 late', status: 'late' })

    // Review flags are teacher prompts, resolvable.
    const f = await db.tx(q => addFlag(q, teacher, { sessionId: sessions[0], studentId: b, category: 'insufficient', explanation: 'Fictional' }))
    assert.equal((await weeklyLedger(db, teacher, { classroomIds: [cls.id], week: 5, studentId: b }))[0].flags, 1)
    await db.tx(q => resolveFlag(q, teacher, f.id))
    assert.equal((await weeklyLedger(db, teacher, { classroomIds: [cls.id], week: 5, studentId: b }))[0].flags, 0)
  } finally { await db.close() }
})

test('grading is scoped to authorized classrooms and policy owners', async () => {
  const { db, cls, season, sessions, students, teacher } = await bellWeek({ days: ['2026-12-14'] })
  try {
    const [other] = await db.query("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher','fictional_other_teacher','Other Teacher','x',true) returning id")
    const stranger = { id: other.id, role: 'teacher' } as SessionUser
    await assert.rejects(() => weeklyLedger(db, stranger, { classroomIds: [cls.id] }))
    assert.equal((await weeklyLedger(db, stranger, {})).filter(g => g.classroomId === cls.id).length, 0)
    const p = await savePolicy(db, teacher, { name: 'Mine', config })
    await assert.rejects(() => getPolicy(db, stranger, p.id))
    await assert.rejects(() => savePolicy(db, stranger, { name: 'Hijack', config, policyKey: p.policy_key }))
    await assert.rejects(() => db.tx(q => approveDaily(q, stranger, { sessionId: sessions[0], studentId: students[0], policyId: p.id, points: 1 })))
    await assert.rejects(() => db.tx(q => approveWeek(q, stranger, { classroomId: cls.id, seasonId: season, week: 5, studentId: students[0], policyId: p.id, points: 1 })))
    await assert.rejects(() => weeklyLedger(db, { id: students[0], role: 'student' } as SessionUser, {}))
  } finally { await db.close() }
})
