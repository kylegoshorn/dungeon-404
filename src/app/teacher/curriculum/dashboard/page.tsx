import Link from 'next/link'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms} from '@/lib/access'
import {curriculumReady} from '@/lib/curriculum/import'
import {loadPlan} from '@/lib/curriculum/pacing'
import {schoolDate,validDate} from '@/lib/season/calendar'
import {trackRow,type TrackClass} from '@/lib/curriculum/grade-tracking'
import {CurriculumTracking} from './tracking'
import '../curriculum.css'

export const dynamic='force-dynamic'
export const metadata={title:'Curriculum Command Center'}
const fmt=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'})
export default async function Page({searchParams}:{searchParams:Promise<{d?:string}>}){
 const user=await requireStaff(),db=await getDb(),sp=await searchParams
 if(!(await curriculumReady(db)))return <div className="stack"><h1>Curriculum Command Center</h1><p className="notice warn">Curriculum setup is unavailable.</p></div>
 const today=schoolDate(new Date()),day=sp.d&&validDate(sp.d)?sp.d:today
 const classes=await staffClassrooms(db,user)
 const plans=await Promise.all(classes.map(c=>loadPlan(db,user,c.id,day)))
 const tracking:TrackClass[]=plans.map(p=>{
  const rows=p.rows??[],live=rows.filter(r=>r.status!=='skipped'),used=new Set(live.map(r=>r.planned_date).filter(Boolean))
  return {id:String(p.cls.id),label:String(p.cls.name),grade:String(p.cls.campaign_grade),planned:!!p.plan,version:Number(p.plan?.version??0),rows:rows.map(trackRow),flex:p.calendar?.dates.filter(d=>d>=day&&!used.has(d)).length??0,overflow:live.filter(r=>r.status==='planned'&&!r.planned_date).length}
 })
 const quarters=await db.query("select id,name,starts_on::text as starts_on,ends_on::text as ends_on from curriculum_quarters where owner_id=$1 order by created_at desc",[user.id])
 return <div className="stack curriculum pacing curriculum-home">
  <header className="curriculum-home-header stack"><div className="kicker">THE OASIS · DUNGEON 404</div><h1>Curriculum Command Center</h1><p className="muted">One curriculum per grade · {fmt(day)}</p><div className="row wrap"><form className="row" action="/teacher/curriculum/dashboard"><label>Date<input type="date" name="d" defaultValue={day}/></label><button className="btn ghost">View</button></form>{day!==today&&<Link className="btn ghost" href="/teacher/curriculum/dashboard">Today</Link>}<Link className="btn primary" href="/teacher/curriculum/quarter-setup">Quarter Setup</Link><Link className="btn ghost" href="/teacher/curriculum">Import / update pacing guide</Link><Link className="btn ghost" href="/teacher/display">Prepare today's display</Link></div></header>
  {!tracking.length?<p className="notice">No authorized grades have been assigned.</p>:<CurriculumTracking key={day} classes={JSON.parse(JSON.stringify(tracking))} quarters={JSON.parse(JSON.stringify(quarters))} day={day} today={today}/>}
 </div>
}
