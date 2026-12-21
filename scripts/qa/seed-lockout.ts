/** TCHR-06 / IPAD-18 fixture: one fictional non-demo student with a leading-zero six-digit PIN in demo.teacher's 8th grade class. Local only. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {openDb} from '../../src/lib/db.ts'
import {hashSecret} from '../../src/lib/seed.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL)throw Error('Local fictional fixture only')
const db=await openDb()
try{
 const [cls]=await db.query("select c.id from classrooms c join app_users u on u.id=c.teacher_id where u.username='demo.teacher' and c.campaign_grade='8th' and c.active order by c.period limit 1")
 if(!cls)throw Error('Fictional 8th grade class required')
 const [u]=await db.query("insert into app_users(role,username,display_name,password_hash,is_demo) values('student','rclockout01','Fictional Lockout',$1,false) returning id",[hashSecret('048213')])
 await db.query("insert into students(user_id,classroom_id,real_name,crawler_name) values($1,$2,'Fictional Lockout Student','RcLockout01')",[u.id,cls.id])
 mkdirSync('qa-artifacts/lockout',{recursive:true});writeFileSync('qa-artifacts/lockout/class.txt',String(cls.id))
}finally{await db.close()}
