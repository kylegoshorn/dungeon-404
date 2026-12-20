/** Add fictional seats to the local Morning Setup fixture only. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {openDb} from '../../src/lib/db.ts'
import {schoolDate} from '../../src/lib/season/calendar.ts'
import {awardXp} from '../../src/lib/game/engine.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL)throw Error('Local fictional fixture only')
const db=await openDb()
try{
 const classes=await db.query("select distinct on (c.campaign_grade) c.id,c.campaign_grade from classrooms c join app_users u on u.id=c.teacher_id where u.username='demo.teacher' and c.campaign_grade in ('6th','8th') and c.active order by c.campaign_grade,c.id")
 for(const c of classes){
 const students=await db.query('select user_id from students where classroom_id=$1 order by user_id limit 3',[c.id])
 if(students.length<2)throw Error('Fictional roster required')
 if(c.campaign_grade==='8th'){
  const [season]=await db.query("select id from seasons where status='active'"),[teacher]=await db.query("select id from app_users where username='demo.teacher'")
  const [session]=await db.query("insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,now()-interval '15 minutes',now()+interval '15 minutes',now()+interval '45 minutes',$5) returning id",[c.id,season.id,schoolDate(new Date()),JSON.stringify({title:'Fictional live lesson',body:{bellWork:'Fictional live question'}}),teacher.id])
  await db.query("insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,user_id,classroom_id,now()+interval '15 minutes',now()+interval '45 minutes' from students where classroom_id=$2",[session.id,c.id])
  await db.query("insert into bell_responses(session_id,student_id,original_response,response,deadline,status) values($1,$2,'Fictional live answer','Fictional live answer',now()+interval '15 minutes','on time')",[session.id,students[0].user_id])
  await db.query("insert into bell_checkins(session_id,student_id,reason) values($1,$2,'need help')",[session.id,students[1].user_id])
  await db.tx(q=>awardXp(q,{studentId:students[0].user_id,delta:1,reason:'Fictional history one',actorId:teacher.id,requestId:crypto.randomUUID()}))
  await db.tx(q=>awardXp(q,{studentId:students[0].user_id,delta:2,reason:'Fictional history two',actorId:teacher.id,requestId:crypto.randomUUID()}))
  mkdirSync('qa-artifacts/teach-live',{recursive:true});writeFileSync('qa-artifacts/teach-live/student-id.txt',String(students[0].user_id))
 }
 const cells=Array(32).fill(null);students.forEach((s,i)=>{cells[i]=s.user_id})
 await db.query('insert into seating_charts(classroom_id,row_count,col_count,cells) values($1,4,8,$2::jsonb) on conflict(classroom_id) do update set cells=excluded.cells,version=seating_charts.version+1',[c.id,JSON.stringify(cells)])
 mkdirSync('qa-artifacts/teach-live',{recursive:true});writeFileSync(`qa-artifacts/teach-live/class-${c.campaign_grade}.txt`,String(c.id))
 }
 console.log('Prepared fictional seats.')
}finally{await db.close()}
