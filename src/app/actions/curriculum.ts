'use server'
// Sprint 18 · Curriculum engine actions (import apply/discard, pacing changes, display load and publish).
import { revalidatePath } from 'next/cache'
import { assertRole, type SessionUser } from '@/lib/auth'
import { getDb, type Queryable } from '@/lib/db'
import { z } from 'zod'
import { audit, GameError } from '@/lib/game/engine'
import { applyImport, curriculumReady, discardImport, type ImportDecisions } from '@/lib/curriculum/import'
import { bellReady } from '@/lib/bell-work/server'
import { setSchoolDay } from '@/lib/bell-work/school-day'
import { schoolDate } from '@/lib/season/calendar'
import { createPlan, pacingOp, loadEntryToDisplay, publishEntry, type PacingOpInput } from '@/lib/curriculum/pacing'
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
  const p=z.object({date:z.iso.date(),reason:z.enum(['closure','teacher-absence']),classroomIds:z.array(z.uuid()).min(1).max(40),apply:z.boolean(),versions:z.array(z.object({id:z.uuid(),version:z.number().int().nonnegative()})).max(40).default([])}).strict().parse(raw)
  const ids=[...new Set(p.classroomIds)].sort()
  if(p.apply&&p.versions.length!==ids.length)throw Error('Preview all selected classes before applying.')
  // Lock in the same order used by the grade display actions. No partial saves.
  if(p.apply)for(const id of ids)await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[id])
  const results=[]
  for(const id of ids){
   const r=await pacingOp(q,u,id,{op:'closure',date:p.date},{apply:p.apply,version:p.versions.find(v=>v.id===id)?.version})
   results.push({id,version:r.version,changes:r.preview.changes,warnings:r.preview.warnings,overflow:r.preview.overflow.length})
   if(p.apply)await audit(q,u.id,'pacing.missed-day','classroom',id,{date:p.date,reason:p.reason})
  }
  const bell=await bellReady(q)
  if(p.apply&&p.reason==='closure'&&bell)await setSchoolDay(q,u,ids,p.date,'none')
  return {results,bellSchedule:p.reason==='closure'&&bell}
 },['/teacher','/teacher/pacing','/teacher/curriculum/dashboard','/teacher/display','/teacher/bell-display'])
}
