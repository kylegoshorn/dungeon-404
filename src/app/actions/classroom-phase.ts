'use server'
// Sprint 19 · Classroom phase. Staff-only, one class at a time, audited.
import { revalidatePath } from 'next/cache'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { setPhase } from '@/lib/classroom/phase'
export async function phaseAction(classroomId: string, phase: string) {
  try {
    const user = await assertRole('teacher', 'admin'), db = await getDb()
    const data = await db.tx(q => setPhase(q, user, classroomId, phase))
    revalidatePath('/teacher'); revalidatePath('/teacher/today')
    return { ok: true as const, data }
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? (e.message === 'Not authorized' ? 'Staff sign-in required.' : e.message.slice(0, 300)) : 'Nothing was changed.' }
  }
}
