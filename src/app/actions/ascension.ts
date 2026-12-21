'use server'
import { revalidatePath } from 'next/cache'
import { getDb } from '@/lib/db'
import { assertRole } from '@/lib/auth'
import { allocateOwn, resetForStudent, selectOwnStage } from '@/lib/ascension/server'
import type { Attributes } from '@/lib/ascension/attributes'
import type { EvolutionStage } from '@/lib/ascension/evolution'
function message(e: unknown) {
  const text = e instanceof Error ? e.message : ''
  return /^(Ascension is not available yet|Progress changed|Choose at least|Attribute allocations|Invalid attributes|Invalid request ID|Request ID already|That evolution|Provide a correction|You do not have access)/.test(text) ? text : 'Unable to save. Please reload and try again.'
}
export async function allocateAttributesAction(additions: Attributes, version: number, requestId: string) {
  try { const user = await assertRole('student'), db = await getDb(); const data = await db.tx(q => allocateOwn(q,user,additions,version,requestId)); revalidatePath('/crawler/character'); return {ok:true as const,data} }
  catch(e) { return {ok:false as const,error:message(e)} }
}
export async function selectEvolutionAction(stage: EvolutionStage, version: number, requestId: string) {
  try { const user = await assertRole('student'), db = await getDb(); const data = await db.tx(q => selectOwnStage(q,user,stage,version,requestId)); revalidatePath('/crawler/character'); return {ok:true as const,data} }
  catch(e) { return {ok:false as const,error:message(e)} }
}
export async function resetAttributesAction(studentId: string, reason: string, requestId: string) {
  try { const user = await assertRole('teacher','admin'), db = await getDb(); const data = await db.tx(q => resetForStudent(q,user,studentId,reason,requestId)); revalidatePath('/teacher'); return {ok:true as const,data} }
  catch(e) { return {ok:false as const,error:message(e)} }
}
