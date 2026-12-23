// Part A regression: punctuality belongs to the first submission, and every reader agrees. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bellWeek, openWindow, closeWindow, submit, asStudent, type Db } from './helpers-bell.ts'
import { punctualityAfter, punctualitySql, revisionPunctualitySql, decidingRevision } from '../src/lib/bell-work/punctuality.ts'
import { weeklyLedger } from '../src/lib/grading/ledger.ts'
import { schoolGeminiCsv } from '../src/lib/grading/school-gemini-csv.ts'
import { createBatch } from '../src/lib/grading/gemini.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import { bellRecognition } from '../src/lib/bell-work/recognition.ts'
import { readXlsx } from '../src/lib/sheets/xlsx-read.ts'

const cutoffPassed = (db: Db, s: string) => db.query("update bell_roster set deadline=now()-interval '1 minute' where session_id=$1", [s])
const cutoffAhead = (db: Db, s: string) => db.query("update bell_roster set deadline=now()+interval '1 hour' where session_id=$1", [s])
const rewards = async (db: Db, id: string) => (await db.query<{ n: number }>("select count(*)::int as n from xp_events where student_id=$1 and category='bell-work'", [id]))[0].n
const day = async (w: Awaited<ReturnType<typeof bellWeek>>, id: string) => (await weeklyLedger(w.db, w.teacher, { seasonId: w.season, week: w.week, studentId: id }))[0]

test('rule table: only a teacher makeup can change a late original; nothing changes an on-time original', () => {
  assert.equal(punctualityAfter(null, null, 'late'), 'late')
  assert.equal(punctualityAfter('on time', 'on time', 'late'), 'on time')
  assert.equal(punctualityAfter('on time', 'on time', 'makeup submitted'), 'on time')
  assert.equal(punctualityAfter('late', 'late', 'on time'), 'late')
  assert.equal(punctualityAfter('late', 'late', 'makeup submitted'), 'makeup submitted')
  assert.equal(punctualityAfter('late', 'makeup submitted', 'late'), 'makeup submitted')
  const r = [{ revision: 2, submitted_at: 'b', status: 'makeup submitted', deadline: 'y' }, { revision: 1, submitted_at: 'a', status: 'late', deadline: 'x' }]
  assert.equal(decidingRevision('late', r)!.revision, 1); assert.equal(decidingRevision('makeup submitted', r)!.revision, 2)
})

test('on time then revised late (Jane C.), and late then revised with the clock back before the cutoff', async () => {
  const w = await bellWeek(); const { db, sessions, students } = w
  try {
    const [jane, rewound] = students, s = sessions[0]
    await openWindow(db, s)
    const first = await submit(db, s, jane, 'First answer')
    assert.equal(first.status, 'on time'); assert.equal(first.xpAwarded, 5)
    await cutoffPassed(db, s)
    const late = await submit(db, s, rewound, 'Late first answer')
    assert.equal(late.status, 'late'); assert.equal(late.xpAwarded, 0)
    const revised = await submit(db, s, jane, 'Better answer', 1)
    assert.equal(revised.status, 'on time'); assert.equal(revised.revisionStatus, 'late'); assert.equal(revised.xpAwarded, 0)
    assert.equal(String(revised.submitted_at), String(first.submitted_at)); assert.notEqual(revised.revised_at, null)
    await cutoffAhead(db, s)                               // the rewound rehearsal clock
    const back = await submit(db, s, rewound, 'Rewound answer', 1)
    assert.equal(back.status, 'late'); assert.equal(back.revisionStatus, 'on time'); assert.equal(back.xpAwarded, 0)
    assert.equal(await rewards(db, jane), 1); assert.equal(await rewards(db, rewound), 0)

    // History keeps each revision's own time, timing and words.
    const history = await db.query('select v.revision, v.status, v.response from bell_response_revisions v join bell_responses a on a.id=v.response_id where a.student_id=$1 order by v.revision', [jane])
    assert.deepEqual(history.map(h => [h.revision, h.status, h.response]), [[1, 'on time', 'First answer'], [2, 'late', 'Better answer']])

    // Ledger, CSV and workbook agree: original punctuality, latest answer, both timestamps.
    await closeWindow(db, s)
    const g = await day(w, jane), d = g.days.find(x => x.sessionId === s)!
    assert.equal(d.status, 'on time'); assert.equal(g.onTime, 1); assert.equal(g.late, 0)
    assert.equal(d.response, 'Better answer'); assert.equal(d.original, 'First answer'); assert.ok(d.submittedAt && d.revisedAt && d.submittedAt !== d.revisedAt)
    assert.equal((await day(w, rewound)).days.find(x => x.sessionId === s)!.status, 'late')
    const csv = schoolGeminiCsv(await weeklyLedger(db, w.teacher, { seasonId: w.season, week: w.week, grade: '8th' }))
    assert.match(csv, /,On Time,"[^"]*","Better answer"/); assert.match(csv, /,Late,"[^"]*","Rewound answer"/)
    const policy = await savePolicy(db, w.teacher, { name: 'P', config: { dailyPoints: 5, weeklyMax: null, late: { mode: 'full credit' }, makeup: { mode: 'full credit' }, excused: 'exclude from denominator', rubric: 'Effort' } })
    const b = await db.tx(q => createBatch(q, w.teacher, { classroomIds: [w.cls.id], seasonId: w.season, week: w.week, policyId: policy.id }))
    const sheets = readXlsx(b.workbook).sheets.map(x => ({ name: x.name, rows: x.rows.map(r => r.map(c => c?.value ?? '')) })); assert.equal(sheets.length, 6)
    const [head, ...rows] = sheets.find(x => x.name === 'Student Responses')!.rows, col = (n: string) => head.indexOf(n)
    const mine = rows.find(r => r[col('latest_response')] === 'Better answer')!
    assert.equal(mine[col('status')], 'on time'); assert.equal(mine[col('latest_revision_timing')], 'late')
    assert.equal(mine[col('original_response')], 'First answer'); assert.ok(mine[col('original_submitted_at (school time)')] && mine[col('latest_revised_at (school time)')])
    assert.equal(rows.find(r => r[col('latest_response')] === 'Rewound answer')![col('status')], 'late')
  } finally { await db.close() }
})

test('records written before the fix read correctly from their history and are not rewritten', async () => {
  const w = await bellWeek(); const { db, sessions, students } = w
  try {
    const s = sessions[0]; await openWindow(db, s)
    await submit(db, s, students[0], 'one'); await cutoffPassed(db, s); await submit(db, s, students[0], 'two', 1)
    await db.query("update bell_responses set status='late' where student_id=$1", [students[0]])   // what the old code stored
    const read = async () => (await db.query(`select a.status as stored, ${punctualitySql()} as shown, ${revisionPunctualitySql()} as rev from bell_responses a where a.student_id=$1`, [students[0]]))[0]
    assert.deepEqual(await read(), { stored: 'late', shown: 'on time', rev: 'late' })
    assert.equal((await day(w, students[0])).days.find(x => x.sessionId === s)!.status, 'on time')
    assert.equal((await read()).stored, 'late', 'reading never rewrites the stored row')
    // Evidence that is missing is never invented: the stored value stands.
    await db.query('delete from bell_response_revisions where response_id=(select id from bell_responses where student_id=$1)', [students[0]])
    assert.deepEqual(await read(), { stored: 'late', shown: 'late', rev: null })
    await submit(db, s, students[0], 'three', 2)
    assert.equal((await read()).stored, 'late')
  } finally { await db.close() }
})

test('accommodation, makeup and excused decisions are preserved', async () => {
  const w = await bellWeek(); const { db, sessions, students, teacher } = w
  try {
    const s = sessions[0], [extended, madeUp, onTimeMakeup, excused] = students
    await openWindow(db, s)
    assert.equal((await submit(db, s, onTimeMakeup, 'on time')).status, 'on time')
    await cutoffPassed(db, s)
    // The class deadline is an hour ago for everyone; one student has approved extra time.
    const later = new Date(Date.now() + 1800_000).toISOString(), close = new Date(Date.now() + 7200_000).toISOString()
    await db.tx(q => attendanceAction(q, teacher, { sessionId: s, ids: [extended], kind: 'timing', note: 'Extra time', deadline: later, closesAt: close }))
    const ext = await submit(db, s, extended, 'with extra time')
    assert.equal(ext.status, 'on time'); assert.equal(ext.xpAwarded, 5)
    assert.equal((await submit(db, s, madeUp, 'late work')).status, 'late')
    for (const id of [madeUp, onTimeMakeup]) await db.tx(q => attendanceAction(q, teacher, { sessionId: s, ids: [id], kind: 'makeup', note: 'Granted', deadline: later, closesAt: close }))
    const made = await submit(db, s, madeUp, 'makeup work', 1)
    assert.equal(made.status, 'makeup submitted', 'the teacher granted this'); assert.equal(made.xpAwarded, 0)
    const kept = await submit(db, s, onTimeMakeup, 'more work', 1)
    assert.equal(kept.status, 'on time'); assert.equal(await rewards(db, onTimeMakeup), 1)
    const [original] = await db.query('select v.status from bell_response_revisions v join bell_responses a on a.id=v.response_id where a.student_id=$1 and v.revision=1', [madeUp])
    assert.equal(original.status, 'late', 'the original late record remains in the history')
    await db.tx(q => attendanceAction(q, teacher, { sessionId: s, ids: [excused], kind: 'disposition', value: 'excused' }))
    await assert.rejects(() => submit(db, s, excused, 'x'), /excused/)
    assert.equal((await day(w, excused)).days.find(x => x.sessionId === s)!.status, 'excused')
  } finally { await db.close() }
})

test('concurrent double submission stores one answer and one reward', async () => {
  const w = await bellWeek(); const { db, sessions, students } = w
  try {
    await openWindow(db, sessions[0])
    const r = await Promise.allSettled([1, 2, 3].map(() => db.tx(q => submitBell(q, asStudent(students[0]), sessions[0], 'same', 0))))
    assert.equal(r.filter(x => x.status === 'fulfilled').length, 1); assert.equal(await rewards(db, students[0]), 1)
    assert.ok(await bellRecognition(db, students[0]))
  } finally { await db.close() }
})

test('every screen and export that shows Bell Work punctuality uses the shared rule', () => {
  for (const f of ['src/app/api/bell-work/route.ts', 'src/app/teacher/bell-work/view.tsx', 'src/app/teacher/today-classroom.tsx', 'src/app/teacher/bell-display/page.tsx', 'src/app/teacher/seating/view.tsx', 'src/lib/grading/ledger.ts', 'src/lib/bell-work/recognition.ts'])
    assert.match(readFileSync(f, 'utf8'), /punctualitySql/, f)
})
