'use server'
// Classroom Management (Phase B): teachers create, rename, archive and restore their own classes. Nothing is deleted.
import { revalidatePath } from 'next/cache'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { getDb, type Queryable } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import { createClassroom, createFromTemplate, setClassroomActive, updateClassroom } from '@/lib/classroom/manage'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
async function staff<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`classrooms:${user.id}`, 60, 1)) return { ok: false, error: 'Too many changes in one minute.' }
    const data = await (await getDb()).tx(q => fn(q, user))
    for (const p of ['/teacher/classrooms', '/teacher/enrollment', '/teacher']) revalidatePath(p)
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[classrooms action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

export async function newClassroomAction(input: { name: string; grade: string; period: string }) {
  return staff((q, u) => createClassroom(q, u, { name: String(input?.name ?? ''), grade: String(input?.grade ?? ''), period: String(input?.period ?? '') }))
}
export async function templateAction(rows: { grade: string; period: string; name?: string }[]) {
  const clean = (Array.isArray(rows) ? rows : []).slice(0, 12).map(r => ({ grade: String(r?.grade ?? ''), period: String(r?.period ?? ''), name: r?.name ? String(r.name) : undefined }))
  return staff((q, u) => createFromTemplate(q, u, clean))
}
export async function updateClassroomAction(id: string, input: { name?: string; period?: string }) {
  return staff((q, u) => updateClassroom(q, u, String(id), { name: input?.name, period: input?.period }))
}
export async function archiveClassroomAction(id: string, active: boolean) {
  return staff((q, u) => setClassroomActive(q, u, String(id), active === true))
}
