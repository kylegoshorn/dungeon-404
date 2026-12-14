import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshDb} from './helpers.ts'
import {lessonInput,publicLesson,saveLesson,saveDisplay,publishDisplay,lessonsReady} from '../src/lib/classroom/lessons.ts'
import type {SessionUser} from '../src/lib/auth.ts'
test('lesson templates and display: privacy allowlist, scope, snapshots, stale writes and independent classes',async()=>{
 const db=await freshDb();try{
 const [cls]=await db.query('select * from classrooms order by name limit 1');const user={id:cls.teacher_id,role:'teacher'} as SessionUser
 const l=lessonInput.parse({grade:cls.campaign_grade,course:'Computing Foundations',week:2,lessonNumber:1,instructionalDay:2,title:'Fictional test lesson',body:{bellWork:'A teacher-provided question',teacherNotes:'PRIVATE-NOTE',gradingGuidance:'PRIVATE-KEY'}})
 assert.equal(await lessonsReady(db),true)
 const safe=JSON.stringify(publicLesson(l));assert.ok(!safe.includes('PRIVATE'));assert.equal(publicLesson(l).world,1)
 const t=await saveLesson(db,user,l)
 const [other]=await db.query("insert into app_users(role,username,display_name) values('teacher','lesson-other','Other') returning id")
 await assert.rejects(()=>saveDisplay(db,{id:other.id,role:'teacher'} as SessionUser,cls.id,'manual',l,null,0))
 await assert.rejects(()=>saveDisplay(db,{...user,role:'student'},cls.id,'manual',l,null,0))
 await assert.rejects(()=>saveLesson(db,user,{...l,cfuLessonId:crypto.randomUUID()}))
 const draft=await db.tx(q=>saveDisplay(q,user,cls.id,'automatic',{...l,body:{...l.body,bellWork:'ignored temporary edit'}},t.id,0))
 assert.equal(draft.draft.body.bellWork,l.body.bellWork)
 await db.tx(q=>publishDisplay(q,user,cls.id,draft.version))
 await saveLesson(db,user,{...l,body:{...l.body,bellWork:'future edit'}},t.id,1)
 const [published]=await db.query('select * from classroom_lessons where classroom_id=$1',[cls.id]);assert.equal(published.published.bellWork,l.body.bellWork);assert.equal(published.published.teacherNotes,undefined)
 await assert.rejects(()=>db.tx(q=>publishDisplay(q,user,cls.id,1)))
 await assert.rejects(()=>saveLesson(db,user,l,t.id,1))
 const custom=await db.tx(q=>saveDisplay(q,user,cls.id,'customized',{...l,body:{...l.body,bellWork:'temporary edit'}},t.id,published.version))
 assert.equal(custom.draft.body.bellWork,'temporary edit')
 const [original]=await db.query('select body from lesson_templates where id=$1',[t.id]);assert.equal(original.body.bellWork,'future edit')
 const [count]=await db.query('select count(*)::int as n from classroom_lessons');assert.equal(count.n,1)
 await db.exec('drop table classroom_lessons');assert.equal(await lessonsReady(db),false)
 }finally{await db.close()}
})
