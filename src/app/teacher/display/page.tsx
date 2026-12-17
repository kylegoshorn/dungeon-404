import Link from 'next/link'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms} from '@/lib/access'
import {schoolDate} from '@/lib/season/calendar'
import {curriculumReady} from '@/lib/curriculum/import'
import {bellReady} from '@/lib/bell-work/server'
import {gradeItems,gradeClasses} from '@/lib/curriculum/grade-display'
import {dayLabels,defaultDay,fieldsOf,type EditableContent} from '@/lib/curriculum/lesson-edit-model'
import {DisplayCenter} from './center'
import {classSchedule,bellPreview} from '@/lib/bell-work/school-day'
import {SchoolDay,type DayClass} from '../bell-display/school-day'
import '@/components/mission-timer.css'
export const dynamic='force-dynamic'
export const metadata={title:'Display Control Center'}
export default async function Page(){
 const user=await requireStaff(),db=await getDb(),today=schoolDate(new Date()),classes=await staffClassrooms(db,user)
 if(!await curriculumReady(db)||!await bellReady(db))return <p className="notice">Curriculum and Bell Work migrations are required.</p>
 const groups=await Promise.all(['6th','7th','8th'].filter(g=>classes.some(c=>c.campaign_grade===g)).map(async grade=>{
   const [items,periods]=await Promise.all([gradeItems(db,user.id,grade),gradeClasses(db,user,grade,today)])
   const labels=dayLabels(items)
   const options=items.map(i=>({id:i.id,key:i.key,version:i.version,label:labels.get(i.key)!,fields:fieldsOf(i.content as unknown as EditableContent),openingMode:i.content.openingMode}))
   const locks=await Promise.all(periods.map(async p=>{
     const [r]=await db.query("select published_source->'body'->>'dailyLockDate' as day from classroom_lessons where classroom_id=$1",[p.id])
     return p.sessionToday||r?.day===today
   }))
   const locked=locks.some(Boolean)
   // Prefer today's actual pacing assignment; remembered lesson is a fallback only when no plan is scheduled.
   const [prior]=await db.query<{item_id:string;day:string}>("select metadata->>'itemId' as item_id, metadata->>'day' as day from audit_log where actor_id=$1 and action='curriculum.lock-grade' and entity_type='grade' and entity_id=$2 and metadata->>'day'<$3 and coalesce(metadata->>'itemId','')<>'' order by metadata->>'day' desc limit 1",[user.id,grade,today])
   const last=options.find(o=>o.id===prior?.item_id)
   const plannedKeys=periods.map(p=>p.plannedKey).filter((x):x is string=>!!x)
   const selected=locked ? periods.find(p=>p.publishedToday)?.publishedKey??last?.key??null : plannedKeys.length?defaultDay(items,today,null,plannedKeys):last?.key??defaultDay(items,today,null,[])
   return {grade,options,lastLesson:last?{label:last.label,date:prior.day}:null,selected:options.find(x=>x.key===selected)?.id??options[0]?.id??'',locked,partial:locked&&!locks.every(Boolean),periods:periods.map(p=>({id:p.id,label:p.label,title:p.publishedToday?p.publishedTitle:null}))}
 }))
 const schedules:DayClass[]=await Promise.all(classes.map(async c=>{
  const [cal]=await db.query("select c.config from season_calendars c join seasons s on s.id=c.season_id and s.status='active' where c.grade=$1",[c.campaign_grade])
  const sessions=await db.query("select instructional_date::text as d from bell_sessions where classroom_id=$1 and instructional_date >= $2::date - 7",[c.id,today])
  const [quarter]=await db.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1',[c.id])
  return {id:String(c.id),label:String(c.name),config:await classSchedule(db,c as never),holidays:[...new Set<string>([...(cal?.config?.holidays??[]),...(quarter?.days_off??[])])],sessions:sessions.map(s=>String(s.d).slice(0,10))}
 }))
 return <div className="stack"><h1>Display Control Center</h1><p className="muted">Prepare each grade once. Change the projector manually, independent of class schedules.</p><div className="row wrap"><Link className="btn ghost" href="/teacher/curriculum/dashboard">Curriculum checklist / mark taught</Link><Link className="btn ghost" href="/teacher/curriculum/quarter-setup">Quarter Setup</Link></div><SchoolDay classes={JSON.parse(JSON.stringify(schedules))} today={today}/><DisplayCenter key={today} today={today} storageKey={'d404.projector.v1:'+user.id} groups={JSON.parse(JSON.stringify(groups))}/></div>
}
