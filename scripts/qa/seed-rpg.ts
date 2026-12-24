/** Fictional students, loot, a song and a second class period for scripts/qa/rpg-experience-browser.mjs. Local only; runs after
 *  seed-morning-fixtures.ts and seed-teach-live.ts. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {openDb} from '../../src/lib/db.ts'
import {schoolDate} from '../../src/lib/season/calendar.ts'
import {awardXp,grantBox} from '../../src/lib/game/engine.ts'
import {createSong} from '../../src/lib/broadcast.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL)throw Error('Local fictional fixture only')
const db=await openDb()
try{
 const [teacher]=await db.query<{id:string}>("select id from app_users where username='demo.teacher'"),[season]=await db.query<{id:string}>("select id from seasons where status='active'")
 const rows=await db.query<{id:string;classroom_id:string}>("select s.user_id as id,s.classroom_id from students s join classrooms c on c.id=s.classroom_id where c.teacher_id=$1 and c.campaign_grade='8th' order by s.user_id",[teacher.id])
 // hero: high level, with a race from before the quarter lock existed. rookie: a brand-new Level 1 student with no race.
 const hero=rows[0],rookie=rows.at(-1)!
 await db.query("update students set race_id='race-robot',prefs=prefs-'raceLock' where user_id=$1",[hero.id])
 await db.query("update students set race_id=null,class_id=null,xp=0,lifetime_xp=0,level=1,prefs=prefs-'raceLock' where user_id=$1",[rookie.id])
 await db.query("delete from ascension_progress where student_id=$1",[rookie.id])
 for(let i=0;i<8;i++)await db.tx(q=>awardXp(q,{studentId:hero.id,delta:500,reason:'Fictional head start',actorId:teacher.id,requestId:crypto.randomUUID()}))
 const [box]=await db.query<{id:string}>("select id from content where kind='box' order by id limit 1")
 for(let i=0;i<4;i++)await db.tx(q=>grantBox(q,hero.id,box.id,'Fictional box '+(i+1),'qa-rpg:'+i))
 await db.tx(q=>createSong(q,teacher.id,{songTitle:'Fictional Song',artist:'The Placeholders',releaseYear:null,videoUrl:null,weekNumber:null} as never,'open'))
 // A second fictional period for Grades 7 and 8, with students of its own.
 for(const [grade,period] of [['8th','2'],['7th','4']]){
  const [c]=await db.query<{id:string}>("insert into classrooms(name,grade,campaign_grade,period,teacher_id) values($1,$2,$2,$3,$4) returning id",[`${grade} Grade · Period ${period}`,grade,period,teacher.id])
  for(const n of ['One','Two','Three']){const [u]=await db.query<{id:string}>("insert into app_users(role,username,display_name) values('student',$1,$1) returning id",[`Fictional${grade}${n}`]);await db.query('insert into students(user_id,classroom_id,real_name,crawler_name) values($1,$2,$3,$4)',[u.id,c.id,`Fictional Student ${grade} ${n}`,`Fictional${grade}${n}`])}
 }
 // Bell Work today in every other 7th and 8th grade class, so one export covers several periods.
 const others=await db.query<{id:string;campaign_grade:string}>("select id,campaign_grade from classrooms c where teacher_id=$1 and active and campaign_grade in ('7th','8th') and not exists(select 1 from bell_sessions s where s.classroom_id=c.id and s.instructional_date=$2)",[teacher.id,schoolDate(new Date())])
 for(const c of others){
  const [s]=await db.query<{id:string}>("insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,now()-interval '15 minutes',now()+interval '15 minutes',now()+interval '45 minutes',$5) returning id",[c.id,season.id,schoolDate(new Date()),JSON.stringify({title:'Fictional live lesson',body:{bellWork:'Fictional live question'}}),teacher.id])
  await db.query("insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,user_id,classroom_id,now()+interval '15 minutes',now()+interval '45 minutes' from students where classroom_id=$2",[s.id,c.id])
 }
 mkdirSync('qa-artifacts',{recursive:true});writeFileSync('qa-artifacts/rpg.json',JSON.stringify({hero:hero.id,rookie:rookie.id,names:(await db.query<{real_name:string}>('select real_name from students')).map(r=>r.real_name)}))
 console.log('Prepared the RPG fixture.')
}finally{await db.close()}
