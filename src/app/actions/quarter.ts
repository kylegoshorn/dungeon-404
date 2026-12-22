'use server'
// Sprint 13 · Quarterly Setup Wizard actions. Administrator, or the only teacher with active classes (rule enforced in the
// library: src/lib/season/authority.ts). Drafts and previews never change season data.
import { revalidatePath } from 'next/cache'
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import { saveQuarterDraft, previewQuarter, activateQuarter, cancelQuarterDraft } from '@/lib/intake/quarter'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }

async function admin<T>(bucket: string, max: number, fn: (q: Queryable, user: SessionUser) => Promise<T>, revalidate = false): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`${bucket}:${user.id}`, max, 1)) return { ok: false, error: 'Too many requests in one minute.' }
    const db = await getDb()
    const [ready] = await db.query<{ ok: boolean }>(`select to_regclass('public.quarter_plans') is not null as ok`)
    if (!ready?.ok) return { ok: false, error: 'The Quarterly Setup Wizard needs migration 060 (pending review).' }
    const data = await db.tx(q => fn(q, user))
    // Drafts and previews change no season data; revalidating would remount the open wizard.
    if (revalidate) revalidatePath('/teacher', 'layout')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[quarter action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

export async function saveQuarterAction(id: string | null, config: unknown) {
  return admin('quarter-save', 60, (q, u) => saveQuarterDraft(q, u, { id, config }))
}
export async function previewQuarterAction(config: unknown) {
  return admin('quarter-preview', 60, (q, u) => previewQuarter(q, u, config))
}
export async function cancelQuarterAction(id: string) {
  return admin('quarter-cancel', 20, (q, u) => cancelQuarterDraft(q, u, String(id)), true)
}
export async function activateQuarterAction(input: { planId: string; requestId: string; previewHash: string; confirm: string }) {
  return admin('quarter-activate', 5, (q, u) => activateQuarter(q, u, { planId: String(input.planId), requestId: String(input.requestId), previewHash: String(input.previewHash), confirm: String(input.confirm ?? '') }), true)
}
