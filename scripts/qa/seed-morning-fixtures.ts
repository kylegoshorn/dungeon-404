/** Fictional local-only Morning Setup browser data. */
import {existsSync} from 'node:fs'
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
 console.log('Prepared fictional grade plans and schedule overrides.')
}finally{await db.close()}
