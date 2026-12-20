// Convergence Milestone D: Gemini workbook export and validated CSV import (manual workflow, no AI API).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inflateRawSync } from 'node:zlib'
import { bellWeek, openWindow, closeWindow, submit } from './helpers-bell.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { createBatch, gradeExportClassrooms, listBatches, previewImport, commitImport, acceptSuggestions, RETURN_HEADER, workbookFileName, type Snapshot } from '../src/lib/grading/gemini.ts'
import { approvedGradesForCanvas } from '../src/lib/grading/canvas-approved.ts'
import { parseGradebook, approvedCanvasRows, buildCanvasCsv } from '../src/lib/grading/canvas-local.ts'
import { approveDaily, approveWeek, weeklyLedger } from '../src/lib/grading/ledger.ts'
import { toCsv, safeText } from '../src/lib/sheets/xlsx-write.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const config = { dailyPoints: 2, weeklyMax: null, late: { mode: 'full credit', value: 0 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional rubric.', levels: [{ label: 'Complete', points: 2, description: 'On topic' }] }

function unzip(buf: Buffer) {
  const out = new Map<string, string>()
  let i = 0
  while (buf.readUInt32LE(i) === 0x04034b50) {
    const comp = buf.readUInt32LE(i + 18), nameLen = buf.readUInt16LE(i + 26), extra = buf.readUInt16LE(i + 28)
    const name = buf.subarray(i + 30, i + 30 + nameLen).toString()
    const data = buf.subarray(i + 30 + nameLen + extra, i + 30 + nameLen + extra + comp)
    out.set(name, inflateRawSync(data).toString('utf8'))
    i += 30 + nameLen + extra + comp
  }
  return out
}

test('formula neutralization for CSV; XLSX keeps exact text as typed text', () => {
  assert.equal(safeText('=HYPERLINK("x")'), `'=HYPERLINK("x")`)
  assert.equal(safeText('+1'), "'+1"); assert.equal(safeText('@SUM(A1)'), "'@SUM(A1)"); assert.equal(safeText('\t=1'), "'\t=1"); assert.equal(safeText('fine'), 'fine')
  assert.equal(toCsv([['a', '=1+1', 'x,y', 3]]), `a,'=1+1,"x,y",3\r\n`)
  assert.equal(workbookFileName('8th', 5), 'Grade_8_World_2_Week_5_Bell_Work.xlsx')
})

test('weekly workbook: pseudonymous, chronological, exact text, missing rows, prompt; strict import and teacher approval', async () => {
  const { db, cls, season, teacher, sessions, students } = await bellWeek()
  try {
    const [a, b, c] = students
    await openWindow(db, sessions[0]); await submit(db, sessions[0], a, '=1+1 is two'); await submit(db, sessions[0], b, 'B first'); await closeWindow(db, sessions[0])
    await openWindow(db, sessions[1]); await submit(db, sessions[1], a, 'A day 2'); await submit(db, sessions[1], a, 'A day 2 revised', 1); await submit(db, sessions[1], b, 'B day 2'); await closeWindow(db, sessions[1])
    await closeWindow(db, sessions[2]) // nobody answered day 3 → missing rows
    await db.query("update bell_sessions set snapshot=jsonb_set(jsonb_set(snapshot,'{body,expectedAnswer}',to_jsonb('Fictional expected answer'::text),true),'{body,gradingGuidance}',to_jsonb('Fictional grading guidance'::text),true) where id=$1", [sessions[0]])
    const policy = await savePolicy(db, teacher, { name: 'Fictional', config })
    const out = await db.tx(q => createBatch(q, teacher, { classroomIds: [cls.id], seasonId: season, week: 5, policyId: policy.id, includeHistory: true }))
    // The batch list (Gemini Workflow page) counts the snapshot's daily rows on real Postgres too.
    const listed = await listBatches(db, teacher)
    assert.equal(listed.length, 1); assert.equal(listed[0].id, out.batchId); assert.equal(listed[0].rows, out.rows); assert.equal(listed[0].imported, 0)
    const privateExport = await db.tx(q => createBatch(q, teacher, { classroomIds: [cls.id], seasonId: season, week: 5, policyId: policy.id, includeHistory: false }))
    const privateFiles = unzip(privateExport.workbook)
    assert.match(privateFiles.get('xl/workbook.xml')!, /name="Progress History"/)
    assert.match([...privateFiles.values()].join(' '), /History omitted by teacher selection/)
    await assert.rejects(() => listBatches(db, { id: students[0], role: 'student' } as SessionUser))
    assert.equal(out.fileName, 'Grade_8_World_2_Week_5_Bell_Work.xlsx')
    assert.match(out.prompt, new RegExp(out.batchId)); assert.match(out.prompt, new RegExp(RETURN_HEADER.join(',')))
    assert.match(out.prompt, /never proof of misconduct/)

    const files = unzip(out.workbook)
    const wb = files.get('xl/workbook.xml')!
    for (const name of ['Instructions &amp; Rubric', 'Weekly Questions', 'Student Responses', 'Weekly Summary', 'Progress History', 'Review Flags']) assert.ok(wb.includes(`name="${name}"`), name)
    const responses = files.get('xl/worksheets/sheet3.xml')!
    const questions = files.get('xl/worksheets/sheet2.xml')!
    const questionRow = questions.match(/<row\b[^>]*>[\s\S]*?<\/row>/g)?.find(row => row.includes('Question 1: explain a fictional idea.'))
    assert.ok(questionRow?.includes('Fictional expected answer') && questionRow.includes('Fictional grading guidance'), 'the actual workbook associates the original private guidance with its question')
    assert.ok(responses.includes('=1+1 is two'), 'student text is exact')
    assert.ok(!/<f>/.test([...files.values()].join('')), 'no formulas anywhere')
    assert.ok(files.get('xl/styles.xml')!.includes('quotePrefix="1"'))
    const names = await db.query('select real_name from students where user_id = any($1::uuid[])', [students])
    for (const n of names) assert.ok(![...files.values()].some(x => x.includes(n.real_name)), 'no real names in the workbook')
    assert.ok(responses.includes('Question 1: explain a fictional idea.'))

    const [batch] = await db.query('select snapshot from grading_batches where id=$1', [out.batchId])
    const snap = batch.snapshot as Snapshot
    const refA = Object.entries(snap.refs).find(([, id]) => id === a)![0], refC = Object.entries(snap.refs).find(([, id]) => id === c)![0]
    assert.equal(snap.daily[`${refC}-2026-12-16`].status, 'missing')
    assert.equal(snap.daily[`${refA}-2026-12-15`].revision, 2)

    // Build a Gemini-style CSV: every row valid, then append problems.
    const line = (id: string, over: Partial<Record<string, string>> = {}) => {
      const d = snap.daily[id]
      const v: Record<string, string> = { export_batch_id: out.batchId, student_ref_id: d.ref, daily_response_id: id, response_revision: String(d.revision), grading_policy_version: '1', suggested_score: d.status === 'missing' ? '0' : '2', maximum_points: '2', flag_category: '', flag_explanation: '', suggested_weekly_total: '', ...over }
      return RETURN_HEADER.map(h => /[",]/.test(v[h]) ? `"${v[h].replace(/"/g, '""')}"` : v[h]).join(',')
    }
    const ids = Object.keys(snap.daily).sort()
    const flagged = `${refA}-2026-12-14`
    const body = ids.map(id => id === flagged ? line(id, { suggested_score: '1', flag_category: 'possible outside assistance', flag_explanation: 'Phrasing differs from the student\'s other answers.' }) : line(id))
    const bad = [
      line(ids[0]).replace(out.batchId, '00000000-0000-0000-0000-000000000000'),
      line(ids[0]).replace(ids[0], 'S999-2026-12-14'),
      line(ids[1], { grading_policy_version: '2' }),
      line(ids[1], { maximum_points: '10' }),
      line(ids[1], { suggested_score: '3' }),
      line(ids[1], { flag_category: 'cheater' }),
      line(`${refC}-2026-12-16`, { suggested_score: '1' }),
    ]
    const csv = 'RED-FLAG REPORT\n- one flag\n```csv\n' + [RETURN_HEADER.join(','), ...body, ...bad].join('\n') + '\n```'
    const pv = await previewImport(db, teacher, out.batchId, csv)
    // ids[0] and ids[1] appear more than once → all of their rows are rejected as duplicates.
    assert.equal(pv.valid.length, ids.length - 3) // ids[0], ids[1] duplicates; refC day 3 duplicate (missing row + bad line)
    assert.ok(pv.rejected.some(r => r.reason.includes('different batch')))
    assert.ok(pv.rejected.some(r => r.reason.includes('unknown daily_response_id')))
    assert.ok(pv.rejected.some(r => r.reason.includes('duplicate')))
    assert.equal(pv.flags.length, ids.slice(2).includes(flagged) ? 1 : 0)

    // Clean file; then a student revision after export makes that row stale.
    const clean = [RETURN_HEADER.join(','), ...body].join('\n')
    await db.query("update bell_responses set revision = revision + 1 where session_id=$1 and student_id=$2", [sessions[0], b])
    const stale = await previewImport(db, teacher, out.batchId, clean)
    assert.ok(stale.rejected.some(r => r.reason.startsWith('stale')))
    await db.query("update bell_responses set revision = revision - 1 where session_id=$1 and student_id=$2", [sessions[0], b])

    const pv2 = await previewImport(db, teacher, out.batchId, clean)
    assert.equal(pv2.rejected.length, 0); assert.equal(pv2.missing.length, 0)
    await assert.rejects(() => db.tx(q => commitImport(q, teacher, out.batchId, clean, 'not-the-hash')))
    const receipt = await db.tx(q => commitImport(q, teacher, out.batchId, clean, pv2.hash))
    assert.equal(receipt.imported, ids.length); assert.equal(receipt.flags, 1)
    // Re-import: every row is already imported.
    await assert.rejects(() => db.tx(q => commitImport(q, teacher, out.batchId, clean, pv2.hash)))
    // Suggestions are not grades.
    const [{ n }] = await db.query('select count(*)::int n from bell_evaluations'); assert.equal(n, 0)
    const [flag] = await db.query("select category, source from bell_review_flags where source='gemini import'")
    assert.deepEqual(flag, { category: 'possible outside assistance', source: 'gemini import' })

    // Teacher accepts reviewed suggestions; the flagged one is skipped.
    const acc = await db.tx(q => acceptSuggestions(q, teacher, out.batchId, ids))
    assert.equal(acc.accepted, ids.length - 1)
    assert.ok(acc.skipped.some(s => s.dailyId === flagged))
    const [ev] = await db.query("select source from bell_evaluations limit 1"); assert.equal(ev.source, 'suggestion accepted')
    const [resp] = await db.query('select original_response from bell_responses where session_id=$1 and student_id=$2', [sessions[0], a])
    assert.equal(resp.original_response, '=1+1 is two')

    // Another teacher cannot read or import into this batch.
    const [other] = await db.query("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher','fictional_other_t2','Other','x',true) returning id")
    await assert.rejects(() => previewImport(db, { id: other.id, role: 'teacher' } as SessionUser, out.batchId, clean))
    await assert.rejects(() => db.tx(q => createBatch(q, { id: other.id, role: 'teacher' } as SessionUser, { classroomIds: [cls.id], seasonId: season, week: 5, policyId: policy.id })))
  } finally { await db.close() }
})

test('guidance revisions preserve original workbook and reject imports made against older criteria',async()=>{
 const {db,cls,season,teacher,sessions,students}=await bellWeek({days:['2026-12-14']})
 try{
  const session=sessions[0],student=students[0]
  await openWindow(db,session);await submit(db,session,student,'Fictional answer');await closeWindow(db,session)
  const policy=await savePolicy(db,teacher,{name:'Fictional criteria',config})
  await db.tx(q=>approveDaily(q,teacher,{sessionId:session,studentId:student,policyId:policy.id,points:2}))
  await db.tx(q=>approveWeek(q,teacher,{classroomId:cls.id,seasonId:season,week:5,studentId:student,policyId:policy.id,points:2}))
  const original=await db.tx(q=>createBatch(q,teacher,{classroomIds:[cls.id],seasonId:season,week:5,policyId:policy.id}))
  const before=unzip(original.workbook).get('xl/worksheets/sheet2.xml')!
  const [exported]=await db.query('select snapshot from grading_batches where id=$1',[original.batchId])
  const [suggestionId,suggestion]=Object.entries(exported.snapshot.daily as Snapshot['daily']).find(([,v])=>v.studentId===students[1])!
  const csv=[RETURN_HEADER.join(','),[original.batchId,suggestion.ref,suggestionId,String(suggestion.revision),'1','0','2','','',''].join(',')].join('\n')
  const initialPreview=await previewImport(db,teacher,original.batchId,csv)
  await db.tx(q=>commitImport(q,teacher,original.batchId,csv,initialPreview.hash))
  await db.query('insert into bell_guidance_revisions(session_id,expected_answer,grading_guidance,created_by) values($1,$2,$3,$4)',[session,'Revised expected answer','Revised scoring guidance',teacher.id])
  await db.query("update bell_guidance_revisions set created_at=(select greatest(e.approved_at,w.approved_at)+interval '100 microseconds' from bell_evaluations e join bell_week_grades w on w.student_id=e.student_id and w.classroom_id=$2 where e.session_id=$1 and e.student_id=$3) where session_id=$1",[session,cls.id,student])
  const accepted=await db.tx(q=>acceptSuggestions(q,teacher,original.batchId,[suggestionId]))
  assert.equal(accepted.accepted,0)
  assert.match(accepted.skipped[0].reason,/guidance changed/)
  const [ledger]=await weeklyLedger(db,teacher,{classroomIds:[cls.id],seasonId:season,week:5,studentId:student})
  assert.equal(ledger.days[0].evaluation?.points,2,'the approved grade remains stored')
  assert.equal(ledger.days[0].evaluation?.stale,true,'the teacher must review changed criteria')
  assert.equal(ledger.weekGrade?.points,2)
  assert.equal(ledger.weekGrade?.stale,true,'weekly export requires reapproval')
  const revised=await db.tx(q=>createBatch(q,teacher,{classroomIds:[cls.id],seasonId:season,week:5,policyId:policy.id}))
  const after=unzip(revised.workbook).get('xl/worksheets/sheet2.xml')!
  assert.ok(before.includes('PRIVATE guidance')&&!before.includes('Revised scoring guidance'))
  assert.ok(after.includes('PRIVATE guidance')&&after.includes('Revised scoring guidance')&&after.includes('Revised expected answer'))
  assert.equal(unzip(original.workbook).get('xl/worksheets/sheet2.xml'),before,'previous workbook bytes do not change')
  const [batch]=await db.query('select snapshot from grading_batches where id=$1',[original.batchId])
  const daily=Object.entries(batch.snapshot.daily as Snapshot['daily']).find(([,v])=>v.studentId===student)!
  const [id,d]=daily
  const cells=[original.batchId,d.ref,id,String(d.revision),'1','2','2','','','']
  const preview=await previewImport(db,teacher,original.batchId,[RETURN_HEADER.join(','),cells.join(',')].join('\n'))
  assert.ok(preview.rejected.some(r=>r.dailyId===id&&r.reason.includes('guidance changed')))
  const [stranger]=await db.query("insert into app_users(role,username,display_name,password_hash,is_demo) values ('teacher','fictional_guidance_export_other','Other','x',true) returning id")
  await assert.rejects(()=>db.tx(q=>createBatch(q,{id:stranger.id,role:'teacher'} as SessionUser,{classroomIds:[cls.id],seasonId:season,week:5,policyId:policy.id})))
 }finally{await db.close()}
})


test('fictional workbook to Gemini suggestions to approval to Canvas CSV',async()=>{
 const {db,cls,season,teacher,sessions,students}=await bellWeek({days:['2026-12-14']})
 try{
  const student=students[0];await openWindow(db,sessions[0]);await submit(db,sessions[0],student,'Fictional round trip response');await closeWindow(db,sessions[0])
  const policy=await savePolicy(db,teacher,{name:'Fictional ten-point policy',config:{...config,weeklyMax:10}})
  const out=await db.tx(q=>createBatch(q,teacher,{classroomIds:[cls.id],seasonId:season,week:5,policyId:policy.id}))
  const sheets=unzip(out.workbook);assert.match(sheets.get('xl/worksheets/sheet3.xml')!,/Fictional round trip response/)
  const [batch]=await db.query('select snapshot from grading_batches where id=$1',[out.batchId]),snapshot=batch.snapshot as Snapshot
  const [id,record]=Object.entries(snapshot.daily).find(([,v])=>v.studentId===student)!
  const csv=[RETURN_HEADER.join(','),[out.batchId,record.ref,id,String(record.revision),'1','2','2','','',''].join(',')].join('\n')
  const preview=await previewImport(db,teacher,out.batchId,csv);assert.equal(preview.valid.length,1);assert.equal(preview.rejected.length,0)
  await db.tx(q=>commitImport(q,teacher,out.batchId,csv,preview.hash));const accepted=await db.tx(q=>acceptSuggestions(q,teacher,out.batchId,[id]));assert.equal(accepted.accepted,1)
  await db.tx(q=>approveWeek(q,teacher,{classroomId:cls.id,seasonId:season,week:5,studentId:student,policyId:policy.id,points:2}))
  const grades=await approvedGradesForCanvas(db,teacher,season,5),selected=approvedCanvasRows({'9001':student},grades,'8th');assert.deepEqual(selected.blocked,[])
  const book=parseGradebook('Student,ID,SIS User ID,SIS Login ID,Section,Bell Work (100)\r\nPoints Possible,,,,,10\r\nFictional Student,9001,,,Period 1,')
  const exported=buildCanvasCsv(book,'Bell Work (100)',selected.rows);assert.match(exported,/Fictional Student,9001,,,Period 1,2/)
 }finally{await db.close()}
})


test('grade-level workbook includes every authorized period and rejects cross-teacher scope',async()=>{
 const {db,cls,teacher}=await bellWeek({days:['2026-12-14']});try{
  const [second]=await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values('Fictional second period','8th','2','8th',$1) returning id",[teacher.id])
  const ids=await gradeExportClassrooms(db,teacher,[cls.id]);assert.ok(ids.includes(cls.id));assert.ok(ids.includes(second.id))
  const [other]=await db.query("insert into app_users(role,username,display_name) values('teacher','other-export-grade','Other') returning id")
  const [privateClass]=await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values('Other teacher','8th','3','8th',$1) returning id",[other.id])
  assert.ok(!(await gradeExportClassrooms(db,teacher,[cls.id])).includes(privateClass.id))
  await assert.rejects(()=>gradeExportClassrooms(db,teacher,[privateClass.id]))
  await assert.rejects(()=>gradeExportClassrooms(db,{id:teacher.id,role:'student'} as SessionUser,[cls.id]))
 }finally{await db.close()}
})
