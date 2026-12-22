/** Fictional local-only data for the Phase A enrollment scenario: the demo seed plus an open Bell Work session for one
 *  demo 8th grade class (Bell Work windows follow the real bell schedule, so the session is prepared here). */
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {openDb,migrate} from '../../src/lib/db.ts'
import {ensureSeeded} from '../../src/lib/seed.ts'
import {schoolDate} from '../../src/lib/season/calendar.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL||existsSync('.data'))throw Error('Fresh local embedded database required')
const db=await openDb()
try{
 await migrate(db);await ensureSeeded(db)
 const [season]=await db.query("select id from seasons where status='active'")
 const [c]=await db.query(`select c.id,c.teacher_id,c.name from classrooms c join app_users u on u.id=c.teacher_id and u.username='demo.teacher' where c.campaign_grade='8th' and c.active order by c.period limit 1`)
 if(!season||!c)throw Error('Fictional demo season and 8th grade class required')
 const [session]=await db.query(`insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,now()-interval '1 hour',now()+interval '1 hour',now()+interval '2 hours',$5) returning id`,
  [c.id,season.id,schoolDate(new Date()),JSON.stringify({title:'Fictional enrollment QA',body:{bellWork:'Name one thing a new crawler should know.'}}),c.teacher_id])
 await db.query(`insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,s.user_id,s.classroom_id,now()+interval '1 hour',now()+interval '2 hours' from students s join app_users u on u.id=s.user_id and u.active where s.classroom_id=$2`,[session.id,c.id])
 mkdirSync('qa-artifacts/enrollment',{recursive:true})
 writeFileSync('qa-artifacts/enrollment/class.json',JSON.stringify({id:c.id,name:c.name}))
 console.log(`Prepared fictional Bell Work for ${c.name}.`)
}finally{await db.close()}
