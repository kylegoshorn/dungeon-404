'use server'
// Sprint 18 · Mission Timer actions. Staff-only; every change is versioned and audited.
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { timerOp } from '@/lib/classroom/timer'
import type { TimerOp } from '@/lib/classroom/timer-model'
export async function timerAction(classroomId: string, op: TimerOp, version?: number) {
  try {
    const user = await assertRole('teacher', 'admin'), db = await getDb()
    const data = await db.tx(q => timerOp(q, user, classroomId, op, version))
    return { ok: true as const, data }
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? (e.message === 'Not authorized' ? 'Staff sign-in required.' : e.message.slice(0, 300)) : 'Nothing was changed.' }
  }
}
