'use server'
// The Anarchist's Cookbook (Phase D). Teacher/admin only; every write is previewed or version-checked. Rules: src/lib/cookbook/server.ts.
import { revalidatePath } from 'next/cache'
import { assertRole, rateLimited } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import * as cb from '@/lib/cookbook/server'
import type { ReorderScope } from '@/lib/cookbook/model'
import type { Target } from '@/lib/curriculum/grade-display'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
const KNOWN = /^(Only|Choose|Create|The |These|This |Nothing|No |Lesson|Notes|Each|Keep|Unknown|Write|Reflections|Moved|Invalid|Preview|That |Enter|Backup|A completed|Staff)/

async function run<T>(key: string, fn: (q: Parameters<Parameters<Awaited<ReturnType<typeof getDb>>['tx']>[0]>[0], user: Awaited<ReturnType<typeof assertRole>>) => Promise<T>, write = true): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (write && (await rateLimited(`cookbook:${key}:${user.id}`, 60, 1))) return { ok: false, error: 'Too many changes in one minute. Wait a moment.' }
    const data = await (await getDb()).tx(q => fn(q, user))
    if (write) for (const p of ['/teacher/cookbook', '/teacher/display', '/teacher/pacing', '/teacher/curriculum/dashboard']) revalidatePath(p)
    return { ok: true, data: JSON.parse(JSON.stringify(data)) as T }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    const m = (e as Error).message ?? ''
    if (m === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    if ((e as { issues?: unknown }).issues) return { ok: false, error: 'Check the lesson fields: a title is required and text must be under 6,000 characters.' }
    if (KNOWN.test(m)) return { ok: false, error: m }
    console.error('[cookbook action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

export async function cookbookLessonAction(itemId: string) { return run('read', (q, u) => cb.cookbookLesson(q, u, String(itemId)), false) }
export async function saveNotesAction(key: string, notes: unknown, version: number) { return run('notes', (q, u) => cb.saveNotes(q, u, { key: String(key), notes, version: Number(version) })) }
export async function addReflectionAction(key: string, body: string, taughtOn?: string, classroomId?: string | null) {
  return run('reflect', (q, u) => cb.addReflection(q, u, { key: String(key), body: String(body ?? ''), taughtOn, classroomId: classroomId || null }))
}
export async function saveLessonAction(input: { itemId: string; scope: string; fields: unknown; version: number; targets?: Target[]; quarterChoice?: 'apply' | 'keep' }) {
  return run('lesson', (q, u) => cb.saveLessonScoped(q, u, input))
}
export async function clearQuarterAction(itemId: string) { return run('lesson', (q, u) => cb.clearQuarterVersion(q, u, String(itemId))) }
export async function previewReorderAction(grade: string, scope: ReorderScope, order: string[]) { return run('seq-preview', (q, u) => cb.planReorder(q, u, { grade, scope, order }), false) }
export async function saveReorderAction(grade: string, scope: ReorderScope, order: string[], token: string) { return run('seq', (q, u) => cb.planReorder(q, u, { grade, scope, order }, true, String(token ?? ''))) }
export async function previewUndoAction(changeId: string) { return run('undo-preview', (q, u) => cb.undoReorder(q, u, String(changeId)), false) }
export async function undoReorderAction(changeId: string, token: string) { return run('undo', (q, u) => cb.undoReorder(q, u, String(changeId), true, String(token ?? ''))) }
export async function backupAction() { return run('backup', (q, u) => cb.cookbookBackup(q, u), false) }
export async function sequenceCsvAction(grade: string) { return run('csv', (q, u) => cb.sequenceExport(q, u, String(grade)), false) }
export async function restoreNotesAction(backup: unknown, apply: boolean) { return run('restore', (q, u) => cb.restoreNotes(q, u, backup, Boolean(apply)), Boolean(apply)) }
