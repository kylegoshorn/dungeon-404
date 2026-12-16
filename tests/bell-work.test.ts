import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshDb} from './helpers.ts'
import {defaultSchedule,sessionWindow,schoolInstant,scheduleInput} from '../src/lib/bell-work/schedule.ts'
import {saveLesson,saveDisplay,publishDisplay,lessonInput} from '../src/lib/classroom/lessons.ts'
import {openBell,submitBell} from '../src/lib/bell-work/server.ts'
import {undoXp} from '../src/lib/game/engine.ts'
import type {SessionUser} from '../src/lib/auth.ts'
test('standard, Wednesday, delay, holidays, custom sixth grade and DST school windows',()=>{
 const c=defaultSchedule('8th',1)!
 assert.equal(sessionWindow(c,'2026-12-14').deadline.toISOString(),'2026-12-14T14:18:00.000Z')
 assert.equal(sessionWindow(c,'2026-12-16').deadline.toISOString(),'2026-12-16T14:58:00.000Z')
 assert.equal(sessionWindow({...c,overrides:{'2026-12-14':'delay'}},'2026-12-14').deadline.toISOString(),'2026-12-14T15:43:00.000Z')
 assert.equal(sessionWindow(c,'2026-12-14').opensAt.toISOString(),'2026-12-14T14:00:00.000Z')
 assert.equal(schoolInstant('2026-06-01','09:15').toISOString(),'2026-06-01T13:15:00.000Z')
 assert.equal(defaultSchedule('6th',5),null)
 assert.throws(()=>sessionWindow(c,'2026-12-14',['2026-12-14']))
 assert.throws(()=>sessionWindow(c,'2026-12-13'))
 assert.throws(()=>scheduleInput.parse({...c,overrides:{'2026-12-14':'unknown'}}))
})
test('Bell Work snapshots, enrolled roster, server time, original evidence, revisions, retries and privacy',async()=>{
 const db=await freshDb();try{
 const [cls]=await db.query("select * from classrooms where campaign_grade='8th' and period='1'");const teacher={id:cls.teacher_id,role:'teacher'} as SessionUser
 await db.query("update seasons set starts_on='2026-11-01',ends_on='2027-02-01' where status='active'")
 const l=lessonInput.parse({grade:'8th',course:'CS',week:1,lessonNumber:1,instructionalDay:1,title:'Fictional evidence',body:{bellWork:'Original question',gradingGuidance:'PRIVATE guidance'}})
 const t=await saveLesson(db,teacher,l);const d=await db.tx(q=>saveDisplay(q,teacher,cls.id,'automatic',l,t.id,0));await db.tx(q=>publishDisplay(q,teacher,cls.id,d.version))
 const session=await db.tx(q=>openBell(q,teacher,cls.id,'2026-12-14'))
 await assert.rejects(()=>db.tx(q=>openBell(q,teacher,cls.id,'2026-12-14')))
 const [student]=await db.query('select user_id from students where classroom_id=$1 limit 1',[cls.id]);const user={id:student.user_id,role:'student'} as SessionUser
 const [outside]=await db.query('select user_id from students where classroom_id<>$1 limit 1',[cls.id]);await assert.rejects(()=>db.tx(q=>submitBell(q,{...user,id:outside.user_id},session.id,'not mine',0)))
 await db.query("update bell_sessions set opens_at=now()+interval '1 hour',deadline=now()+interval '2 hours',closes_at=now()+interval '3 hours' where id=$1",[session.id]);await assert.rejects(()=>db.tx(q=>submitBell(q,user,session.id,'early',0)))
 await db.query("update bell_sessions set opens_at=now()-interval '1 hour' where id=$1",[session.id]);await db.query("update bell_roster set deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where session_id=$1",[session.id])
 const [before]=await db.query('select xp from students where user_id=$1',[user.id])
 const first=await db.tx(q=>submitBell(q,user,session.id,'first answer',0));assert.equal(first.status,'on time')
 const [after]=await db.query('select xp from students where user_id=$1',[user.id]);assert.equal(after.xp,before.xp+5)
 const rewards=()=>db.query("select id::text as id,delta,reason,request_id from xp_events where student_id=$1 and category='bell-work'",[user.id])
 const earned=await rewards();assert.equal(earned.length,1);assert.equal(earned[0].delta,5);assert.equal(earned[0].reason,'On-Time Bell Work');assert.ok(earned[0].request_id)
 await assert.rejects(()=>db.tx(q=>submitBell(q,user,session.id,'retry',0)))
 await db.query("update bell_roster set deadline=now()-interval '1 minute' where session_id=$1",[session.id])
 const revised=await db.tx(q=>submitBell(q,user,session.id,'revised late',1));assert.equal(revised.status,'late');assert.equal(revised.original_response,'first answer');assert.equal(String(revised.submitted_at),String(first.submitted_at));assert.equal(revised.revision,2);assert.equal((await rewards()).length,1)
 const [unchanged]=await db.query('select xp from students where user_id=$1',[user.id]);assert.equal(unchanged.xp,after.xp)
 await db.tx(q=>undoXp(q,earned[0].id,teacher.id))
 const [reversed]=await db.query('select xp from students where user_id=$1',[user.id]);assert.equal(reversed.xp,before.xp)
 const [count]=await db.query('select count(*)::int as n from bell_responses');assert.equal(count.n,1)
 const [history]=await db.query('select count(*)::int as n from bell_response_revisions');assert.equal(history.n,2)
 // A revision after a teacher reversal cannot restore the reward.
 await db.tx(q=>submitBell(q,user,session.id,'third answer',2));assert.equal((await rewards()).length,1)
 const [stillReversed]=await db.query('select xp from students where user_id=$1',[user.id]);assert.equal(stillReversed.xp,before.xp)
 const [lateStudent]=await db.query('select user_id,xp from students where classroom_id=$1 and user_id<>$2 limit 1',[cls.id,user.id]);const late=await db.tx(q=>submitBell(q,{...user,id:lateStudent.user_id},session.id,'late first answer',0));assert.equal(late.status,'late')
 const [lateXp]=await db.query('select xp from students where user_id=$1',[lateStudent.user_id]);assert.equal(lateXp.xp,lateStudent.xp)
 await saveLesson(db,teacher,{...l,body:{...l.body,bellWork:'future edit'}},t.id,1)
 const [snapshot]=await db.query('select snapshot from bell_sessions where id=$1',[session.id]);assert.equal(snapshot.snapshot.body.bellWork,'Original question');assert.equal(snapshot.snapshot.body.gradingGuidance,'PRIVATE guidance')
 await db.query("update bell_roster set closes_at=now()-interval '1 second' where session_id=$1",[session.id]);await assert.rejects(()=>db.tx(q=>submitBell(q,user,session.id,'closed',3)))
 }finally{await db.close()}
})
