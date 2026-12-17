import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { staffClassrooms } from '../access.ts'
import { audit } from '../game/engine.ts'
import { calendarReady } from '../season/server.ts'
import { schoolDate } from '../season/calendar.ts'
import { instructionalDates } from './workbook.ts'
import { toEntry } from './pacing.ts'
import { previewQuarterCalendar } from './quarter-calendar-model.ts'

const input=z.object({id:z.uuid(),start:z.iso.date(),end:z.iso.date(),daysOff:z.array(z.iso.date()).max(120),apply:z.boolean(),token:z.string().optional()}).strict()

/** Existing imported quarter only. Preview before writing; one transaction, scoped to the owner. */
export async function editQuarterCalendar(q:Queryable,u:SessionUser,raw:unknown){
 const p=input.parse(raw),today=schoolDate(new Date()),daysOff=[...new Set(p.daysOff)].sort()
 if(p.start>p.end||Date.parse(p.end)-Date.parse(p.start)>366*86400000)throw Error('Choose a valid quarter of at most one year.')
 if(daysOff.some(d=>d<p.start||d>p.end))throw Error('Every excluded date must be inside the quarter.')
 const [quarter]=await q.query("select id,starts_on::text as start,ends_on::text as end,days_off from curriculum_quarters where id=$1 and owner_id=$2"+(p.apply?' for update':''),[p.id,u.id])
 if(!quarter)throw Error('Quarter not found.')
 if(quarter.end<today||p.end<today)throw Error('Archived quarters cannot be edited.')
 if(quarter.start<today&&p.start!==quarter.start||quarter.start>=today&&p.start<today)throw Error('The start date cannot be moved into or out of teaching history.')
 const oldOff=(quarter.days_off??[]) as string[]
 if(JSON.stringify(oldOff.filter(d=>d<today).sort())!==JSON.stringify(daysOff.filter(d=>d<today)))throw Error('Past excluded dates cannot be changed.')
 const owned=await staffClassrooms(q,u)
 const plans=await q.query("select p.classroom_id::text as id,p.version,p.extra_days_off,c.name,c.campaign_grade as grade from pacing_plans p join classrooms c on c.id=p.classroom_id where p.quarter_id=$1 order by p.classroom_id",[p.id])
 if(!plans.length)throw Error('Set up the imported quarter’s grade plans before editing its calendar.')
 if(plans.some(r=>!owned.some(c=>String(c.id)===String(r.id))))throw Error('A quarter plan is outside your authorized classrooms.')
 if(p.apply)for(const r of plans)await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[r.id])
 const current=await q.query("select classroom_id::text as id,version from pacing_plans where quarter_id=$1 order by classroom_id",[p.id])
 if(JSON.stringify(current.map(r=>[r.id,r.version]))!==JSON.stringify(plans.map(r=>[r.id,r.version])))throw Error('Class plans changed. Preview again.')
 const seasonCalendar=await calendarReady(q)
 const [bell]=await q.query("select to_regclass('public.bell_sessions') is not null as ok")
 const results=[]
 for(const plan of plans){
  const [cal]=seasonCalendar?await q.query("select sc.config from season_calendars sc join seasons s on s.id=sc.season_id where s.status='active' and sc.grade=$1",[plan.grade]):[]
  const other=[...(plan.extra_days_off??[]),...(cal?.config?.holidays??[])]
  const oldDates=instructionalDates(quarter.start,quarter.end,[...oldOff,...other])
  const newDates=instructionalDates(p.start,p.end,[...daysOff,...other])
  const entries=(await q.query("select *,planned_date::text as planned_date,completed_on::text as completed_on from pacing_entries where classroom_id=$1 order by position",[plan.id])).map(toEntry)
  const preview=previewQuarterCalendar(entries,oldDates,newDates,today)
  if(bell?.ok&&preview.removed.length){
   const [hit]=await q.query("select instructional_date::text as day from bell_sessions where classroom_id=$1 and instructional_date::text in (select jsonb_array_elements_text($2::jsonb)) limit 1",[plan.id,JSON.stringify(preview.removed)])
   if(hit)throw Error('Existing Bell Work on '+hit.day+' prevents removing that date.')
  }
  const changes=preview.changes
  const signature=JSON.stringify(entries.map(e=>[e.itemId,e.kind,e.origin,e.position,e.label,changes.find(ch=>ch.id===e.id)?.after??(changes.some(ch=>ch.id===e.id)?null:e.plannedDate),e.status==='skipped']))
  results.push({id:String(plan.id),name:String(plan.name),grade:String(plan.grade),version:Number(plan.version),changes,overflow:preview.overflow,capacity:newDates.length,signature})
 }
 for(const grade of new Set(results.map(r=>r.grade)))if(new Set(results.filter(r=>r.grade===grade).map(r=>r.signature)).size>1)throw Error(grade+' grade plans would differ. Reconcile the grade before changing its quarter calendar.')
 const token=createHash('sha256').update(JSON.stringify([p.id,quarter.start,quarter.end,oldOff,p.start,p.end,daysOff,results])).digest('hex')
 if(p.apply){
  if(p.token!==token)throw Error('The calendar or pacing plan changed. Preview again before saving.')
  await q.query('update curriculum_quarters set starts_on=$2,ends_on=$3,days_off=$4::jsonb,updated_at=now() where id=$1',[p.id,p.start,p.end,JSON.stringify(daysOff)])
  for(const r of results){
   for(const ch of r.changes)await q.query('update pacing_entries set planned_date=$2,updated_at=now() where id=$1 and classroom_id=$3',[ch.id,ch.after,r.id])
   await q.query('update pacing_plans set version=version+1,updated_at=now() where classroom_id=$1',[r.id])
  }
  await audit(q,u.id,'curriculum.quarter-calendar','curriculum-quarter',p.id,{start:p.start,end:p.end,daysOff,periods:results.length})
 }
 return {token,days:instructionalDates(p.start,p.end,daysOff).length,results:results.map(({signature,...r})=>r)}
}
