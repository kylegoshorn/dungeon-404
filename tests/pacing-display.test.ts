// Pacing Guide & Classroom Display launch readiness. Fictional data only (tests/fixtures/pacing-workbook.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import type { Grade } from '../src/lib/curriculum/workbook.ts'
import { previewImport, applyImport, loadImport, type ImportDecisions } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'
import { gradeDisplay, saveLessonPermanently, saveToday, publishGradeLesson, gradeTopThree, gradeProjectorBoard, lockGradeDay, unlockGradeDay, relockGradeDay } from '../src/lib/curriculum/grade-display.ts'
import { applyEdit, mergeWithEdits, workbookView, fieldsOf, sectionsOf, dayLabels, defaultDay, neighbors, rememberValue, rememberedKey, SECTION_KEYS, type EditableContent, type DayItem } from '../src/lib/curriculum/lesson-edit-model.ts'
import { publicLesson, lessonInput } from '../src/lib/classroom/lesson-model.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { schoolDate,generateWeeks } from '../src/lib/season/calendar.ts'
import {saveCalendarRecord} from '../src/lib/season/calendar-write.ts'
import { defaultSchedule } from '../src/lib/bell-work/schedule.ts'
import { withDayKind } from '../src/lib/bell-work/school-day-model.ts'
import { setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { saveSchedule, submitBell } from '../src/lib/bell-work/server.ts'
import { confirmMorningGrades } from '../src/lib/classroom/morning-confirm.ts'

const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const base = (o: Partial<EditableContent> = {}): EditableContent => ({ title: 'Loops', kind: 'lesson', openingMode: 'written-required', openingRoutine: '', bellWork: 'Q1', objective: 'Obj', agenda: 'Plan',
  successCriteria: 'I can', standards: 'CS.1', assessment: 'Loop worksheet', assessmentRef: '', location: '', teacherNotes: 'private', ...o })

test('guidance and resource edits preserve workbook conflict tracking and projector privacy', () => {
  const c = base({ gradingGuidance: 'Original private guidance', resources: 'Original resource' })
  const fields = fieldsOf(c)
  const edited = applyEdit(c, { ...fields, expectedAnswer: 'Private answer', gradingGuidance: 'Private revision', resources: 'Revised resource' }, 'now', 'teacher')
  assert.deepEqual(edited.changed.sort(), ['expectedAnswer', 'gradingGuidance', 'resources'])
  assert.equal(workbookView(edited.content).gradingGuidance, 'Original private guidance')
  assert.equal(mergeWithEdits(edited.content, base({ gradingGuidance: 'New workbook guidance', resources: 'Original resource' })).conflicts[0].field, 'gradingGuidance')
  const { gradingGuidance: _guidance, resources: _resources, ...legacyFields } = fields
  const legacy = applyEdit(c, legacyFields, 'now', 'teacher')
  assert.equal(legacy.content.gradingGuidance, 'Original private guidance')
  assert.equal(legacy.content.resources, 'Original resource')
  const lesson = lessonInput.parse({grade:'7th',course:'CS',week:1,lessonNumber:1,instructionalDay:1,title:'Example',body:{expectedAnswer:'Private answer',gradingGuidance:'Private revision',teacherNotes:'Private notes',resources:'Revised resource'}})
  const projector = publicLesson(lesson)
  assert.equal(projector.resources, 'Revised resource')
  assert.ok(!('expectedAnswer' in projector) && !('gradingGuidance' in projector) && !('teacherNotes' in projector))
})

test('five sections: fixed order, blank stays blank, Typing.com for 6th, Turn In from Assessment unless separate instructions', () => {
  const l = publicLesson(lessonInput.parse({ grade: '7th', course: 'CS', week: 1, lessonNumber: 1, instructionalDay: 1, title: 'T', body: { bellWork: 'Why?', openingMode: 'written-required', agenda: 'A', assessments: 'Quiz 1' } }))
  const s = sectionsOf(l, '7th')
  assert.deepEqual(s.map(x => x.key), [...SECTION_KEYS])
  assert.deepEqual(s.map(x => x.title), ['Bell Work', 'Today’s Plan', 'Success Looks Like', 'Standards', 'Turn In'])
  assert.equal(s[0].text, 'Why?'); assert.equal(s[2].text, '', 'blank stays blank'); assert.equal(s[4].text, 'Quiz 1')
  assert.equal(sectionsOf({ ...l, turnIn: 'Submit in Canvas' }, '7th')[4].text, 'Submit in Canvas')
  const six = sectionsOf({ openingMode: 'typing', typingReminder: 'Typing.com — 3 minutes' }, '6th')
  assert.equal(six[0].title, 'Typing.com'); assert.equal(six[0].text, 'Typing.com — 3 minutes')
  assert.equal(sectionsOf({ ...l }, '7th', 'Snapshot question')[0].text, 'Snapshot question', 'an opened session shows its own snapshot')
  assert.ok(!('teacherNotes' in l), 'private notes are never part of the projector lesson')
})

test('day list: workbook order with multi-day lessons, makeup and flex days; defaults, arrows and remembered choice', () => {
  const items: DayItem[] = [
    { id: '1', key: 'a', sequence: 1, kind: 'lesson', dayNumber: 1, title: 'Intro', plannedDate: '2027-01-05' },
    { id: '2', key: 'b', sequence: 2, kind: 'project', dayNumber: 2, title: 'App Build', plannedDate: '2027-01-06' },
    { id: '3', key: 'c', sequence: 3, kind: 'project', dayNumber: 3, title: 'App Build', plannedDate: '2027-01-07' },
    { id: '4', key: 'd', sequence: 4, kind: 'makeup', dayNumber: 4, title: 'Makeup Day (after L3)', plannedDate: '2027-01-08' },
    { id: '5', key: 'e', sequence: 5, kind: 'flex', dayNumber: null, title: 'Flex Day', plannedDate: null },
  ]
  const L = dayLabels(items)
  assert.equal(L.get('b'), 'Day 2 · App Build (day 1 of 2)'); assert.equal(L.get('c'), 'Day 3 · App Build (day 2 of 2)')
  assert.equal(L.get('d'), 'Day 4 · Makeup Day (after L3)'); assert.equal(L.get('e'), 'Flex day · Flex Day')
  assert.equal(defaultDay(items, '2027-01-07', null, []), 'c', 'workbook date for today')
  assert.equal(defaultDay(items, '2027-01-07', null, ['b', 'b', 'c']), 'b', 'most periods’ pacing plans win')
  assert.equal(defaultDay(items, '2027-01-07', 'e', ['b']), 'e', 'a choice made today is remembered')
  assert.equal(defaultDay(items, '2026-12-20', null, []), 'a', 'before the quarter: the first upcoming day')
  assert.deepEqual([neighbors(items, 'a').prev, neighbors(items, 'a').next?.key], [null, 'b'])
  assert.equal(neighbors(items, 'e').next, null)
  assert.equal(rememberedKey(rememberValue('c', '2027-01-07'), '2027-01-07'), 'c')
  assert.equal(rememberedKey(rememberValue('c', '2027-01-07'), '2027-01-08'), null, 'a new school day starts on today’s lesson')
})

test('permanent edits record a workbook baseline; re-imports keep them and surface real conflicts', () => {
  const c = base()
  const f = fieldsOf(c)
  assert.equal(f.opening, 'Q1'); assert.equal(f.turnIn, 'Loop worksheet', 'Assessment is the initial Turn In')
  const e = applyEdit(c, { ...f, opening: 'Q1 (mine)', turnIn: 'Upload to Canvas by Friday', teacherNotes: 'private v2' }, 'now', 't')
  assert.deepEqual(e.changed.sort(), ['bellWork', 'teacherNotes', 'turnIn'])
  assert.deepEqual(e.content.edited!.fields, { bellWork: 'Q1', turnIn: '', teacherNotes: 'private' })
  assert.equal(workbookView(e.content).bellWork, 'Q1')
  // Unchanged Turn In text equal to the Assessment stays blank (it follows the workbook).
  assert.equal(applyEdit(c, f, 'now', 't').changed.length, 0)
  // Editing back to the workbook value drops the edit.
  assert.equal(applyEdit(e.content, { ...fieldsOf(e.content), opening: 'Q1' }, 'now', 't').content.edited!.fields.bellWork, undefined)
  // Same workbook again: nothing to ask, edits kept.
  const same = mergeWithEdits(e.content, base())
  assert.equal(same.conflicts.length, 0); assert.equal(same.content.bellWork, 'Q1 (mine)'); assert.equal(same.content.turnIn, 'Upload to Canvas by Friday')
  // Workbook changes a field the teacher did not edit: it follows the workbook; edits stay.
  const other = mergeWithEdits(e.content, base({ agenda: 'Plan v2' }))
  assert.equal(other.conflicts.length, 0); assert.equal(other.content.agenda, 'Plan v2'); assert.equal(other.content.bellWork, 'Q1 (mine)')
  // Workbook changes the edited question: a conflict. Default keeps mine (baseline moves); "use workbook" replaces.
  const clash = mergeWithEdits(e.content, base({ bellWork: 'Q1 revised' }))
  assert.deepEqual(clash.conflicts.map(x => [x.field, x.mine, x.workbookBefore, x.workbookNow]), [['bellWork', 'Q1 (mine)', 'Q1', 'Q1 revised']])
  assert.equal(clash.content.bellWork, 'Q1 (mine)'); assert.equal(clash.content.edited!.fields.bellWork, 'Q1 revised')
  assert.equal(mergeWithEdits(clash.content, base({ bellWork: 'Q1 revised' })).conflicts.length, 0, 'resolved once, not asked again')
  const theirs = mergeWithEdits(e.content, base({ bellWork: 'Q1 revised' }), true)
  assert.equal(theirs.content.bellWork, 'Q1 revised'); assert.equal(theirs.content.edited, undefined); assert.equal(theirs.content.turnIn ?? '', '')
})

async function setup() {
  const db = await freshDb()
  const [tr] = await db.query("select id from app_users where username='demo.teacher'")
  const teacher = { id: tr.id, role: 'teacher' } as SessionUser
  const cls = Object.fromEntries((await db.query('select id, campaign_grade from classrooms')).map(r => [r.campaign_grade, r.id as string])) as Record<Grade, string>
  const [p2] = await db.query(`insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('8th Grade · Period 2','8th','2','8th',$1) returning id`, [teacher.id])
  const dec = (importId: string, extra: Partial<ImportDecisions> = {}): ImportDecisions => ({ importId, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [], ...extra })
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, dec(id)))
  await db.query("update seasons set starts_on='2027-01-04', ends_on='2027-03-12' where status='active'")
  return { db, teacher, cls, p2: p2.id as string, dec, quarterId: r.quarterId }
}

test('private answer and guidance survive permanent and today-only saves without entering the projector', async () => {
  const {db, teacher, cls} = await setup()
  try {
    const g = await gradeDisplay(db, teacher, '8th', {today:'2027-01-07'})
    const item = g.item!
    const fields = {...item.fields, expectedAnswer:'Fictional answer', gradingGuidance:'Fictional guidance', resources:'Fictional link'}
    await db.tx(q => saveLessonPermanently(q, teacher, item.id, item.version, fields))
    const [stored] = await db.query('select content from curriculum_items where id=$1', [item.id])
    assert.equal(stored.content.expectedAnswer, 'Fictional answer')
    const [tpl] = await db.query('select body from lesson_templates where id=$1', [item.templateId])
    assert.equal(tpl.body.expectedAnswer, 'Fictional answer')
    assert.equal(tpl.body.gradingGuidance, 'Fictional guidance')
    await db.tx(q => saveToday(q, teacher, item.id, [{classroomId:cls['8th'],version:0}], {...fields,expectedAnswer:'Today answer',gradingGuidance:'Today guidance',announcements:''}))
    const [display] = await db.query('select published, published_source from classroom_lessons where classroom_id=$1', [cls['8th']])
    assert.equal(display.published_source.body.expectedAnswer, 'Today answer')
    assert.equal(display.published_source.body.gradingGuidance, 'Today guidance')
    assert.ok(!('expectedAnswer' in display.published) && !('gradingGuidance' in display.published))
    const [unchanged] = await db.query('select content from curriculum_items where id=$1', [item.id])
    assert.equal(unchanged.content.expectedAnswer, 'Fictional answer')
  } finally { await db.close() }
})

test('grade confirmation rejects another teacher and repeated confirmation preserves snapshots', async () => {
  const {db, teacher, cls, p2} = await setup()
  try {
    const day=schoolDate(new Date())
    await db.query("update seasons set starts_on=$1::date - 1, ends_on=$1::date + 1 where status='active'", [day])
    for (const [id,period] of [[cls['8th'],'1'],[p2,'2']]) {
      const schedule=defaultSchedule('8th',period)!
      await db.tx(q=>saveSchedule(q,teacher,id,withDayKind(schedule,day,'normal'),schedule))
    }
    const grade=await gradeDisplay(db,teacher,'8th',{today:day})
    const request={grade:'8th',date:day,itemId:grade.item!.id,version:grade.item!.version,custom:null}
    const [other]=await db.query("insert into app_users(role,username,display_name,password_hash,is_demo) values ('teacher','fictional_other_morning','Other','x',true) returning id")
    await assert.rejects(()=>db.tx(q=>lockGradeDay(q,{id:other.id,role:'teacher'} as SessionUser,request)))
    assert.equal((await db.query('select count(*)::int n from bell_sessions'))[0].n,0)
    await db.tx(q=>saveSchedule(q,teacher,p2,withDayKind(defaultSchedule('8th','2')!,day,'none'),withDayKind(defaultSchedule('8th','2')!,day,'normal')))
    await assert.rejects(()=>db.tx(q=>lockGradeDay(q,teacher,request)),/No instruction scheduled/)
    assert.equal((await db.query('select count(*)::int n from bell_sessions'))[0].n,0,'a stale page cannot confirm a closed day')
    await db.tx(q=>saveSchedule(q,teacher,p2,withDayKind(defaultSchedule('8th','2')!,day,'normal'),withDayKind(defaultSchedule('8th','2')!,day,'none')))
    const result=await db.tx(q=>lockGradeDay(q,teacher,request))
    assert.equal(result.length,2)
    const before=await db.query('select classroom_id,snapshot from bell_sessions order by classroom_id')
    assert.equal(before.length,2)
    await assert.rejects(()=>db.tx(q=>lockGradeDay(q,teacher,request)),/already has today/)
    assert.deepEqual(await db.query('select classroom_id,snapshot from bell_sessions order by classroom_id'),before)
  } finally {await db.close()}
})

test('sixth grade without bell times cannot be confirmed on a school-wide no-school override', async () => {
  const {db,teacher}=await setup()
  try {
    const day=schoolDate(new Date())
    const classes=await db.query('select id,campaign_grade,period from classrooms where teacher_id=$1 and active=true',[teacher.id])
    for(const c of classes){
      const schedule=defaultSchedule(c.campaign_grade,c.period??'')
      if(schedule)await db.tx(q=>saveSchedule(q,teacher,c.id,withDayKind(schedule,day,'none'),schedule))
    }
    const g=await gradeDisplay(db,teacher,'6th',{today:day})
    await assert.rejects(()=>db.tx(q=>lockGradeDay(q,teacher,{grade:'6th',date:day,itemId:g.item!.id,version:g.item!.version,custom:null})),/No instruction scheduled/)
    assert.equal((await db.query('select count(*)::int n from classroom_lessons'))[0].n,0)
  } finally {await db.close()}
})

test('sixth grade confirmation serializes with a school-wide closure',async()=>{
 const {db,teacher}=await setup()
 try{
  const day=schoolDate(new Date())
  const classes=await db.query('select id,campaign_grade,period from classrooms where teacher_id=$1 and active=true order by id',[teacher.id])
  const expected=[] as {id:string;config:unknown}[]
  for(const c of classes){const s=defaultSchedule(c.campaign_grade,c.period??'');if(s){const config=withDayKind(s,day,'normal');await db.tx(q=>saveSchedule(q,teacher,c.id,config,s));expected.push({id:c.id,config})}}
  const g=await gradeDisplay(db,teacher,'6th',{today:day})
  const result=await Promise.allSettled([
   db.tx(q=>lockGradeDay(q,teacher,{grade:'6th',date:day,itemId:g.item!.id,version:g.item!.version,custom:null})),
   db.tx(q=>setSchoolDay(q,teacher,expected.map(x=>x.id),day,'none',expected))
  ])
  assert.equal(result[1].status,'fulfilled')
  const displays=await db.query("select d.classroom_id from classroom_lessons d join classrooms c on c.id=d.classroom_id where c.campaign_grade='6th' and d.published_source->'body'->>'dailyLockDate'=$1",[day])
  if(result[0].status==='fulfilled')assert.ok(displays.length>0,'confirmation completed before closure')
  else assert.equal(displays.length,0,'closure completed before confirmation')
  assert.equal((await db.query("select count(*)::int n from bell_sessions s join classrooms c on c.id=s.classroom_id where c.campaign_grade='6th'"))[0].n,0)
 }finally{await db.close()}
})

test('concurrent school closure and grade confirmation preserve session and curriculum state',async()=>{
 const {db,teacher,cls,p2,quarterId}=await setup()
 try{
  const day=schoolDate(new Date())
  await db.query("update seasons set starts_on=$1::date-1,ends_on=$1::date+1 where status='active'",[day])
  for(const [id,period] of [[cls['8th'],'1'],[p2,'2']]){
   await db.tx(q=>createPlan(q,teacher,id,quarterId))
   const original=defaultSchedule('8th',period)!
   await db.tx(q=>saveSchedule(q,teacher,id,withDayKind(original,day,'normal'),original))
  }
  const g=await gradeDisplay(db,teacher,'8th',{today:day})
  const prior=await db.query("select id,status from pacing_entries where classroom_id in ($1,$2) order by id",[cls['8th'],p2])
  const expected=withDayKind(defaultSchedule('8th','2')!,day,'normal')
  const results=await Promise.allSettled([
   db.tx(q=>lockGradeDay(q,teacher,{grade:'8th',date:day,itemId:g.item!.id,version:g.item!.version,custom:null})),
   db.tx(q=>setSchoolDay(q,teacher,[p2],day,'none',[{id:p2,config:expected}]))
  ])
  assert.equal(results[1].status,'fulfilled')
  const sessions=await db.query('select classroom_id,snapshot,deadline from bell_sessions where classroom_id in ($1,$2) order by classroom_id',[cls['8th'],p2])
  if(results[0].status==='fulfilled')assert.equal(sessions.length,2,'confirmation won and kept both original sessions')
  else assert.equal(sessions.length,0,'closure won and confirmation rolled back every period')
  assert.deepEqual(await db.query("select id,status from pacing_entries where classroom_id in ($1,$2) order by id",[cls['8th'],p2]),prior,'neither action marks curriculum complete')
 }finally{await db.close()}
})

test('concurrent grade confirmations create only one session per period',async()=>{
 const {db,teacher,cls,p2}=await setup()
 try{
  const day=schoolDate(new Date())
  await db.query("update seasons set starts_on=$1::date-1,ends_on=$1::date+1 where status='active'",[day])
  for(const [id,period] of [[cls['8th'],'1'],[p2,'2']]){
   const initial=defaultSchedule('8th',period)!
   await db.tx(q=>saveSchedule(q,teacher,id,withDayKind(initial,day,'normal'),initial))
  }
  const g=await gradeDisplay(db,teacher,'8th',{today:day})
  const request={grade:'8th',date:day,itemId:g.item!.id,version:g.item!.version,custom:null}
  const result=await Promise.allSettled([db.tx(q=>lockGradeDay(q,teacher,request)),db.tx(q=>lockGradeDay(q,teacher,request))])
  assert.equal(result.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(result.filter(r=>r.status==='rejected').length,1)
  const sessions=await db.query('select classroom_id from bell_sessions where classroom_id in ($1,$2)',[cls['8th'],p2])
  assert.equal(sessions.length,2)
  assert.equal(new Set(sessions.map(s=>s.classroom_id)).size,2)
 }finally{await db.close()}
})

test('three-grade confirmation retries only a failed grade and keeps an existing submission', async () => {
  const {db,teacher}=await setup()
  try {
    const day=schoolDate(new Date())
    await db.query("update seasons set starts_on=$1::date - 1, ends_on=$1::date + 1 where status='active'", [day])
    const classes=await db.query('select id,campaign_grade,period from classrooms where teacher_id=$1 and active=true',[teacher.id])
    for(const c of classes){const s=defaultSchedule(c.campaign_grade,c.period??'');if(s)await db.tx(q=>saveSchedule(q,teacher,c.id,withDayKind(s,day,'normal'),s))}
    const tasks=await Promise.all(['6th','7th','8th'].map(async grade=>{
      const g=await gradeDisplay(db,teacher,grade,{today:day})
      return {grade,locked:false,partial:false,noInstruction:false,plan:{grade,date:day,itemId:g.item!.id,version:g.item!.version,custom:null}}
    }))
    const calls:string[]=[]
    const send=async (plan:typeof tasks[number]['plan'])=>{calls.push(plan.grade);try{await db.tx(q=>lockGradeDay(q,teacher,plan));return {ok:true as const}}catch(e){return {ok:false as const,error:String(e)}}}
    const first=await confirmMorningGrades(tasks.map(t=>t.grade==='7th'?{...t,plan:{...t.plan,version:t.plan.version+1}}:t),send)
    assert.deepEqual(first.map(r=>r.status),['confirmed','requires-attention','confirmed'])
    const [session]=await db.query("select s.id from bell_sessions s join classrooms c on c.id=s.classroom_id where c.campaign_grade='8th' limit 1")
    const [student]=await db.query('select student_id from bell_roster where session_id=$1 limit 1',[session.id])
    await db.query("update bell_sessions set opens_at=now()-interval '1 hour',deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where id=$1",[session.id])
    await db.query("update bell_roster set deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where session_id=$1",[session.id])
    await db.tx(q=>submitBell(q,{id:student.student_id,role:'student'} as SessionUser,session.id,'Fictional response',0))
    const before=await db.query('select session_id,student_id,response,revision from bell_responses')
    const retry=await confirmMorningGrades(tasks.map(t=>({...t,locked:first.find(r=>r.grade===t.grade)?.status==='confirmed'})),send)
    assert.deepEqual(retry.map(r=>r.status),['already-confirmed','confirmed','already-confirmed'])
    assert.deepEqual(calls,['6th','7th','8th','7th'])
    assert.deepEqual(await db.query('select session_id,student_id,response,revision from bell_responses'),before)
    const [originalSession]=await db.query('select snapshot from bell_sessions where id=$1',[session.id])
    const draft=await db.tx(q=>unlockGradeDay(q,teacher,{grade:'8th',date:day}))
    const chosen=await gradeDisplay(db,teacher,'8th',{today:day,day:draft.curriculumKey})
    await db.tx(q=>saveLessonPermanently(q,teacher,chosen.item!.id,chosen.item!.version,{...chosen.item!.fields,expectedAnswer:'Future answer',gradingGuidance:'Future guidance'}))
    assert.deepEqual((await db.query('select snapshot from bell_sessions where id=$1',[session.id]))[0],originalSession,'permanent future changes do not alter today')
    await db.tx(q=>relockGradeDay(q,teacher,{grade:'8th',date:day,versions:draft.versions,fields:{...draft.fields,expectedAnswer:'Today answer',gradingGuidance:'Today guidance'}}))
    assert.deepEqual((await db.query('select snapshot from bell_sessions where id=$1',[session.id]))[0],originalSession,'today guidance revisions do not alter the original snapshot')
    assert.deepEqual(await db.query('select session_id,student_id,response,revision from bell_responses'),before)
    const [future]=await db.query('select content from curriculum_items where id=$1',[chosen.item!.id])
    assert.equal(future.content.expectedAnswer,'Future answer')
    assert.equal((await db.query('select expected_answer from bell_guidance_revisions where session_id=$1',[session.id]))[0].expected_answer,'Today answer')
  } finally {await db.close()}
})

test('browse, edit permanently, reload, re-import with edits (conflict + explicit reconciliation); history untouched', async () => {
  const { db, teacher, cls, dec } = await setup()
  try {
    const count = async () => (await db.query("select (select count(*) from audit_log)::int a, (select count(*) from bell_sessions)::int b, (select count(*) from curriculum_item_versions)::int v, (select count(*) from classroom_lessons)::int d"))[0]
    const before = await count()
    const g = await gradeDisplay(db, teacher, '8th', { today: '2027-01-07' })
    assert.equal(g.items.length, (await db.query("select count(*)::int n from curriculum_items where grade='8th' and retired_at is null"))[0].n); assert.equal(g.items[0].label.startsWith('Day 1 · '), true)
    assert.equal(g.selected, g.items.find(i => i.plannedDate === '2027-01-07')!.key, 'defaults to today’s workbook day')
    const g6 = await gradeDisplay(db, teacher, '6th', { today: '2027-01-07', day: g.items[0].key })
    assert.notEqual(g6.selected, g.items[0].key, 'each grade has its own days')
    assert.ok(g6.items.some(i => /Makeup Day/.test(i.label)) && g6.items.some(i => /^Flex day/.test(i.label)))
    assert.deepEqual(await count(), before, 'browsing writes nothing: no audit, Bell Work, versions or displays')

    const day5 = g.items.find(i => i.dayNumber === 5)!
    const v = await gradeDisplay(db, teacher, '8th', { day: day5.key, today: '2027-01-07' })
    const item = v.item!
    assert.ok(item.fields.opening.trim(), 'the fixture day 5 has a written question')
    const fields = { ...item.fields, opening: 'Fixture question (teacher rewrite)', turnIn: 'Turn in on the class site', agenda: item.fields.agenda + '\nPair share' }
    await assert.rejects(() => db.tx(q => saveLessonPermanently(q, teacher, item.id, item.version + 3, fields)), /changed on another device/)
    const saved = await db.tx(q => saveLessonPermanently(q, teacher, item.id, item.version, fields))
    assert.equal(saved.version, item.version + 1)
    const [ver] = await db.query('select import_id, content from curriculum_item_versions where item_id=$1 and version=$2', [item.id, saved.version])
    assert.equal(ver.import_id, null, 'a teacher edit is its own version'); assert.equal(ver.content.bellWork, 'Fixture question (teacher rewrite)')
    // Reload / revisit (a fresh read, as after sign-out): the edit is there, on the display and in the Lesson Library template.
    const again = await gradeDisplay(db, teacher, '8th', { day: day5.key, today: '2027-01-07' })
    assert.equal(again.item!.fields.opening, 'Fixture question (teacher rewrite)'); assert.equal(again.lesson!.bellWork, 'Fixture question (teacher rewrite)')
    assert.equal(sectionsOf(again.lesson!, '8th')[4].text, 'Turn in on the class site')
    assert.deepEqual(again.item!.edited.sort(), ['agenda', 'bellWork', 'turnIn'])
    const [tpl] = await db.query('select body from lesson_templates where id=$1', [item.templateId])
    assert.equal(tpl.body.bellWork, 'Fixture question (teacher rewrite)'); assert.equal(tpl.body.turnIn, 'Turn in on the class site')
    assert.equal((await db.query('select count(*)::int n from classroom_lessons'))[0].n, before.d, 'no classroom display or session changed')

    // Re-import the same workbook: unchanged, edits kept, nothing asked.
    const same = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
    const row = (await loadImport(db, teacher, same.id)).parsed.plans['8th']!.rows.find(r => r.itemId === item.id)!
    assert.equal(row.action, 'unchanged'); assert.deepEqual(row.conflicts, []); assert.deepEqual(row.edited!.sort(), ['agenda', 'bellWork', 'turnIn'])
    await db.tx(q => applyImport(q, teacher, dec(same.id)))
    assert.equal((await db.query("select content->>'bellWork' q from curriculum_items where id=$1", [item.id]))[0].q, 'Fixture question (teacher rewrite)')

    // A revised workbook changes the same question and another field: a conflict is shown, never silently applied.
    const revised = () => buildFixtureWorkbook(s => { s.eighth[4].bell = 'Fixture question 8-5 (workbook v2)'; s.eighth[4].notes = 'New private note v2' })
    const p2 = await db.tx(q => previewImport(q, teacher, 'Fixture_v2.xlsx', revised()))
    const r2 = (await loadImport(db, teacher, p2.id)).parsed.plans['8th']!.rows.find(r => r.itemId === item.id)!
    assert.equal(r2.action, 'update')
    assert.deepEqual(r2.conflicts!.map(c => [c.field, c.mine, c.workbookNow]), [['bellWork', 'Fixture question (teacher rewrite)', 'Fixture question 8-5 (workbook v2)']])
    await db.tx(q => applyImport(q, teacher, dec(p2.id)))
    const [kept] = await db.query("select content from curriculum_items where id=$1", [item.id])
    assert.equal(kept.content.bellWork, 'Fixture question (teacher rewrite)', 'default: the teacher’s edit is kept')
    assert.equal(kept.content.teacherNotes, 'New private note v2', 'unedited fields follow the workbook')
    assert.equal(kept.content.turnIn, 'Turn in on the class site')
    // Explicit reconciliation: use the workbook for this lesson.
    const p3 = await db.tx(q => previewImport(q, teacher, 'Fixture_v3.xlsx', buildFixtureWorkbook(s => { s.eighth[4].bell = 'Fixture question 8-5 (workbook v3)' })))
    const r3 = (await loadImport(db, teacher, p3.id)).parsed.plans['8th']!.rows.find(r => r.itemId === item.id)!
    assert.equal(r3.conflicts!.length, 1)
    const rec = await db.tx(q => applyImport(q, teacher, dec(p3.id, { rows: { [r3.key]: { action: 'replace' } } })))
    assert.equal(rec.grades['8th'].replaced, 1)
    const [theirs] = await db.query("select content from curriculum_items where id=$1", [item.id])
    assert.equal(theirs.content.bellWork, 'Fixture question 8-5 (workbook v3)'); assert.equal(theirs.content.edited, undefined)
    assert.ok((await db.query('select count(*)::int n from curriculum_item_versions where item_id=$1', [item.id]))[0].n >= 4, 'every version is kept')
  } finally { await db.close() }
})

test('grade-wide publish: one correctly timed session per period, no duplicates, pacing kept per period; today-only edits stay local', async () => {
  const { db, teacher, cls, p2, quarterId } = await setup()
  try {
    for (const c of [cls['6th'], cls['8th'], p2]) await db.tx(q => createPlan(q, teacher, c, quarterId))
    const day = '2027-01-06' // a Wednesday: the automatic late-start schedule
    const g = await gradeDisplay(db, teacher, '8th', { today: day })
    const it = g.items.find(i => i.key === g.selected)!
    assert.equal(it.plannedDate, day)
    // Period 2 is out of sync: it moved on a day (its own pacing); browsing shows each period's plan.
    await db.query("update pacing_entries set planned_date=null where classroom_id=$1 and planned_date=$2", [p2, day])
    const gp = await gradeDisplay(db, teacher, '8th', { today: day })
    assert.equal(gp.classes.find(c => c.id === p2)!.plannedKey, null); assert.equal(gp.classes.find(c => c.id === cls['8th'])!.plannedKey, it.key)

    // Today only, Period 2: only its display changes; the curriculum lesson does not.
    const itemBefore = (await db.query('select version, content from curriculum_items where curriculum_key=$1', [it.key]))[0]
    const f = { ...gp.item!.fields, objective: 'Today only objective', announcements: 'Picture day tomorrow' }
    await db.tx(q => saveToday(q, teacher, gp.item!.id, [{ classroomId: p2, version: 0 }], f))
    assert.deepEqual((await db.query('select version, content from curriculum_items where curriculum_key=$1', [it.key]))[0], itemBefore)
    await db.query("update classroom_lessons set published_at='2027-01-06T13:00:00Z' where classroom_id=$1", [p2]) // as if saved that morning
    const [d2] = await db.query('select published from classroom_lessons where classroom_id=$1', [p2])
    assert.equal(d2.published.objectives, 'Today only objective'); assert.equal(d2.published.announcements, 'Picture day tomorrow')
    assert.equal((await db.query('select count(*)::int n from classroom_lessons where classroom_id=$1', [cls['8th']]))[0].n, 0, 'Period 1 untouched')
    assert.equal((await db.query('select count(*)::int n from bell_sessions'))[0].n, 0, 'saving for today opens no Bell Work')

    const xpBefore = (await db.query('select count(*)::int n, coalesce(sum(xp),0)::int x from students'))[0]
    const r = await db.tx(q => publishGradeLesson(q, teacher, it.id, [cls['8th'], p2], day))
    assert.deepEqual(r.map(x => [x.status, x.paced]), [['published', true], ['published', false]], 'P1 entry recorded; P2 keeps its own pacing')
    const sessions = await db.query(`select classroom_id, to_char(deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') due, to_char(opens_at at time zone 'America/Indiana/Indianapolis','HH24:MI') opens,
      to_char(closes_at at time zone 'America/Indiana/Indianapolis','HH24:MI') closes, snapshot from bell_sessions where instructional_date=$1`, [day])
    const by = Object.fromEntries(sessions.map(s => [s.classroom_id, s]))
    assert.equal(sessions.length, 2, 'separate sessions')
    assert.deepEqual([by[cls['8th']].opens, by[cls['8th']].due, by[cls['8th']].closes], ['09:40', '09:58', '10:30'], 'Wednesday P1: opens 15 min early, bell + 3, late until class ends')
    assert.deepEqual([by[p2].opens, by[p2].due, by[p2].closes], ['10:20', '10:38', '11:10'], 'Wednesday P2')
    assert.equal(by[p2].snapshot.body.objectives, 'Today only objective', 'P2 publishes its today-only version')
    assert.notEqual(by[cls['8th']].snapshot.body.objectives, 'Today only objective')
    const [entry] = await db.query('select status, published_at, bell_session_id from pacing_entries where classroom_id=$1 and planned_date=$2', [cls['8th'], day])
    assert.equal(entry.status, 'planned', 'publishing never marks a lesson complete'); assert.ok(entry.published_at && entry.bell_session_id)
    // Second publish: no duplicates, sessions and snapshots unchanged.
    const snap = JSON.stringify(sessions.map(s => s.snapshot).sort())
    const again = await db.tx(q => publishGradeLesson(q, teacher, it.id, [cls['8th'], p2], day))
    assert.deepEqual(again.map(x => x.status), ['skipped', 'skipped'])
    const after = await db.query('select snapshot from bell_sessions where instructional_date=$1', [day])
    assert.equal(after.length, 2); assert.equal(JSON.stringify(after.map(s => s.snapshot).sort()), snap)
    // A later permanent edit does not rewrite what was published or opened.
    await db.tx(q => saveLessonPermanently(q, teacher, it.id, itemBefore.version, { ...gp.item!.fields, opening: 'Rewritten after class' }))
    assert.equal(JSON.stringify((await db.query('select snapshot from bell_sessions where instructional_date=$1', [day])).map(s => s.snapshot).sort()), snap)
    await db.query("update classroom_lessons set published_at='2027-01-06T14:00:00Z' where classroom_id=$1", [cls['8th']]) // the test runs before the quarter: date the publish
    const shown = await gradeDisplay(db, teacher, '8th', { today: day, day: it.key, periodId: cls['8th'] })
    assert.deepEqual(shown.source, { published: ['Period 1'] }, 'the projector shows what Period 1 was given today')
    // No XP, rewards or world progress from publishing or browsing.
    assert.deepEqual((await db.query('select count(*)::int n, coalesce(sum(xp),0)::int x from students'))[0], xpBefore)

    // 6th grade: Typing.com, no written session; a multi-day project day publishes like any other day.
    const g6 = await gradeDisplay(db, teacher, '6th', { today: day })
    assert.equal(sectionsOf(g6.lesson!, '6th')[0].title, 'Typing.com')
    const r6 = await db.tx(q => publishGradeLesson(q, teacher, g6.item!.id, [cls['6th']], day))
    assert.equal(r6[0].sessionId, null); assert.equal((await db.query('select count(*)::int n from bell_sessions where classroom_id=$1', [cls['6th']]))[0].n, 0)
    const makeup = g6.items.find(i => /Makeup Day/.test(i.title))!
    const mk = await gradeDisplay(db, teacher, '6th', { today: day, day: makeup.key })
    assert.equal(mk.selected, makeup.key); assert.ok(mk.lesson)
    await assert.rejects(() => db.tx(q => publishGradeLesson(q, teacher, g6.item!.id, [cls['8th']], day)), /not a 6th grade class/)
  } finally { await db.close() }
})

test('top three: crawler name, portrait, rank and XP only; hidden students and zero XP excluded; projector source is private-safe', async () => {
  const { db, cls } = await setup()
  try {
    const top = await gradeTopThree(db, [cls['8th']])
    assert.ok(top.length <= 3)
    // The portrait is the crawler's artwork path: a bundled picture, never an id, name or upload.
    for (const r of top) { assert.deepEqual(Object.keys(r).sort(), ['portrait', 'rank', 'tag', 'xp']); assert.match(String(r.portrait), /^\/art\/[\w./-]+$/) }
    const roster = await db.query('select s.user_id, s.real_name, s.crawler_name, s.xp from students s where s.classroom_id=$1 order by s.xp desc, lower(s.crawler_name)', [cls['8th']])
    if (top.length) {
      assert.equal(top[0].tag, roster[0].crawler_name)
      await db.query('insert into recognition_prefs(student_id, hide_from_boards) values ($1, true) on conflict (student_id) do update set hide_from_boards=true', [roster[0].user_id])
      assert.ok(!(await gradeTopThree(db, [cls['8th']])).some(r => r.tag === roster[0].crawler_name), 'a hidden student is never shown')
    }
    const board = await gradeProjectorBoard(db, [cls['8th']])
    assert.deepEqual(board.top, await gradeTopThree(db, [cls['8th']]))
    for (const r of board.crawlers) assert.deepEqual(Object.keys(r).sort(), ['tag', 'xp'])
    if (roster.length && top.length) assert.ok(!board.crawlers.some(r => r.tag === roster[0].crawler_name), 'hidden students also stay out of the projector roll')
    assert.deepEqual(await gradeTopThree(db, []), [])
    const page = src('src/app/display/lesson/page.tsx')
    assert.ok(!/real_name|teacherNotes|gradingGuidance/.test(page), 'the projector never reads names or private notes')
    assert.ok(page.includes('gradeProjectorBoard') && !page.includes('setInterval'), 'top three is computed in the existing render; no new polling')
  } finally { await db.close() }
})

test('a one-off display typed by hand today still shows on the projector until a curriculum day is picked', async () => {
  const { db, teacher, cls } = await setup()
  try {
    const { saveQuickDisplay } = await import('../src/lib/classroom/quick-display.ts')
    const { schoolDate } = await import('../src/lib/season/calendar.ts')
    const today = schoolDate(new Date())
    await db.tx(q => saveQuickDisplay(q, teacher, [{ classroomId: cls['7th'], version: 0 }], { title: 'Assembly schedule today', objectives: '', successCriteria: '', opening: '', agenda: 'Short periods', assessments: '', announcements: '', resources: '', standards: '' }))
    const g = await gradeDisplay(db, teacher, '7th', { today })
    assert.equal(g.lesson!.title, 'Assembly schedule today'); assert.equal(g.source!.custom, true)
    const picked = await gradeDisplay(db, teacher, '7th', { today, day: g.items[3].key })
    assert.notEqual(picked.lesson!.title, 'Assembly schedule today', 'choosing a day browses the curriculum')
  } finally { await db.close() }
})


test('concurrent holiday edits and lesson confirmation serialize without contradictions',async()=>{
 const {db,teacher,cls,p2}=await setup()
 try{
  const day=schoolDate(new Date());await db.query("update seasons set starts_on=$1::date-1,ends_on=$1::date+120 where status='active'",[day])
  const [season]=await db.query("select id,name,starts_on::text as start,ends_on::text as end from seasons where status='active'")
  const base={weeks:generateWeeks(day,[]),holidays:[],paused:false,pausedAt:null,override:null,floorOverrides:{},bossOverrides:{}}
  await db.query('insert into season_calendars(season_id,grade,config,updated_by) values($1,$2,$3::jsonb,$4) on conflict(season_id,grade) do update set config=excluded.config',[season.id,'8th',JSON.stringify(base),teacher.id])
  for(const [id,period] of [[cls['8th'],'1'],[p2,'2']]){const initial=defaultSchedule('8th',period)!;await db.tx(q=>saveSchedule(q,teacher,id,withDayKind(initial,day,'normal'),initial))}
  const g=await gradeDisplay(db,teacher,'8th',{today:day}),expected={calendar:base,info:{name:season.name,start:season.start,end:season.end}}
  const results=await Promise.allSettled([db.tx(q=>lockGradeDay(q,teacher,{grade:'8th',date:day,itemId:g.item!.id,version:g.item!.version,custom:null})),db.tx(q=>saveCalendarRecord(q,teacher,'8th',{...base,holidays:[day]},undefined,expected))])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1)
  const sessions=await db.query('select id from bell_sessions where classroom_id in ($1,$2) and instructional_date=$3',[cls['8th'],p2,day])
  assert.equal(sessions.length,results[0].status==='fulfilled'?2:0)
  const [current]=await db.query('select config from season_calendars where season_id=$1 and grade=$2',[season.id,'8th'])
  const fresh={calendar:current.config,info:expected.info},a={...current.config,holidays:[...current.config.holidays,'2027-03-01']},b={...current.config,holidays:[...current.config.holidays,'2027-03-02']}
  const changes=await Promise.allSettled([db.tx(q=>saveCalendarRecord(q,teacher,'8th',a,undefined,fresh)),db.tx(q=>saveCalendarRecord(q,teacher,'8th',b,undefined,fresh))])
  assert.equal(changes.filter(r=>r.status==='fulfilled').length,1);assert.equal(changes.filter(r=>r.status==='rejected').length,1)
  const [other]=await db.query("insert into app_users(role,username,display_name) values('teacher','calendar-isolation-test','Other') returning id")
  await assert.rejects(()=>db.tx(q=>saveCalendarRecord(q,{id:other.id,role:'teacher'} as SessionUser,'8th',a,undefined,fresh)))
 }finally{await db.close()}
})
