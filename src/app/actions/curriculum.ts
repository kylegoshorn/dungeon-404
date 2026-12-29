'use server'
// Sprint 18 · Curriculum engine actions (import apply/discard, pacing changes, display load and publish).
import { revalidatePath } from 'next/cache'
import { assertRole, type SessionUser } from '@/lib/auth'
import { getDb, type Queryable } from '@/lib/db'
import { z } from 'zod'
import { audit, GameError } from '@/lib/game/engine'
import { applyImport, curriculumReady, discardImport, type ImportDecisions } from '@/lib/curriculum/import'
import { bellReady } from '@/lib/bell-work/server'
import { classSchedule, holdPreparedDays, setSchoolDay, takenBackText } from '@/lib/bell-work/school-day'
import { staffClassrooms } from '@/lib/access'
import { schoolDate } from '@/lib/season/calendar'
import { trackRow,rowKey } from '@/lib/curriculum/grade-tracking'
import { createPlan, loadPlan, pacingOp, loadEntryToDisplay, publishEntry, type PacingOpInput } from '@/lib/curriculum/pacing'
import { editQuarterCalendar } from '@/lib/curriculum/quarter-calendar'
import { closedClasses } from '@/lib/calendar/day-settings'
import { saveLinks, type LinkInput } from '@/lib/curriculum/links'
import { reconcilePreview, reconcileApply } from '@/lib/curriculum/reconcile'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
async function run<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>, paths: string[] = []): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin'), db = await getDb()
    if (!(await curriculumReady(db))) return { ok: false, error: 'The curriculum engine needs migration 011_curriculum_engine.sql (pending approval).' }
    const data = await db.tx(q => fn(q, user))
    for (const p of paths) revalidatePath(p)
    return { ok: true, data: JSON.parse(JSON.stringify(data ?? null)) }
  } catch (e) {
    if (e instanceof GameError || e instanceof Error) return { ok: false, error: e.message === 'Not authorized' ? 'Staff sign-in required.' : e.message.slice(0, 400) }
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}
export async function applyImportAction(d: ImportDecisions) { return run((q, u) => applyImport(q, u, d), ['/teacher/curriculum', '/teacher/pacing', '/teacher/lessons']) }
export async function discardImportAction(id: string) { return run((q, u) => discardImport(q, u, id), ['/teacher/curriculum']) }
export async function createPlanAction(classroomId: string, quarterId: string) { return run((q, u) => createPlan(q, u, classroomId, quarterId), ['/teacher/pacing']) }
export async function pacingAction(classroomId: string, op: PacingOpInput, opts: { apply: boolean; version?: number; confirm?: boolean }) {
  return run((q, u) => pacingOp(q, u, classroomId, op, opts), opts.apply ? ['/teacher/pacing', '/teacher/curriculum/dashboard'] : [])
}
export async function loadEntryAction(classroomId: string, entryId: string, mode: 'automatic' | 'customized', version: number) {
  return run((q, u) => loadEntryToDisplay(q, u, classroomId, entryId, mode, version), ['/teacher/lessons', '/teacher/pacing'])
}
export async function publishEntryAction(classroomId: string, entryId: string, version: number, day: string) {
  return run((q, u) => publishEntry(q, u, classroomId, entryId, version, day), ['/teacher/pacing', '/teacher/lessons', '/display/lesson', '/teacher/bell-work'])
}
export async function saveLinksAction(itemId: string, links: LinkInput[]) { return run((q, u) => saveLinks(q, u, itemId, links), ['/teacher/pacing']) }
export async function reconcilePreviewAction(classroomId: string, accept: string[]) { return run((q, u) => reconcilePreview(q, u, classroomId, accept)) }
export async function reconcileApplyAction(classroomId: string, version: number, accept: string[]) {
  return run((q, u) => reconcileApply(q, u, { classroomId, version, accept, confirm: true }), ['/teacher/pacing', '/teacher/curriculum/reconcile', '/teacher/curriculum/dashboard', '/teacher/today'])
}

/** One preview and one atomic transaction for the selected class plans.
 * School closures also set the Bell Work schedule to no school; teacher
 * absences only shift pacing (a substitute may still teach Bell Work).
 */
export async function missedDayAction(raw:unknown){
 return run(async(q,u)=>{
  const p=z.object({date:z.iso.date(),reason:z.enum(['closure','teacher-absence']),grades:z.array(z.enum(['6th','7th','8th'])).min(1).max(3),apply:z.boolean(),versions:z.array(z.object({id:z.uuid(),version:z.number().int().nonnegative()})).max(40).default([]),expectedSchedules:z.array(z.object({id:z.uuid(),config:z.unknown()})).max(40).optional()}).strict().parse(raw)
  const selected=(await staffClassrooms(q,u)).filter(c=>p.grades.includes(c.campaign_grade))
  const ids=selected.map(c=>String(c.id)).sort()
  if(!ids.length||p.grades.some(g=>!selected.some(c=>c.campaign_grade===g)))throw Error('No authorized classroom for a selected grade.')
  if(p.apply&&p.versions.length!==ids.length)throw Error('Preview all selected classes before applying.')
  if(p.apply&&p.reason==='closure'&&(!p.expectedSchedules||p.expectedSchedules.length!==ids.length))throw Error('Preview all schedules again before applying the closure.')
  // Lock in the same order used by the grade display actions. No partial saves.
  const bell=await bellReady(q),closing=p.reason==='closure'
  if(p.apply)if(bell&&closing)await holdPreparedDays(q,ids,[p.date]);else for(const id of ids)await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[id])
  const plans=await Promise.all(ids.map(id=>loadPlan(q,u,id,p.date)))
  if(plans.some(plan=>!plan.plan))throw Error('Every classroom in the selected grades needs a pacing plan first.')
  for(const grade of p.grades){
   const same=plans.filter(plan=>plan.cls.campaign_grade===grade)
   const signatures=same.map(plan=>JSON.stringify(plan.rows!.map(trackRow).map(rowKey)))
   if(new Set(signatures).size!==1)throw Error(grade+' grade plans differ. Review class pacing before shifting the grade.')
  }
  const results=[]
  for(const id of ids){
   const r=await pacingOp(q,u,id,{op:'closure',date:p.date},{apply:p.apply,version:p.versions.find(v=>v.id===id)?.version,absence:!closing})
   results.push({id,grade:String(selected.find(c=>String(c.id)===id)!.campaign_grade),version:r.version,schedule:await classSchedule(q,selected.find(c=>String(c.id)===id)! as never),changes:r.preview.changes,warnings:[...r.preview.warnings,...r.takenBack.map(w=>takenBackText(w))],overflow:r.preview.overflow.length,signature:JSON.stringify(r.preview.entries.map(e=>[e.itemId,e.origin,e.kind,e.position,e.label,e.plannedDate,e.status==='skipped']))})
   if(p.apply)await audit(q,u.id,'pacing.missed-day','classroom',id,{date:p.date,reason:p.reason})
  }
  for(const grade of p.grades)if(new Set(results.filter(r=>r.grade===grade).map(r=>r.signature)).size!==1)throw Error(grade+' grade has protected lessons that prevent a matching shift. Review class pacing first; nothing changed.')
  if(p.apply&&closing&&bell)await setSchoolDay(q,u,ids,p.date,'none',p.expectedSchedules)
  return {results,bellSchedule:closing&&bell}
 },['/teacher','/teacher/pacing','/teacher/curriculum/dashboard','/teacher/display','/teacher/bell-display'])
}

const gradeSchema=z.enum(['6th','7th','8th'])
const versionSchema=z.object({id:z.uuid(),version:z.number().int().nonnegative()})
export async function completeGradeAction(raw:unknown){
 return run(async(q,u)=>{
  const p=z.object({grade:gradeSchema,date:z.iso.date(),versions:z.array(versionSchema).min(1).max(40)}).strict().parse(raw)
  if(p.date>schoolDate(new Date()))throw Error('Future lessons cannot be marked taught.')
  const ids=(await staffClassrooms(q,u)).filter(c=>c.campaign_grade===p.grade).map(c=>String(c.id)).sort()
  if(!ids.length||ids.length!==p.versions.length||ids.some(id=>!p.versions.some(v=>v.id===id)))throw Error('Grade classrooms changed. Refresh the page.')
  for(const id of ids)await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[id])
  const plans=await Promise.all(ids.map(id=>loadPlan(q,u,id,p.date)))
  if(plans.some((p0,i)=>!p0.plan||p0.plan.version!==p.versions.find(v=>v.id===ids[i])?.version))throw Error('Grade pacing changed. Refresh before completing.')
  const rows=plans.map(p0=>p0.rows!.map(trackRow))
  const key=JSON.stringify(rows[0].map(rowKey))
  if(rows.some(r=>JSON.stringify(r.map(rowKey))!==key))throw Error('The grade plans differ. Reconcile them before marking the grade complete.')
  if(!rows[0].some(r=>r.date===p.date&&r.status!=='skipped'))throw Error('No lesson planned for this date.')
  // A class that was off that day (Academic Calendar) did not have the lesson: it is never marked taught along with the others.
  const off=await closedClasses(q,plans.map(p0=>p0.cls) as never,p.date)
  if(rows.every((rs,i)=>off.has(ids[i])||!rs.some(r=>r.date===p.date&&r.status==='planned')))throw Error('The remaining class was off that day. Plan its makeup on the Curriculum Pacing Calendar.')
  for(const [i,rs] of rows.entries()){
   if(off.has(ids[i]))continue
   let version=p.versions.find(v=>v.id===ids[i])!.version
   for(const r of rs.filter(r=>r.date===p.date&&r.status==='planned')){
    const result=await pacingOp(q,u,ids[i],{op:'complete',id:r.id,on:p.date},{apply:true,version})
    version=result.version
   }
  }
  return {grade:p.grade}
 },['/teacher','/teacher/pacing','/teacher/curriculum/dashboard','/teacher/display'])
}

/** Create only missing plans, using a single explicitly selected quarter. */
export async function setupGradePlansAction(raw:unknown){
 return run(async(q,u)=>{
  const p=z.object({grade:gradeSchema,quarterId:z.uuid()}).strict().parse(raw)
  const ids=(await staffClassrooms(q,u)).filter(c=>c.campaign_grade===p.grade).map(c=>String(c.id)).sort()
  if(!ids.length)throw Error('No authorized classroom for this grade.')
  for(const id of ids)await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[id])
  const plans=await Promise.all(ids.map(id=>loadPlan(q,u,id)))
  if(plans.some(x=>x.plan&&String(x.plan.quarter_id)!==p.quarterId))throw Error('Existing plans belong to another quarter. Review them before creating new plans.')
  let created=0
  for(const [i,x] of plans.entries())if(!x.plan){await createPlan(q,u,ids[i],p.quarterId);created++}
  return {created}
 },['/teacher','/teacher/pacing','/teacher/curriculum/dashboard','/teacher/display'])
}

/** Grade-wide pacing changes reuse the existing preview engine and preserve history.
 * All authorized periods are resolved server-side; differing plans fail closed. */
export async function gradePacingAction(raw:unknown){
 return run(async(q,u)=>{
  const p=z.object({grade:gradeSchema,key:z.string().max(1500),kind:z.enum(['repeat','postpone','skip','makeup','review','flex']),apply:z.boolean(),versions:z.array(versionSchema).max(40).default([])}).strict().parse(raw)
  const ids=(await staffClassrooms(q,u)).filter(c=>c.campaign_grade===p.grade).map(c=>String(c.id)).sort()
  if(!ids.length)throw Error('No authorized grade.')
  if(p.apply){
   if(ids.length!==p.versions.length||ids.some(id=>!p.versions.some(v=>v.id===id)))throw Error('Grade changed. Preview again.')
   for(const id of ids)await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[id])
  }
  const plans=await Promise.all(ids.map(id=>loadPlan(q,u,id)))
  if(plans.some(x=>!x.plan))throw Error('Set up all grade plans first.')
  const rows=plans.map(x=>x.rows!.map(trackRow))
  const signature=JSON.stringify(rows[0].map(rowKey))
  if(rows.some(rs=>JSON.stringify(rs.map(rowKey))!==signature))throw Error('Grade plans differ. Review the plan setup first.')
  const results=[]
  for(const [i,rs] of rows.entries()){
   const row=rs.find(r=>rowKey(r)===p.key)
   if(!row)throw Error('Lesson changed. Preview again.')
   const op:PacingOpInput=p.kind==='makeup'||p.kind==='review'||p.kind==='flex'?{op:'insert',afterId:row.id,kind:p.kind,label:''}:{op:p.kind,id:row.id}
   const r=await pacingOp(q,u,ids[i],op,{apply:p.apply,version:p.versions.find(v=>v.id===ids[i])?.version,confirm:p.kind==='skip'})
   results.push({id:ids[i],version:r.version,changes:r.preview.changes,warnings:r.preview.warnings,overflow:r.preview.overflow.length,signature:JSON.stringify(r.preview.entries.map(e=>[e.itemId,e.origin,e.kind,e.position,e.label,e.plannedDate,e.status==='skipped']))})
  }
  if(new Set(results.map(r=>r.signature)).size!==1)throw Error('Protected records would make the grade plans differ. Nothing changed.')
  return {results}
 },['/teacher','/teacher/pacing','/teacher/curriculum/dashboard','/teacher/display'])
}

export async function quarterCalendarAction(raw:unknown){return run((q,u)=>editQuarterCalendar(q,u,raw),['/teacher/curriculum/quarter-setup','/teacher/curriculum/dashboard','/teacher/pacing','/teacher/display','/teacher/bell-display'])}
