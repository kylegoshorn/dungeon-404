'use server'
// Curriculum Pacing Calendar: preview, save with the preview's token, undo. Rules live in src/lib/curriculum/pacing-calendar.ts.
import { revalidatePath } from 'next/cache'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { getDb, type Queryable } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import { changePacing, undoPacing, type PacingChange } from '@/lib/curriculum/pacing-calendar'

type Result<T> = { ok: true; data: T } | { ok: false; error: string }
async function run<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>, writes: boolean): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`pacing-calendar:${user.id}`, 90, 1)) return { ok: false, error: 'Too many changes in one minute. Wait a moment.' }
    const data = await (await getDb()).tx(q => fn(q, user))
    if (writes) for (const p of ['/teacher/curriculum/calendar', '/teacher/curriculum/dashboard', '/teacher/pacing', '/teacher/display', '/teacher/cookbook', '/teacher']) revalidatePath(p)
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[pacing calendar action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}
export async function previewPacingAction(change: PacingChange) { return run((q, u) => changePacing(q, u, change), false) }
export async function savePacingAction(change: PacingChange, token: string) { return run((q, u) => changePacing(q, u, change, true, String(token ?? '')), true) }
export async function undoPacingAction(changeId: string) { return run((q, u) => undoPacing(q, u, String(changeId ?? '')), true) }
