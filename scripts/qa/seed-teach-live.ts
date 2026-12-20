/** Add fictional seats to the local Morning Setup fixture only. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {openDb} from '../../src/lib/db.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL)throw Error('Local fictional fixture only')
const db=await openDb()
try{
 const classes=await db.query("select distinct on (c.campaign_grade) c.id,c.campaign_grade from classrooms c join app_users u on u.id=c.teacher_id where u.username='demo.teacher' and c.campaign_grade in ('6th','8th') and c.active order by c.campaign_grade,c.id")
 for(const c of classes){
 const students=await db.query('select user_id from students where classroom_id=$1 order by user_id limit 3',[c.id])
 if(students.length<2)throw Error('Fictional roster required')
 const cells=Array(32).fill(null);students.forEach((s,i)=>{cells[i]=s.user_id})
 await db.query('insert into seating_charts(classroom_id,row_count,col_count,cells) values($1,4,8,$2::jsonb) on conflict(classroom_id) do update set cells=excluded.cells,version=seating_charts.version+1',[c.id,JSON.stringify(cells)])
 mkdirSync('qa-artifacts/teach-live',{recursive:true});writeFileSync(`qa-artifacts/teach-live/class-${c.campaign_grade}.txt`,String(c.id))
 }
 console.log('Prepared fictional seats.')
}finally{await db.close()}
