// Sprint 16: Friday grading edge cases. A response that changes after export, import, daily
// approval or weekly approval can never carry a stale grade into Canvas or a family report.
// Fictional data only; no AI service is called (Gemini results are simulated CSV text).
import { legacyIdentity } from './helpers.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bellWeek, openWindow, closeWindow, submit } from './helpers-bell.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { approveDaily, approveWeek, resolveFlag, weeklyLedger } from '../src/lib/grading/ledger.ts'
import { createBatch, previewImport, commitImport, acceptSuggestions, RETURN_HEADER, type Snapshot } from '../src/lib/grading/gemini.ts'
import { canvasPreview } from '../src/lib/grading/canvas.ts'
import { studentReport, reportBlocks } from '../src/lib/grading/reports.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const config = { dailyPoints: 2, weeklyMax: null, late: { mode: 'percent of daily', value: 50 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional.', levels: [] }

async function friday() {
  const ctx = await bellWeek()
  await legacyIdentity(ctx.db) // these flows include the legacy server-side Canvas export
  const { db, sessions, students: [a, b] } = ctx
  for (const s of sessions) { await openWindow(db, s); await submit(db, s, a, `Avery answer for ${s.slice(0, 4)}`); await submit(db, s, b, `Blake answer for ${s.slice(0, 4)}`); await closeWindow(db, s) }
  const policy = await savePolicy(db, ctx.teacher, { name: 'Fictional', config })
  const out = await db.tx(q => createBatch(q, ctx.teacher, { classroomIds: [ctx.cls.id], seasonId: ctx.season, week: 5, policyId: policy.id }))
  const [batch] = await db.query('select snapshot from grading_batches where id=$1', [out.batchId])
  const snap = batch.snapshot as Snapshot
  const refOf = (id: string) => Object.entries(snap.refs).find(([, s]) => s === id)![0]
  const line = (id: string, over: Record<string, string> = {}) => {
    const d = snap.daily[id]
    const v: Record<string, string> = { export_batch_id: out.batchId, student_ref_id: d.ref, daily_response_id: id, response_revision: String(d.revision), grading_policy_version: '1', suggested_score: d.status === 'missing' ? '0' : '2', maximum_points: '2', flag_category: '', flag_explanation: '', suggested_weekly_total: '', ...over }
    return RETURN_HEADER.map(h => v[h]).join(',')
  }
  return { ...ctx, a, b, policy, out, snap, refOf, line, ids: Object.keys(snap.daily).sort() }
}

test('simulated Gemini results: incomplete, malformed, unauthorized and stale files are handled without guessing', async () => {
  const f = await friday()
  const { db, teacher, out, ids, line } = f
  try {
    // Wrong header, and a student, are refused outright.
    await assert.rejects(() => previewImport(db, teacher, out.batchId, 'student,score\nx,1'), /header was not found|Unexpected columns/)
    await assert.rejects(() => previewImport(db, { id: f.a, role: 'student' } as SessionUser, out.batchId, RETURN_HEADER.join(',')))

    // Incomplete file: half the rows, one truncated row. Valid rows import; the rest are listed as missing.
    const half = ids.slice(0, Math.floor(ids.length / 2))
    const truncated = line(ids[ids.length - 1]).split(',').slice(0, 6).join(',')
    const pv = await previewImport(db, teacher, out.batchId, [RETURN_HEADER.join(','), ...half.map(id => line(id)), truncated].join('\n'))
    assert.equal(pv.valid.length, half.length)
    assert.ok(pv.rejected.some(r => r.reason === 'wrong number of columns'))
    assert.equal(pv.missing.length, ids.length - half.length - 1)
    await db.tx(q => commitImport(q, teacher, out.batchId, [RETURN_HEADER.join(','), ...half.map(id => line(id)), truncated].join('\n'), pv.hash))

    // The rest arrives later in a second file; rows already imported are rejected, never doubled.
    const rest = ids.slice(half.length)
    const pv2 = await previewImport(db, teacher, out.batchId, [RETURN_HEADER.join(','), ...ids.map(id => line(id))].join('\n'))
    assert.equal(pv2.valid.length, rest.length)
    assert.equal(pv2.rejected.filter(r => r.reason === 'already imported for this batch').length, half.length)
    const [{ n }] = await db.query('select count(*)::int n from bell_suggestions where batch_id=$1', [out.batchId])
    assert.equal(n, half.length)
  } finally { await db.close() }
})

test('a response revised after export or import is never accepted with the old suggestion', async () => {
  const f = await friday()
  const { db, teacher, out, ids, line, sessions, a, refOf } = f
  try {
    const csv = [RETURN_HEADER.join(','), ...ids.map(id => line(id))].join('\n')
    const pv = await previewImport(db, teacher, out.batchId, csv)
    await db.tx(q => commitImport(q, teacher, out.batchId, csv, pv.hash))

    // Avery revises day 1 after the import (window reopened for a fictional late revision).
    await openWindow(db, sessions[0], false)
    await submit(db, sessions[0], a, 'Avery REVISED answer after the Gemini export', 1)
    await closeWindow(db, sessions[0])
    const avery = ids.find(id => id.startsWith(refOf(a)) && id.endsWith('2026-12-14'))!

    const [g] = await weeklyLedger(db, teacher, { classroomIds: [f.cls.id], seasonId: f.season, week: 5, studentId: a })
    assert.equal(g.days[0].suggestion?.stale, true, 'the grading screen marks the suggestion as out of date')
    const acc = await db.tx(q => acceptSuggestions(q, teacher, out.batchId, ids))
    assert.ok(acc.skipped.some(s => s.dailyId === avery && s.reason === 'response changed since export'))
    const [ev] = await db.query('select count(*)::int n from bell_evaluations where session_id=$1 and student_id=$2', [sessions[0], a])
    assert.equal(ev.n, 0, 'no evaluation was written for the revised response')
  } finally { await db.close() }
})

test('flags, adjusted grades and stale approvals: the week cannot be approved or exported on old evidence', async () => {
  const f = await friday()
  const { db, teacher, out, ids, line, sessions, a, b, cls, season, policy, refOf } = f
  try {
    const flagged = ids.find(id => id.startsWith(refOf(b)) && id.endsWith('2026-12-15'))!
    const csv = [RETURN_HEADER.join(','), ...ids.map(id => id === flagged ? line(id, { suggested_score: '1', flag_category: 'possible outside assistance', flag_explanation: 'Fictional: phrasing differs.' }) : line(id))].join('\n')
    const pv = await previewImport(db, teacher, out.batchId, csv)
    assert.equal(pv.flags.length, 1)
    await db.tx(q => commitImport(q, teacher, out.batchId, csv, pv.hash))
    const acc = await db.tx(q => acceptSuggestions(q, teacher, out.batchId, ids))
    assert.ok(acc.skipped.some(s => s.dailyId === flagged), 'flagged rows need an individual decision')

    // Teacher reviews the flag, resolves it and adjusts the suggested grade (1 → 2) with a comment.
    const [flag] = await db.query("select id from bell_review_flags where session_id=$1 and student_id=$2 and resolved_at is null", [sessions[1], b])
    await db.tx(q => resolveFlag(q, teacher, flag.id))
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[1], studentId: b, policyId: policy.id, points: 2, comment: 'Talked with the student; the work is theirs.' }))
    const [e] = await db.query('select points, source, comment from bell_evaluations where session_id=$1 and student_id=$2', [sessions[1], b])
    assert.deepEqual([Number(e.points), e.source], [2, 'manual'])

    // Avery revises day 2 after its daily evaluation: weekly approval is refused until it is re-approved.
    await openWindow(db, sessions[1], false); await submit(db, sessions[1], a, 'Avery second thoughts', 1); await closeWindow(db, sessions[1])
    await assert.rejects(() => db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: policy.id, points: 6 })), /Re-approve the revised response/)
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[1], studentId: a, policyId: policy.id, points: 2 }))
    for (const s of [a, b]) await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: s, policyId: policy.id, points: 6 }))

    await db.query(`insert into student_contacts(student_id, canvas_user_id) values ($1,'7001'),($2,'7002') on conflict (student_id) do update set canvas_user_id=excluded.canvas_user_id`, [a, b])
    const gradebook = ['Student,ID,SIS User ID,SIS Login ID,Section,Bell Work Week 5 (555)', '    Points Possible,,,,,6', 'Avery,7001,,,P1,', 'Blake,7002,,,P1,'].join('\n')
    const input = { csv: gradebook, assignment: 'Bell Work Week 5 (555)', seasonId: season, week: 5 }
    assert.deepEqual((await canvasPreview(db, teacher, input)).rows.filter(r => r.canvasId).map(r => r.status), ['update', 'update'])

    // After weekly approval, Avery revises day 3 (a fictional late revision): the weekly grade is out of date.
    await openWindow(db, sessions[2], false); await submit(db, sessions[2], a, 'Avery changed this after Friday', 1); await closeWindow(db, sessions[2])
    const [g] = await weeklyLedger(db, teacher, { classroomIds: [cls.id], seasonId: season, week: 5, studentId: a })
    assert.equal(g.weekGrade?.stale, true)
    const rows = (await canvasPreview(db, teacher, input)).rows.filter(r => r.canvasId)
    assert.equal(rows.find(r => r.canvasId === '7001')!.status, 'needs re-approval')
    assert.equal(rows.find(r => r.canvasId === '7001')!.next, '', 'the Canvas cell is left unchanged')
    assert.equal(rows.find(r => r.canvasId === '7002')!.status, 'update', 'other students are unaffected')
    const report = await studentReport(db, teacher, a, { kind: 'week', seasonId: season, week: 5 })
    assert.equal(report.weeks[0].grade?.stale, true)
    assert.ok(JSON.stringify(reportBlocks(report, 'weekly')).includes('Being re-reviewed by the teacher'))
    assert.ok(!JSON.stringify(reportBlocks(report, 'weekly')).includes('6/6'), 'the out-of-date grade is not shown to families')

    // Re-approving the daily evaluation and the week clears it.
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[2], studentId: a, policyId: policy.id, points: 2 }))
    await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: policy.id, points: 6 }))
    assert.equal((await canvasPreview(db, teacher, input)).rows.find(r => r.canvasId === '7001')!.status, 'update')
  } finally { await db.close() }
})
