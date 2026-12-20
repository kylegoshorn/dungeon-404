/** Fictional local-only Morning Setup browser data. */
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {openDb,migrate} from '../../src/lib/db.ts'
import {ensureSeeded} from '../../src/lib/seed.ts'
import {previewImport,applyImport} from '../../src/lib/curriculum/import.ts'
import {createPlan} from '../../src/lib/curriculum/pacing.ts'
import {defaultSchedule} from '../../src/lib/bell-work/schedule.ts'
import {withDayKind} from '../../src/lib/bell-work/school-day-model.ts'
import {saveSchedule} from '../../src/lib/bell-work/server.ts'
import {schoolDate} from '../../src/lib/season/calendar.ts'
import {buildFixtureWorkbook,QUARTER} from '../../tests/fixtures/pacing-workbook.ts'
import type {SessionUser} from '../../src/lib/auth.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL||existsSync('.data'))throw Error('Fresh local database required')
const db=await openDb()
try{
 await migrate(db);await ensureSeeded(db)
 const [u]=await db.query("select id from app_users where username='demo.teacher' and is_demo=true")
 const teacher={id:u.id,role:'teacher'} as SessionUser, day=schoolDate(new Date())
 await db.query("update seasons set starts_on=$1::date-1,ends_on=$1::date+90 where status='active'",[day])
 const imported=await db.tx(q=>previewImport(q,teacher,'fictional.xlsx',buildFixtureWorkbook()))
 const applied=await db.tx(q=>applyImport(q,teacher,{importId:imported.id,quarter:{name:'Fictional quarter',...QUARTER},grades:['6th','7th','8th'],rows:{},retire:[]}))
 const classes=await db.query('select id,campaign_grade,period from classrooms where teacher_id=$1 and active=true order by id',[teacher.id])
 for(const c of classes){
  await db.tx(q=>createPlan(q,teacher,c.id,applied.quarterId))
  const schedule=defaultSchedule(c.campaign_grade,c.period??'')
  if(schedule)await db.tx(q=>saveSchedule(q,teacher,c.id,withDayKind(schedule,day,'normal'),schedule))
 }
 const [student]=await db.query("select s.user_id,s.real_name,s.classroom_id from students s join classrooms c on c.id=s.classroom_id where c.campaign_grade='8th' and c.teacher_id=$1 limit 1",[teacher.id])
 const [season]=await db.query("select id from seasons where status='active'")
 const [privateSession]=await db.query("insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3::date-1,$4::jsonb,now()-interval '3 hours',now()-interval '2 hours',now()-interval '1 hour',$5) returning id",[student.classroom_id,season.id,day,JSON.stringify({week:1,title:'Fictional historical session',body:{bellWork:'Fictional historical question'}}),teacher.id])
 await db.query("insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) values($1,$2,$3,now()-interval '2 hours',now()-interval '1 hour')",[privateSession.id,student.user_id,student.classroom_id])
 await db.query("insert into bell_attendance(session_id,student_id,status,note,updated_by) values($1,$2,'absent','Fictional private attendance marker',$3)",[privateSession.id,student.user_id,teacher.id])
 await db.query("insert into bell_responses(session_id,student_id,original_response,response,deadline,status) values($1,$2,'Fictional private response marker','Fictional private response marker',now()-interval '2 hours','on time')",[privateSession.id,student.user_id])
 mkdirSync('qa-artifacts/morning-setup',{recursive:true})
 writeFileSync('qa-artifacts/morning-setup/private-sentinels.json',JSON.stringify([student.user_id,student.real_name,'Fictional private attendance marker','Fictional private response marker']))
 console.log('Prepared fictional grade plans and schedule overrides.')
}finally{await db.close()}
