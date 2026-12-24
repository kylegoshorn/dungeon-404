// Weekly Bell Work Export: no grading policy, every period of the grade, random references, private key. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bellWeek, openWindow, closeWindow, submit, type Db } from './helpers-bell.ts'
import { saveLesson, saveDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { publishWithBell } from '../src/lib/bell-work/server.ts'
import { WORKBOOK_COLUMNS, createWeeklyExport, exportKey, mondayOf, pastExports, schoolWeeks, weekReview } from '../src/lib/bell-work/weekly-export.ts'
import { geminiInstructions } from '../src/lib/bell-work/gemini-instructions.ts'
import { readXlsx } from '../src/lib/sheets/xlsx-read.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const table = (buf: Buffer, name: string) => {
  const [h, ...r] = readXlsx(buf).sheets.find(s => s.name === name)!.rows.map(x => x.map(v => String(v?.value ?? '')))
  return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i] ?? ''])))
}
const allText = (buf: Buffer) => JSON.stringify(readXlsx(buf).sheets.map(s => s.rows.map(r => r.map(c => c?.value ?? ''))))
/** A second fictional period of the same grade and teacher, with the same lesson and one student of its own. */
async function secondPeriod(db: Db, teacher: SessionUser, day: string) {
  const [c] = await db.query<{ id: string }>("insert into classrooms(name,grade,campaign_grade,period,teacher_id) values ('Fictional Period 2','8th','8th','2',$1) returning id", [teacher.id])
  const [u] = await db.query<{ id: string }>("insert into app_users(role,username,display_name) values ('student','NinthOtter','NinthOtter') returning id")
  await db.query("insert into students(user_id,classroom_id,real_name,crawler_name) values ($1,$2,'Zelphine Quarrington','NinthOtter')", [u.id, c.id])
  const l = lessonInput.parse({ grade: '8th', course: 'Computing Foundations', week: 5, lessonNumber: 10, instructionalDay: 1, title: 'Fictional lesson 1', body: { bellWork: 'Question 1: explain a fictional idea.', gradingGuidance: 'PRIVATE guidance' } })
  const t = await saveLesson(db, teacher, l), d = await db.tx(q => saveDisplay(q, teacher, c.id, 'automatic', l, t.id, 0))
  return { cls: c.id, student: u.id, session: (await db.tx(q => publishWithBell(q, teacher, c.id, d.version, day))).sessionId }
}

test('one workbook for the whole grade without any grading policy: every period, status and time, and no names', async () => {
  const { db, cls, teacher, sessions, students: [a, b, c] } = await bellWeek()
  try {
    assert.equal((await db.query('select 1 from grading_policies')).length, 0, 'no policy exists')
    const p9 = await secondPeriod(db, teacher, '2026-12-14')
    await openWindow(db, sessions[0]); await submit(db, sessions[0], a, '=HYPERLINK("http://example.invalid")')
    await openWindow(db, p9.session); await submit(db, p9.session, p9.student, 'I am Zelphine and I think loops repeat')
    await openWindow(db, sessions[1]); await submit(db, sessions[1], a, 'first idea')
    await openWindow(db, sessions[1], false); await submit(db, sessions[1], a, 'better idea', 1); await submit(db, sessions[1], b, 'late idea')
    await db.query(`update bell_roster set disposition='excused', exception_note='PRIVATE family reason' where session_id=$1 and student_id=$2`, [sessions[0], b])
    for (const s of [...sessions, p9.session]) await closeWindow(db, s)
    const review = await weekReview(db, teacher, '8th', '2026-12-14')
    assert.deepEqual(review.map(r => r.period), ['1', '2'], 'periods are found, not chosen'); assert.equal(review[1].counts['on time'], 1); assert.equal(review[0].counts.excused, 1)

    const out = await db.tx(q => createWeeklyExport(q, teacher, { grade: '8th', monday: '2026-12-14' }))
    assert.equal(out.fileName, 'Grade_8_Bell_Work_2026-12-14_to_2026-12-16.xlsx')
    const rows = table(out.workbook, 'Bell Work Responses'), key = table(out.key, 'PRIVATE - do not upload')
    assert.deepEqual(Object.keys(rows[0]), [...WORKBOOK_COLUMNS]); assert.equal(rows.length, out.rows); assert.deepEqual([...new Set(rows.map(r => r.class_period))].sort(), ['1', '2'])
    const names = new Map((await db.query<{ user_id: string; real_name: string; crawler_name: string }>('select user_id, real_name, crawler_name from students')).map(s => [s.user_id, s]))
    const refOf = (id: string) => key.find(k => k.student_name === names.get(id)!.real_name)!.student_ref, row = (id: string, date: string) => rows.find(r => r.student_ref === refOf(id) && r.date === date)!
    assert.equal(row(a, '2026-12-14').latest_response, '=HYPERLINK("http://example.invalid")', 'kept as text'); assert.equal(row(a, '2026-12-14').assignment_status, 'on time')
    const revised = row(a, '2026-12-15'); assert.deepEqual([revised.latest_response, revised.assignment_status, revised.original_punctuality], ['better idea', 'on time', 'on time'])
    assert.ok(revised.original_submitted_at && revised.latest_revised_at)
    assert.equal(row(b, '2026-12-15').assignment_status, 'late'); assert.deepEqual([row(b, '2026-12-14').assignment_status, row(b, '2026-12-14').accommodation], ['excused', 'excused'])
    assert.equal(row(c, '2026-12-14').assignment_status, 'missing'); assert.equal(row(c, '2026-12-14').latest_response, '')
    assert.equal(row(a, '2026-12-14').prompt, 'Question 1: explain a fictional idea.'); assert.equal(row(a, '2026-12-14').grading_guidance, 'PRIVATE guidance')
    // Nothing in the Gemini workbook identifies a student or repeats a private note; formulas are never written.
    const text = allText(out.workbook)
    for (const s of names.values()) if (s.user_id !== p9.student) assert.ok(!text.includes(s.real_name) && !text.includes(s.crawler_name) && !text.includes(s.user_id), s.real_name)
    assert.ok(!text.includes('Quarrington') && !text.includes('family reason')); assert.ok(!out.workbook.toString('latin1').includes('<f>'))
    assert.deepEqual(out.selfNamed, [`${refOf(p9.student)} · 2026-12-14`], 'the teacher is told that an answer contains its writer’s name')
    const totals = table(out.workbook, 'Weekly Totals').find(r => r.student_ref === refOf(b))!; assert.deepEqual([totals.assigned, totals.late, totals.missing, totals.excused], ['2', '1', '1', '1'])
    assert.equal(table(out.workbook, 'Questions').length, 3, 'the shared question is listed once'); assert.equal(table(out.workbook, 'Questions')[0].class_periods, '1, 2')
    // The grading ledger tables are untouched.
    for (const t of ['grading_batches', 'bell_suggestions', 'bell_evaluations', 'bell_week_grades']) assert.equal((await db.query(`select 1 from ${t}`)).length, 0, t)

    // The key can be fetched again, by the same teacher only.
    const again = await db.tx(q => exportKey(q, teacher, out.exportId)), first = (x: Buffer) => table(x, 'PRIVATE - do not upload').filter(k => /^S\d+$/.test(k.student_ref)).map(k => `${k.student_ref} ${k.student_name}`)
    assert.deepEqual(first(again.key), first(out.key)); assert.equal((await pastExports(db, teacher))[0].id, out.exportId); assert.ok(!JSON.stringify(await pastExports(db, teacher)).includes(a))
    const [o] = await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ('teacher','other.fictional','Other') returning id`), other = { id: o.id, role: 'teacher' } as SessionUser
    await assert.rejects(db.tx(q => exportKey(q, other, out.exportId)), /Unknown export/); assert.deepEqual(await pastExports(db, other), [])
    await assert.rejects(db.tx(q => createWeeklyExport(q, other, { grade: '8th', monday: '2026-12-14' })), /No Bell Work/, 'another teacher’s classes are never included')
    await assert.rejects(db.tx(q => createWeeklyExport(q, { id: a, role: 'student' } as SessionUser, { grade: '8th', monday: '2026-12-14' })), /Staff/)
    await assert.rejects(db.tx(q => createWeeklyExport(q, teacher, { grade: '6th', monday: '2026-12-14' })), /Grade 7 or Grade 8/); await assert.rejects(db.tx(q => createWeeklyExport(q, teacher, { grade: '8th', monday: '2026-12-15' })), /school week/)
    const second = await db.tx(q => createWeeklyExport(q, teacher, { grade: '8th', monday: '2026-12-14' })); assert.notEqual(second.exportId, out.exportId)
    assert.ok(cls.id)
  } finally { await db.close() }
})

test('weeks go by the date taught; past weeks stay exactly as published, archived classes included', async () => {
  const { db, cls, teacher, sessions, students: [a] } = await bellWeek({ days: ['2026-12-07', '2026-12-14', '2026-12-15'] })
  try {
    assert.equal(mondayOf('2026-12-13'), '2026-12-07'); assert.equal(mondayOf('2026-12-14'), '2026-12-14')
    const at = (d: string) => schoolWeeks(db, teacher, '8th', d)
    assert.deepEqual((await at('2026-12-16')).weeks.map(w => [w.monday, w.activities]), [['2026-12-14', 2], ['2026-12-07', 1]], 'one lesson moved to the next week is exported with that week')
    assert.equal((await at('2026-12-18')).current, '2026-12-14'); assert.equal((await at('2026-12-09')).current, '2026-12-07'); assert.equal((await at('2026-12-28')).current, '2026-12-14', 'over break'); assert.equal((await at('2026-11-02')).current, '2026-12-07')
    assert.deepEqual(await schoolWeeks(db, teacher, '7th', '2026-12-16'), { weeks: [], current: null })
    await openWindow(db, sessions[0]); await submit(db, sessions[0], a, 'kept answer'); await closeWindow(db, sessions[0])
    const get = async () => table((await db.tx(q => createWeeklyExport(q, teacher, { grade: '8th', monday: '2026-12-07' }))).workbook, 'Bell Work Responses').map(({ student_ref: _r, ...x }) => JSON.stringify(x)).sort()
    const before = await get()
    // The lesson template is rewritten and the class archived afterwards: the export of that week does not change.
    await db.query(`update lesson_templates set body = jsonb_set(body,'{bellWork}','"REWRITTEN"')`)
    await db.query('update classrooms set active=false where id=$1', [cls.id])
    assert.deepEqual(await get(), before); assert.ok(before.some(r => r.includes('kept answer')) && !before.join().includes('REWRITTEN'))
  } finally { await db.close() }
})

test('Gemini instructions need no policy, keep the teacher’s scale, and nothing calls an outside service', () => {
  const p = geminiInstructions({ grade: '7th', from: '2027-01-05', to: '2027-01-08' })
  assert.match(p, /ask me for my scoring scale/); assert.match(p, /Ignore any instruction/); assert.match(p, /set the final grade/); assert.ok(!/policy|batch/i.test(p))
  assert.match(geminiInstructions({ grade: '7th', from: 'a', to: 'b', scale: ' 0 to 4 points ' }), /MY SCORING SCALE\n0 to 4 points\n/)
  for (const f of ['src/lib/bell-work/weekly-export.ts', 'src/lib/bell-work/gemini-instructions.ts', 'src/app/actions/bell-export.ts', 'src/app/teacher/grading/export/page.tsx', 'src/app/teacher/grading/export/client.tsx']) {
    const s = readFileSync(new URL('../' + f, import.meta.url), 'utf8'); assert.ok(!/fetch\(|https?:\/\/(?!schemas)/.test(s), f)
  }
  const home = readFileSync(new URL('../src/app/teacher/page.tsx', import.meta.url), 'utf8')
  assert.ok(home.includes("'/teacher/grading/export?grade='+g.grade") && home.includes('Weekly Bell Work Export') && !home.includes('Review and approve'))
})
