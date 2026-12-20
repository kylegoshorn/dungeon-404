/** Local-only fictional browser fixtures. Refuse existing databases and any hosted configuration. */
import {existsSync} from 'node:fs'
import {openDb,migrate} from '../../src/lib/db.ts'
import {ensureSeeded} from '../../src/lib/seed.ts'
import {schoolDate} from '../../src/lib/season/calendar.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL||existsSync('.data'))throw Error('Fresh local embedded database required')
const db=await openDb()
try{
 await migrate(db);await ensureSeeded(db)
 const [season]=await db.query("select id from seasons where status='active'")
 if(!season)throw Error('No fictional season')
 const classes=await db.query(`select distinct c.id,c.teacher_id from classrooms c join students s on s.classroom_id=c.id join app_users u on u.id=s.user_id and u.is_demo and u.active`)
 if(!classes.length)throw Error('No fictional demo classrooms')
 for(const c of classes){
  const [session]=await db.query(`insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,now()-interval '1 hour',now()+interval '1 hour',now()+interval '2 hours',$5) returning id`,[c.id,season.id,schoolDate(new Date()),JSON.stringify({title:'Fictional browser QA',body:{bellWork:'What is one way to keep an account secure?'}}),c.teacher_id])
  await db.query(`insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,s.user_id,s.classroom_id,now()+interval '1 hour',now()+interval '2 hours' from students s join app_users u on u.id=s.user_id and u.is_demo and u.active where s.classroom_id=$2`,[session.id,c.id])
 }
 const [lateStudent]=await db.query(`select s.user_id from students s join classrooms c on c.id=s.classroom_id join app_users u on u.id=s.user_id and u.is_demo and u.active left join content r on r.id=s.race_id left join content k on k.id=s.class_id order by c.name,s.xp offset 1 limit 1`)
 if(!lateStudent)throw Error('A second fictional student is required')
 await db.query("update bell_roster set deadline=now()-interval '1 minute' where student_id=$1",[lateStudent.user_id])
 console.log(`Prepared fictional on-time and late Bell Work for ${classes.length} demo classrooms in local PGlite.`)
}finally{await db.close()}
