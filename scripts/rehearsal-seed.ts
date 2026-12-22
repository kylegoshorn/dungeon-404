/** Fictional data for the local rehearsal sandbox (scripts/rehearsal-sandbox.sh). Local embedded database only. */
import {openDb,migrate} from '../src/lib/db.ts'
import {ensureSeeded} from '../src/lib/seed.ts'
import {previewImport,applyImport} from '../src/lib/curriculum/import.ts'
import {createPlan} from '../src/lib/curriculum/pacing.ts'
import {schoolDate} from '../src/lib/season/calendar.ts'
import {buildFixtureWorkbook,QUARTER} from '../tests/fixtures/pacing-workbook.ts'
import type {SessionUser} from '../src/lib/auth.ts'
if(process.env.DATABASE_URL||process.env.VERCEL||!process.env.LOCAL_PGLITE_DIR)throw Error('Rehearsal sandbox seed: local embedded database only')
const db=await openDb()
try{
 await migrate(db);await ensureSeeded(db)
 const [u]=await db.query("select id from app_users where username='demo.teacher' and is_demo=true")
 const teacher={id:u.id,role:'teacher'} as SessionUser, day=schoolDate(new Date())
 await db.query("update seasons set starts_on=$1::date-30,ends_on=$1::date+120 where status='active'",[day])
 const imported=await db.tx(q=>previewImport(q,teacher,'fictional.xlsx',buildFixtureWorkbook()))
 const applied=await db.tx(q=>applyImport(q,teacher,{importId:imported.id,quarter:{name:'Fictional Quarter 3',...QUARTER},grades:['6th','7th','8th'],rows:{},retire:[]}))
 for(const c of await db.query('select id from classrooms where teacher_id=$1 and active=true order by id',[teacher.id])){
  await db.tx(q=>createPlan(q,teacher,c.id,applied.quarterId)) // bell schedules: the built-in East defaults apply
 }
 console.log(`Fictional rehearsal data ready (quarter ${QUARTER.start} → ${QUARTER.end}; sandbox date ${day}).`)
}finally{await db.close()}
