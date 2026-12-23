import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bellWeek, openWindow, closeWindow, submit } from './helpers-bell.ts'
import { gradeWeeks } from '../src/lib/grading/weeks.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { createBatch } from '../src/lib/grading/gemini.ts'
import { readXlsx } from '../src/lib/sheets/xlsx-read.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const config = { dailyPoints: 2, weeklyMax: null, late: { mode: 'full credit', value: 0 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional rubric.', levels: [] }
test('the current week follows the classroom date; every week with Bell Work stays selectable', async () => {
  const { db, season, teacher, sessions, students } = await bellWeek({ week: 2, days: ['2026-12-14', '2026-12-15', '2027-01-05'] })
  try {
    await db.query(`update bell_sessions set snapshot = jsonb_set(snapshot,'{week}','3') where id=$1`, [sessions[2]])
    const at = (d: string) => gradeWeeks(db, teacher, season, '8th', d)
    assert.deepEqual((await at('2027-01-05')).weeks, [{ week: 2, from: '2026-12-14', to: '2026-12-15', activities: 2 }, { week: 3, from: '2027-01-05', to: '2027-01-05', activities: 1 }])
    assert.equal((await at('2027-01-05')).current, 3); assert.equal((await at('2027-01-08')).current, 3, 'Friday of the same week')
    assert.equal((await at('2026-12-23')).current, 2, 'over break: the last week taught, not a future one')
    assert.equal((await at('2026-12-01')).current, 2, 'before the first one: the first prepared')
    assert.deepEqual(await gradeWeeks(db, teacher, season, '7th', '2027-01-05'), { weeks: [], current: null })
    await assert.rejects(gradeWeeks(db, { id: students[0], role: 'student' } as SessionUser, season, '8th', '2027-01-05'), /Staff/)
    const [other] = await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ('teacher','other.fictional','Other') returning id`)
    assert.deepEqual((await gradeWeeks(db, { id: other.id, role: 'teacher' } as SessionUser, season, '8th', '2027-01-05')).weeks, [], 'another teacher sees none of it')
  } finally { await db.close() }
})
test('the workbook keeps the period, and names the missing and excused dates', async () => {
  const { db, cls, season, teacher, sessions, students: [a, b, c] } = await bellWeek()
  try {
    await db.query(`update bell_roster set disposition='excused' where session_id=$1 and student_id=$2`, [sessions[0], b])
    await openWindow(db, sessions[0]); await submit(db, sessions[0], a, '=HYPERLINK("http://example.invalid")')
    for (const s of sessions) await closeWindow(db, s)
    const policy = await savePolicy(db, teacher, { name: 'Fictional', config })
    const out = await db.tx(q => createBatch(q, teacher, { classroomIds: [cls.id], seasonId: season, week: 5, policyId: policy.id }))
    const sheets = readXlsx(out.workbook).sheets; assert.equal(sheets.length, 6)
    const table = (n: string) => { const [h, ...r] = sheets.find(s => s.name === n)!.rows.map(x => x.map(v => String(v?.value ?? ''))); return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i] ?? '']))) }
    const [batch] = await db.query('select snapshot from grading_batches where id=$1', [out.batchId])
    const ref = (id: string) => Object.entries(batch.snapshot.refs).find(([, v]) => v === id)![0], sum = (id: string) => table('Weekly Summary').find(r => r.student_ref_id === ref(id))!
    assert.equal(sum(b).excused_dates, '2026-12-14'); assert.equal(sum(b).missing_dates, '2026-12-15, 2026-12-16')
    assert.equal(sum(c).missing_dates, '2026-12-14, 2026-12-15, 2026-12-16'); assert.equal(sum(a).excused_dates, '')
    const rows = table('Student Responses'); assert.ok(rows.length && rows.every(r => r.period === '1'))
    assert.ok(!rows.some(r => r.student_ref_id === ref(b) && r.date === '2026-12-14'), 'excused work is never sent for scoring')
    assert.equal(rows.find(r => r.student_ref_id === ref(a) && r.date === '2026-12-14')!.original_response, '=HYPERLINK("http://example.invalid")')
  } finally { await db.close() }
})
