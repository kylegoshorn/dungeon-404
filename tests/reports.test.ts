// Convergence Milestone F: Bell Work history and family reports (fictional data only).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { bellWeek, openWindow, closeWindow, submit } from './helpers-bell.ts'
import { attendanceAction, checkIn } from '../src/lib/bell-work/attendance.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { approveDaily, approveWeek, addFlag } from '../src/lib/grading/ledger.ts'
import { studentReport, parseRange, reportBlocks, reportCsvRows, reportFileBase } from '../src/lib/grading/reports.ts'
import { writePdf } from '../src/lib/sheets/pdf-write.ts'
import { toCsv } from '../src/lib/sheets/xlsx-write.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const config = { dailyPoints: 2, weeklyMax: null, late: { mode: 'percent of daily', value: 50 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional rubric.', levels: [] }

/** Text drawn in a PDF: inflate every content stream and pull out the literal strings. */
function pdfText(pdf: Buffer) {
  const s = pdf.toString('latin1'), out: string[] = []
  for (const m of s.matchAll(/stream\r?\n/g)) {
    const start = m.index! + m[0].length, end = s.indexOf('endstream', start)
    let body: string
    try { body = inflateSync(pdf.subarray(start, end)).toString('latin1') } catch { body = s.slice(start, end) }
    for (const t of body.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) out.push(t[1].replace(/\\([()\\])/g, '$1'))
  }
  return out.join('\n')
}

test('range parsing validates every input', () => {
  const season = '00000000-0000-4000-8000-000000000001'
  assert.deepEqual(parseRange({ range: 'week', season, n: '5' }), { kind: 'week', seasonId: season, week: 5 })
  assert.deepEqual(parseRange({ range: 'world', season, n: '2' }), { kind: 'world', seasonId: season, world: 2 })
  assert.deepEqual(parseRange({ range: 'quarter', season }), { kind: 'quarter', seasonId: season })
  assert.deepEqual(parseRange({ range: 'custom', from: '2026-12-01', to: '2026-12-18' }), { kind: 'custom', from: '2026-12-01', to: '2026-12-18', seasonId: undefined })
  assert.throws(() => parseRange({ range: 'week', season, n: '10' }))
  assert.throws(() => parseRange({ range: 'world', season, n: '4' }))
  assert.throws(() => parseRange({ range: 'week', season: "x' or 1=1", n: '1' }))
  assert.throws(() => parseRange({ range: 'custom', from: '2026-12-18', to: '2026-12-01' }))
  assert.throws(() => parseRange({ range: 'custom', from: 'yesterday', to: '2026-12-01' }))
})

test('family report: facts and approved results only, never private or other-student data', async () => {
  const { db, cls, season, teacher, sessions, students } = await bellWeek()
  try {
    const [a, b] = students
    const [{ real_name: otherName }] = await db.query('select real_name from students where user_id=$1', [b])
    await openWindow(db, sessions[0]); await submit(db, sessions[0], a, 'My fictional first answer'); await submit(db, sessions[0], b, 'OTHER STUDENT ANSWER')
    const [r0] = await db.query('select revision from bell_responses where session_id=$1 and student_id=$2', [sessions[0], a])
    await submit(db, sessions[0], a, 'My fictional revised answer', r0.revision)
    await closeWindow(db, sessions[0])
    await openWindow(db, sessions[1], false)
    await db.tx(q => attendanceAction(q, teacher, { sessionId: sessions[1], ids: [a], kind: 'disposition', value: 'excused', note: 'PRIVATE ACCOMMODATION NOTE' }))
    await closeWindow(db, sessions[1])
    await openWindow(db, sessions[2], false); await db.tx(q => checkIn(q, { id: a, role: 'student' } as SessionUser, sessions[2], 'need help')); await submit(db, sessions[2], a, 'Late fictional answer'); await closeWindow(db, sessions[2])
    await db.tx(q => addFlag(q, teacher, { sessionId: sessions[0], studentId: a, category: 'possible outside assistance', explanation: 'PRIVATE FLAG EXPLANATION' }))
    const p = await savePolicy(db, teacher, { name: 'Fictional', config })
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: a, policyId: p.id, points: 2, comment: 'Clear explanation' }))
    await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: p.id, points: 3, comment: 'Nice week' }))

    const r = await studentReport(db, teacher, a, { kind: 'week', seasonId: season, week: 5 })
    assert.equal(r.weeks.length, 1)
    const w = r.weeks[0]
    assert.deepEqual([w.required, w.submitted, w.onTime, w.late, w.missing, w.excused, w.summary], [2, 2, 1, 1, 0, 1, '2/2'])
    assert.deepEqual(w.grade, { points: 3, maxPoints: 4, comment: 'Nice week' }) // excused day leaves the denominator
    const d1 = w.days.find(d => d.date === '2026-12-14')!
    assert.equal(d1.original, 'My fictional first answer')
    assert.equal(d1.revised, 'My fictional revised answer')
    assert.equal(d1.points, 2); assert.equal(d1.comment, 'Clear explanation')
    assert.equal(w.days.find(d => d.date === '2026-12-15')!.status, 'excused')

    const pdfs = (['weekly', 'detailed', 'quarter', 'combined'] as const).map(t => writePdf(reportBlocks(r, t), { title: 'Report', footer: r.name }))
    const csv = toCsv(reportCsvRows([r]))
    const everything = [JSON.stringify(r), csv, ...pdfs.map(pdfText)].join('\n')
    for (const secret of ['PRIVATE ACCOMMODATION NOTE', 'PRIVATE FLAG EXPLANATION', 'outside assistance', 'need help', 'PRIVATE guidance', 'OTHER STUDENT ANSWER', otherName])
      assert.ok(!everything.includes(secret), `report leaked: ${secret}`)
    assert.ok(pdfText(pdfs[1]).includes('My fictional revised answer'))
    assert.ok(pdfText(pdfs[0]).includes('3/4'))
    for (const pdf of pdfs) { assert.equal(pdf.subarray(0, 5).toString(), '%PDF-'); assert.ok(pdf.subarray(-8).toString().includes('%%EOF')) }
    assert.match(reportFileBase(r, 'weekly'), /^Bell_Work_weekly_[A-Za-z0-9_]+$/)

    // CSV: one row per assigned day, header first, formula-like text neutralized.
    const lines = csv.trim().split(/\r?\n/)
    assert.equal(lines.length, 1 + 3)
    assert.ok(lines[0].startsWith('student,week,world,date'))

    // Ranges: another week finds nothing; custom dates narrow to the chosen days.
    assert.equal((await studentReport(db, teacher, a, { kind: 'week', seasonId: season, week: 6 })).weeks.length, 0)
    assert.equal((await studentReport(db, teacher, a, { kind: 'custom', from: '2026-12-16', to: '2026-12-16' })).weeks[0].days.length, 1)
    assert.equal((await studentReport(db, teacher, a, { kind: 'world', seasonId: season, world: 2 })).weeks.length, 1)
  } finally { await db.close() }
})

test('long answers paginate; formula-like answers are not formulas in CSV', async () => {
  const long = 'This fictional answer goes on for a while. '.repeat(400)
  const r = { studentId: 'x', name: 'Fictional Student', grade: '8th', rangeLabel: 'Week 1', generatedAt: new Date().toISOString(), totals: { required: 1, submitted: 1, onTime: 1, late: 0, missing: 0, excused: 0, points: 0, maxPoints: 0, completionPct: 100 },
    weeks: [{ seasonId: 's', week: 1, world: 'World', classroom: '8th · Period 1', required: 1, submitted: 1, onTime: 1, late: 0, missing: 0, excused: 0, open: 0, completionPct: 100, summary: '1/1', grade: null,
      days: [{ date: '2026-12-14', lesson: 'L', question: 'Q', original: long, revised: '=HYPERLINK("http://example.invalid")', submittedAt: new Date().toISOString(), revisedAt: new Date().toISOString(), deadline: new Date().toISOString(), status: 'on time', points: null, maxPoints: null, comment: '' }] }] }
  const pdf = writePdf(reportBlocks(r, 'detailed'), { title: 'T', footer: 'F' })
  const pages = Number(/\/Count (\d+)/.exec(pdf.toString('latin1'))![1])
  assert.ok(pages >= 2, `expected multiple pages, got ${pages}`)
  assert.ok(pdfText(pdf).includes('page 2 of'))
  assert.ok(toCsv(reportCsvRows([r])).includes(`"'=HYPERLINK`))
})

test('reports are limited to authorized staff and their students', async () => {
  const { db, season, students } = await bellWeek({ days: ['2026-12-14'] })
  try {
    const [other] = await db.query("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher','fictional_report_stranger','Other Teacher','x',true) returning id")
    const range = { kind: 'week' as const, seasonId: season, week: 5 }
    await assert.rejects(() => studentReport(db, { id: other.id, role: 'teacher' } as SessionUser, students[0], range))
    await assert.rejects(() => studentReport(db, { id: students[0], role: 'student' } as SessionUser, students[0], range))
    await assert.rejects(() => studentReport(db, { id: students[1], role: 'student' } as SessionUser, students[0], range))
  } finally { await db.close() }
})
