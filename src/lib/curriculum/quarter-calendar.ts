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
import { plansAgree, type TrackRow } from './grade-tracking.ts'
import { previewQuarterCalendar } from './quarter-calendar-model.ts'

const input=z.object({id:z.uuid(),start:z.iso.date(),end:z.iso.date(),daysOff:z.array(z.iso.date()).max(120),apply:z.boolean(),token:z.string().optional(),
 // Academic Calendar only: the new days off of single class plans (a grade that is off while the others have school), and
 // moving plans that already differed one by one instead of refusing (see below).
 classDaysOff:z.record(z.uuid(),z.array(z.iso.date()).max(400)).optional(),separately:z.boolean().optional(),
 // Academic Calendar only: prepared lessons and Bell Work of a day that becomes Off, not opened and not answered. They count as not
 // prepared here, because the same save takes them back first (day-closure.ts).
 released:z.object({entries:z.array(z.uuid()),sessions:z.array(z.uuid())}).optional()}).strict()

/** Existing imported quarter only. Preview before writing; one transaction, scoped to the owner. */
// The quarter is held like the Academic Calendar holds it: against another calendar change, but not against a class plan that only
// refers to the quarter. That save already holds the classes this one waits for next.
export async function editQuarterCalendar(q:Queryable,u:SessionUser,raw:unknown){
 const p=input.parse(raw),today=schoolDate(new Date()),daysOff=[...new Set(p.daysOff)].sort()
 if(p.start>p.end||Date.parse(p.end)-Date.parse(p.start)>366*86400000)throw Error('Choose a valid quarter of at most one year.')
 if(daysOff.some(d=>d<p.start||d>p.end))throw Error('Every excluded date must be inside the quarter.')
 const [quarter]=await q.query("select id,starts_on::text as start,ends_on::text as end,days_off from curriculum_quarters where id=$1 and owner_id=$2"+(p.apply?' for no key update':''),[p.id,u.id])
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
  const season=(cal?.config?.holidays??[]) as string[],oldExtra=(plan.extra_days_off??[]) as string[]
  const extra=p.classDaysOff?.[plan.id]?[...new Set(p.classDaysOff[plan.id])].sort():null
  if(extra&&JSON.stringify(oldExtra.filter(d=>d<today).sort())!==JSON.stringify(extra.filter(d=>d<today)))throw Error('Past excluded dates cannot be changed.')
  const oldDates=instructionalDates(quarter.start,quarter.end,[...oldOff,...oldExtra,...season])
  const newDates=instructionalDates(p.start,p.end,[...daysOff,...(extra??oldExtra),...season])
  const entries=(await q.query("select *,planned_date::text as planned_date,completed_on::text as completed_on from pacing_entries where classroom_id=$1 order by position",[plan.id])).map(toEntry).map(e=>p.released?.entries.includes(e.id)?{...e,publishedAt:null}:e)
  const preview=previewQuarterCalendar(entries,oldDates,newDates,today)
  if(bell?.ok&&preview.removed.length){
   const [hit]=await q.query("select instructional_date::text as day from bell_sessions where classroom_id=$1 and instructional_date::text in (select jsonb_array_elements_text($2::jsonb)) and id <> all($3::uuid[]) order by 1 limit 1",[plan.id,JSON.stringify(preview.removed),p.released?.sessions??[]])
   if(hit)throw Error('Existing Bell Work on '+hit.day+' prevents removing that date. Set the day Off on the Academic Calendar: Bell Work that has not opened is taken back there.')
  }
  const changes=preview.changes
  const shape:TrackRow[]=entries.map(e=>({id:e.id,itemId:e.itemId,origin:e.origin,kind:e.kind,position:e.position,label:e.label,date:e.plannedDate,status:e.status,published:Boolean(e.publishedAt)}))
  const signature=shape.map(r=>{const ch=changes.find(x=>x.id===r.id);return ch?{...r,date:ch.after}:r})
  results.push({id:String(plan.id),name:String(plan.name),grade:String(plan.grade),version:Number(plan.version),changes,overflow:preview.overflow,capacity:newDates.length,signature,shape,extra})
 }
 // Class plans that match must still match afterwards. Plans that already differ (one period has its own makeup day, for
 // example) are refused by Quarter Setup as before; from the Academic Calendar each moves on its own, because a snow day
 // must not wait until they are reconciled. The caller is told which grades these are.
 const differing:string[]=[]
 for(const grade of new Set(results.map(r=>r.grade))){
  const own=results.filter(r=>r.grade===grade)
  if(own.every(r=>plansAgree(own[0].signature,r.signature)))continue
  if(p.separately&&own.some(r=>!plansAgree(own[0].shape,r.shape))){differing.push(grade);continue}
  throw Error(grade+' grade plans would differ. Reconcile the grade before changing its quarter calendar.')
 }
 const token=createHash('sha256').update(JSON.stringify([p.id,quarter.start,quarter.end,oldOff,p.start,p.end,daysOff,results])).digest('hex')
 if(p.apply){
  if(p.token!==token)throw Error('The calendar or pacing plan changed. Preview again before saving.')
  await q.query('update curriculum_quarters set starts_on=$2,ends_on=$3,days_off=$4::jsonb,updated_at=now() where id=$1',[p.id,p.start,p.end,JSON.stringify(daysOff)])
  for(const r of results){
   for(const ch of r.changes)await q.query('update pacing_entries set planned_date=$2,updated_at=now() where id=$1 and classroom_id=$3',[ch.id,ch.after,r.id])
   await q.query('update pacing_plans set version=version+1,extra_days_off=coalesce($2::jsonb,extra_days_off),updated_at=now() where classroom_id=$1',[r.id,r.extra?JSON.stringify(r.extra):null])
  }
  await audit(q,u.id,'curriculum.quarter-calendar','curriculum-quarter',p.id,{start:p.start,end:p.end,daysOff,periods:results.length})
 }
 return {token,days:instructionalDates(p.start,p.end,daysOff).length,differing,results:results.map(r=>({...r,signature:undefined,shape:undefined,extra:undefined}))}
}
