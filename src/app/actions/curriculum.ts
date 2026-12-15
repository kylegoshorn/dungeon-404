'use server'
// Sprint 18 · Curriculum engine actions (import apply/discard).
import { revalidatePath } from 'next/cache'
import { assertRole, type SessionUser } from '@/lib/auth'
import { getDb, type Queryable } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import { applyImport, curriculumReady, discardImport, type ImportDecisions } from '@/lib/curriculum/import'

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
