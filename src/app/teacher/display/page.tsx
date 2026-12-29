import Link from 'next/link'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms} from '@/lib/access'
import {schoolDate,calendarState,validateCalendar} from '@/lib/season/calendar'
import {curriculumReady} from '@/lib/curriculum/import'
import {bellReady} from '@/lib/bell-work/server'
import {gradeItems,gradeClasses,plannedToday} from '@/lib/curriculum/grade-display'
import {dayLabels,defaultDay,fieldsOf,type EditableContent} from '@/lib/curriculum/lesson-edit-model'
import {DisplayCenter} from './center'
import {cookbookReady} from '@/lib/cookbook/server'
import {classSchedule,bellPreview} from '@/lib/bell-work/school-day'
import {SchoolDay,type DayClass} from '../bell-display/school-day'
import {loadPlan} from '@/lib/curriculum/pacing'
import {trackRow,type TrackClass} from '@/lib/curriculum/grade-tracking'
import {CurriculumTracking} from '../curriculum/dashboard/tracking'
import {pacingCalendar} from '@/lib/curriculum/pacing-calendar'
import {closedClasses} from '@/lib/calendar/day-settings'
import '@/components/mission-timer.css'
import '../curriculum/curriculum.css'
export const dynamic='force-dynamic'
export const metadata={title:'Display Control Center'}
export default async function Page(){
 const user=await requireStaff(),db=await getDb(),today=schoolDate(new Date()),classes=await staffClassrooms(db,user)
 if(!await curriculumReady(db)||!await bellReady(db))return <p className="notice">Curriculum and Bell Work migrations are required.</p>
 // Classes the Academic Calendar closes today: a whole grade has no instruction; one class alone is left out of the grade's setup.
 const off=await closedClasses(db,classes as never,today)
 const groups=await Promise.all(['6th','7th','8th'].filter(g=>classes.some(c=>c.campaign_grade===g)).map(async grade=>{
   const [items,periods]=await Promise.all([gradeItems(db,user.id,grade),gradeClasses(db,user,grade,today)])
   const labels=dayLabels(items)
   // Cookbook (migration 102): this quarter's lesson versions and the teacher's private notes, when installed.
   const cb=await cookbookReady(db)
   const quarterRows=cb&&periods[0]?await db.query<{item_id:string;content:EditableContent;version:number}>('select ql.item_id::text,ql.content,ql.version from cookbook_quarter_lessons ql join pacing_plans p on p.quarter_id=ql.quarter_id where p.classroom_id=$1',[periods[0].id]):[]
   const qv=new Map(quarterRows.map(r=>[r.item_id,r]))
   const noteRows=cb?await db.query<{key:string;notes:Record<string,string>;version:number}>('select curriculum_key as key,notes,version from cookbook_notes where owner_id=$1 and grade=$2',[user.id,grade]):[]
   const nv=new Map(noteRows.map(r=>[r.key,r]))
   const options=items.map(i=>{const qc=qv.get(i.id),content=(qc?.content??i.content) as unknown as EditableContent
     return {id:i.id,key:i.key,version:i.version,label:labels.get(i.key)!,fields:fieldsOf(content),openingMode:i.content.openingMode,gradingGuidance:String(content.gradingGuidance??''),resources:String(content.resources??''),
       quarterVersion:qc?Number(qc.version):null,notes:nv.get(i.key)?.notes??null,notesVersion:Number(nv.get(i.key)?.version??0)}})
   const locks=await Promise.all(periods.map(async p=>{
     const [r]=await db.query("select version,published_source->'body'->>'dailyLockDate' as day from classroom_lessons where classroom_id=$1",[p.id])
     return {locked:p.sessionToday||r?.day===today,version:Number(r?.version??0),off:off.has(p.id)}
   }))
   const locked=locks.some(x=>x.locked)
   // Prefer today's actual pacing assignment; remembered lesson is a fallback only when no plan is scheduled.
   const [prior]=await db.query<{item_id:string;day:string}>("select metadata->>'itemId' as item_id, metadata->>'day' as day from audit_log where actor_id=$1 and action='curriculum.lock-grade' and entity_type='grade' and entity_id=$2 and metadata->>'day'<$3 and coalesce(metadata->>'itemId','')<>'' order by metadata->>'day' desc limit 1",[user.id,grade,today])
   const last=options.find(o=>o.id===prior?.item_id)
   // The grade's lesson comes from the classes that follow the grade today: not from a class with its own makeup or its own plan.
   const together=periods.filter(p=>!p.makeup&&!p.apart&&!off.has(p.id)),lead=together.length?together:periods.filter(p=>!p.makeup).length?periods.filter(p=>!p.makeup):periods
   const plannedKeys=lead.map(p=>p.plannedKey).filter((x):x is string=>!!x)
   // Lessons before today that still wait for a decision. Nothing is prepared or skipped for them on its own.
   const {board}=await pacingCalendar(db,user,{grade},today),name=(id:string)=>{const r=board!.rows.find(x=>x.id===id)!;return r.number!=null?`Lesson ${r.number}`:r.title}
   const waiting=board?[...board.classes.flatMap(c=>{const n=c.needs.filter(n=>(!n.date||n.date<today)&&!(n.makeup?.open&&n.makeup.day>=today));return n.length?[c.label+' still needs '+n.map(x=>name(x.row)).join(', ')]:[]}),...(board.unmarked.length?[board.unmarked.map(name).join(', ')+(board.unmarked.length===1?' is':' are')+' not marked taught']:[])]:[]
   const selected=locked ? (lead.find(p=>p.publishedToday)??periods.find(p=>p.publishedToday))?.publishedKey??last?.key??null : plannedKeys.length?defaultDay(items,today,null,plannedKeys):last?.key??defaultDay(items,today,null,[])
   const [calendar]=await db.query("select c.config from season_calendars c join seasons s on s.id=c.season_id and s.status='active' where c.grade=$1",[grade])
   let instructionalWeek:number|null=null;try{if(calendar?.config)instructionalWeek=calendarState(validateCalendar(calendar.config),new Date()).week||null}catch{}
   const room=lead.map(p=>p.plannedKey?null:p.plannedLabel).find(Boolean)??null
   return {grade,waiting,plan:await plannedToday(db,periods.map(p=>p.id),today),plannedRoom:plannedKeys.length?null:room,options,instructionalWeek,lastLesson:last?{label:last.label,date:prior.day}:null,selected:options.find(x=>x.key===selected)?.id??options[0]?.id??'',locked,partial:locked&&!locks.every(x=>x.locked||x.off),periods:periods.map((p,i)=>({id:p.id,label:p.label,version:locks[i].version,off:locks[i].off&&!locks.every(x=>x.off),title:p.publishedToday?p.publishedTitle:null,makeup:p.makeup,apart:p.apart&&!p.makeup,own:p.makeup||p.apart?p.plannedLabel:null,room:p.apart&&!p.plannedKey,waits:p.waits}))}
 }))
 const schedules:DayClass[]=await Promise.all(classes.map(async c=>{
  const [cal]=await db.query("select c.config from season_calendars c join seasons s on s.id=c.season_id and s.status='active' where c.grade=$1",[c.campaign_grade])
  const sessions=await db.query("select instructional_date::text as d from bell_sessions where classroom_id=$1 and instructional_date >= $2::date - 7",[c.id,today])
  const [quarter]=await db.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1',[c.id])
  return {id:String(c.id),label:String(c.name),config:await classSchedule(db,c as never),holidays:[...new Set<string>([...(cal?.config?.holidays??[]),...(quarter?.days_off??[])])],sessions:sessions.map(s=>String(s.d).slice(0,10))}
 }))
 const noInstruction=(c:DayClass)=>{if(!c.config)return false;const preview=bellPreview(c.config,today,c.holidays);return !preview.ok&&preview.reason==='No instruction scheduled on this date'}
 const configured=schedules.filter(c=>c.config),allClosed=configured.length>0&&configured.every(noInstruction)
 const preparedGroups=groups.map(g=>{const own=schedules.filter(c=>g.periods.some(p=>p.id===c.id)),withSchedules=own.filter(c=>c.config);return {...g,noInstruction:own.length>0&&own.every(c=>off.has(c.id))||(withSchedules.length?withSchedules.every(noInstruction):allClosed||own.some(c=>c.holidays.includes(today)))}})
 const [quarter]=await db.query("select name from curriculum_quarters where owner_id=$1 and starts_on<=$2 and ends_on>=$2 order by starts_on desc limit 1",[user.id,today])
 const plans=await Promise.all(classes.map(c=>loadPlan(db,user,c.id,today)))
 const tracking:TrackClass[]=plans.map(p=>{
  const rows=p.rows??[],live=rows.filter(r=>r.status!=='skipped'),used=new Set(live.map(r=>r.planned_date).filter(Boolean))
  return {id:String(p.cls.id),label:String(p.cls.name),grade:String(p.cls.campaign_grade),planned:!!p.plan,version:Number(p.plan?.version??0),rows:rows.map(trackRow),flex:p.calendar?.dates.filter(d=>d>=today&&!used.has(d)).length??0,overflow:live.filter(r=>r.status==='planned'&&!r.planned_date).length}
 })
 const quarters=await db.query("select id,name,starts_on::text as starts_on,ends_on::text as ends_on from curriculum_quarters where owner_id=$1 order by created_at desc",[user.id])
 const dateLabel=new Date(today+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
 return <div className="stack"><h1>Morning Setup</h1><p className="muted">{dateLabel} · {quarter?.name??'Quarter not configured'} · Prepare each grade once.</p><div className="row wrap"><Link className="btn ghost" href="/teacher/curriculum/dashboard">Curriculum checklist / mark taught</Link><Link className="btn ghost" href="/teacher/curriculum/quarter-setup">Quarter Setup</Link></div><SchoolDay classes={JSON.parse(JSON.stringify(schedules))} today={today}/><details className="panel curriculum pacing curriculum-home"><summary>Curriculum progress and pacing controls</summary>{tracking.length?<CurriculumTracking key={today} classes={JSON.parse(JSON.stringify(tracking))} quarters={JSON.parse(JSON.stringify(quarters))} day={today} today={today}/>:<p className="notice">No authorized grades have been assigned.</p>}</details><DisplayCenter key={today} today={today} storageKey={'d404.projector.v1:'+user.id} groups={JSON.parse(JSON.stringify(preparedGroups))} cookbook={await cookbookReady(db)}/></div>
}
