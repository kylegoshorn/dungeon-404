'use server'
// Sprint 13 · student management (transfer, deactivate/restore, history, orientation reset). Staff only, scoped.
import { revalidatePath } from 'next/cache'
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError, audit } from '@/lib/game/engine'
import { assertStudents } from '@/lib/access'
import { transferStudents, setStudentsActive, studentHistory } from '@/lib/intake/students'
import { restartOnboarding, moderateCrawlerName } from '@/lib/intake/onboarding'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
async function staff<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`students:${user.id}`, 120, 1)) return { ok: false, error: 'Too many actions in one minute.' }
    const data = await (await getDb()).tx(q => fn(q, user))
    revalidatePath('/teacher', 'layout')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[students action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}
const ids = (v: unknown) => (Array.isArray(v) ? v.map(String).slice(0, 201) : [])

export async function transferStudentsAction(studentIds: string[], classroomId: string) {
  return staff((q, u) => transferStudents(q, u, ids(studentIds), String(classroomId)))
}
export async function setStudentsActiveAction(studentIds: string[], active: boolean, confirm: string) {
  return staff((q, u) => setStudentsActive(q, u, ids(studentIds), active === true, String(confirm ?? '')))
}
export async function studentHistoryAction(studentId: string) {
  return staff((q, u) => studentHistory(q, u, String(studentId)))
}
export async function restartOnboardingAction(studentId: string) {
  return staff(async (q, u) => {
    const [id] = await assertStudents(q, u, [String(studentId)])
    await restartOnboarding(q, id)
    await audit(q, u.id, 'student.onboarding_restart', 'student', id)
  })
}
/** Replace a crawler name: a typed one, or a generated one (optionally letting the student choose once more). */
export async function moderateCrawlerNameAction(studentId: string, input: { name?: string; again?: boolean }) {
  return staff(async (q, u) => {
    const [id] = await assertStudents(q, u, [String(studentId)])
    return moderateCrawlerName(q, u.id, id, { name: typeof input?.name === 'string' ? input.name.slice(0, 60) : '', again: input?.again === true })
  })
}
