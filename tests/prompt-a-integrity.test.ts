import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshDb} from './helpers.ts'
import {submitBell} from '../src/lib/bell-work/server.ts'
import {checkIn} from '../src/lib/bell-work/attendance.ts'
import type {SessionUser} from '../src/lib/auth.ts'

test('fictional Bell Work concurrent duplicate requests preserve XP, responses, check-ins and reward records',async()=>{
 assert.equal(process.env.DATABASE_URL,undefined,'application database configuration is forbidden')
 if(process.env.TEST_DATABASE_URL){const u=new URL(process.env.TEST_DATABASE_URL);assert.ok(['127.0.0.1','localhost','::1'].includes(u.hostname),'test Postgres must be loopback only')}
 const db=await freshDb()
 try{
  const [season]=await db.query("select id from seasons where status='active'")
  for(const grade of ['6th','7th','8th']){
   const [cls]=await db.query('select c.* from classrooms c where c.campaign_grade=$1 and exists(select 1 from students s where s.classroom_id=c.id) order by c.name limit 1',[grade])
   const students=await db.query('select user_id,xp from students where classroom_id=$1 order by user_id limit 3',[cls.id]);assert.equal(students.length,3)
   const [session]=await db.query(`insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,'2026-12-14','{"title":"Fictional","body":{"bellWork":"Question?"}}',now()-interval '2 hours',now()+interval '1 hour',now()+interval '2 hours',$3) returning id`,[cls.id,season.id,cls.teacher_id])
   await db.query(`insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,user_id,classroom_id,now()+interval '1 hour',now()+interval '2 hours' from students where classroom_id=$2`,[session.id,cls.id])
   const user=(i:number)=>({id:students[i].user_id,role:'student'} as SessionUser)
   const count=async(table:string,id:string)=>Number((await db.query(`select count(*)::int as n from ${table} where student_id=$1`,[id]))[0].n)
   const responses=await Promise.allSettled(Array.from({length:6},()=>db.tx(q=>submitBell(q,user(0),session.id,'Fictional answer',0,'Question?'))))
   assert.equal(responses.filter(x=>x.status==='fulfilled').length,1,`${grade}: exactly one request should succeed`)
   const [saved]=await db.query('select id,revision from bell_responses where session_id=$1 and student_id=$2',[session.id,user(0).id]);assert.equal(saved.revision,1)
   const [firstXp]=await db.query('select xp from students where user_id=$1',[user(0).id]);assert.equal(firstXp.xp-students[0].xp,grade==='6th'?0:5)
   const events=await db.query("select delta from xp_events where student_id=$1 and category='bell-work'",[user(0).id]);assert.equal(events.length,grade==='6th'?0:1);if(grade!=='6th')assert.equal(events[0].delta,5)
   const firstAchievements=await count('achievements_earned',user(0).id), firstLoot=await count('loot_boxes',user(0).id)
   await assert.rejects(()=>db.tx(q=>submitBell(q,user(0),session.id,'retry',0,'Question?')),/newer response/i)
   const revised=await db.tx(q=>submitBell(q,user(0),session.id,'revised',1,'Question?'));assert.equal(revised.xpAwarded,0)
   const [after]=await db.query('select xp from students where user_id=$1',[user(0).id]);assert.equal(after.xp,firstXp.xp)
   assert.equal(await count('achievements_earned',user(0).id),firstAchievements);assert.equal(await count('loot_boxes',user(0).id),firstLoot)
   await db.query("update bell_roster set deadline=now()-interval '1 minute' where session_id=$1 and student_id in ($2,$3)",[session.id,user(1).id,user(2).id])
   const checks=await Promise.allSettled(Array.from({length:5},()=>db.tx(q=>checkIn(q,user(1),session.id,'need help'))));assert.equal(checks.filter(x=>x.status==='fulfilled').length,5)
   assert.equal(Number((await db.query('select count(*)::int as n from bell_checkins where session_id=$1 and student_id=$2',[session.id,user(1).id]))[0].n),1)
   const late=await db.tx(q=>submitBell(q,user(2),session.id,'late',0,'Question?'));assert.equal(late.status,'late');assert.equal(late.xpAwarded,0)
   assert.equal((await db.query('select xp from students where user_id=$1',[user(2).id]))[0].xp,students[2].xp)
   await db.query("update bell_roster set closes_at=now()-interval '1 second' where session_id=$1 and student_id=$2",[session.id,user(2).id])
   await assert.rejects(()=>db.tx(q=>submitBell(q,user(2),session.id,'closed',1,'Question?')),/window is closed/i)
  }
 }finally{await db.close()}
})
