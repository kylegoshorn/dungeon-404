'use server'
// Weekly XP CSV import (OASIS /api/weekly-xp). Staff only; server actions carry Next.js's same-origin protection.
import { revalidatePath } from 'next/cache'
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import { isUuid } from '@/lib/cfu/model'
import { parseXpCsv, type ImportPreview, type ImportReceipt, type SignedPreview } from '@/lib/xp-import/model'
import { importReady, previewImport, signPreview, verifyPreview, applyImport, setIncluded, setStudentCode, receiptFor, PREVIEW_MINUTES } from '@/lib/xp-import/server'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string; retry?: boolean }
const NOT_READY = 'Weekly XP imports are not activated on this database yet (migration 004 pending).'

async function staff<T>(bucket: string, max: number, fn: (q: Queryable, user: SessionUser) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`${bucket}:${user.id}`, max, 1)) return { ok: false, error: 'Too many requests in one minute.' }
    const db = await getDb()
    const data = await db.tx(async q => {
      if (!(await importReady(q))) throw new GameError(NOT_READY, 503)
      return fn(q, user)
    })
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[weekly-xp action]', e)
    // Network or database failure: the posting may or may not have committed. Retrying the same request id is safe.
    return { ok: false, error: 'Could not confirm posting. Retry this same posting request or check Import history.', retry: true }
  }
}

function rowsFrom(csv: unknown) {
  if (typeof csv !== 'string') throw new GameError('Choose a CSV file.')
  try { return parseXpCsv(csv) } catch (e) { throw new GameError(e instanceof Error ? e.message : 'Invalid CSV.') }
}

export async function previewWeeklyXpAction(csv: string): Promise<Result<SignedPreview>> {
  return staff('xp-import-preview', 30, async (q, user) => {
    const rows = rowsFrom(csv)
    const preview = await previewImport(q, user, rows)
    const expires_at = Date.now() + PREVIEW_MINUTES * 60_000
    return { preview, expires_at, token: await signPreview(q, user.id, rows, preview, expires_at) }
  })
}

export async function postWeeklyXpAction(input: { csv: string; preview: ImportPreview; token: string; expires_at: number; request_id: string; confirm: boolean }): Promise<Result<ImportReceipt>> {
  const r = await staff('xp-import-post', 20, async (q, user) => {
    if (input?.confirm !== true || !isUuid(input.request_id) || !input.preview || typeof input.preview !== 'object') throw new GameError('Review and confirm the preview before posting.')
    const rows = rowsFrom(input.csv)
    // A replay of an already-posted request returns its receipt even after the preview expired.
    const [done] = await q.query('select 1 from weekly_xp_import_batches where request_id = $1', [input.request_id])
    if (!done) await verifyPreview(q, user.id, rows, input.preview, input.expires_at, input.token)
    return applyImport(q, user, rows, input.preview, input.request_id)
  })
  if (r.ok) for (const p of ['/teacher', '/teacher/xp-import', '/crawler', '/display']) revalidatePath(p)
  return r
}

export async function receiptAction(requestId: string): Promise<Result<ImportReceipt>> {
  return staff('staff-read', 600, async (q, user) => {
    if (!isUuid(requestId)) throw new GameError('Invalid receipt')
    const r = await receiptFor(q, user, requestId)
    if (!r) throw new GameError('Receipt not found', 404)
    return r
  })
}

export async function setIncludedAction(studentIds: string[], include: boolean) {
  const r = await staff('staff-act', 600, (q, user) => {
    if (!Array.isArray(studentIds) || !studentIds.every(isUuid)) throw new GameError('Invalid selection')
    return setIncluded(q, user, studentIds, include === true)
  })
  if (r.ok) revalidatePath('/teacher/xp-import')
  return r
}

export async function setStudentCodeAction(studentId: string, code: string) {
  const r = await staff('staff-act', 600, (q, user) => {
    if (!isUuid(studentId)) throw new GameError('Invalid student')
    return setStudentCode(q, user, studentId, code)
  })
  if (r.ok) revalidatePath('/teacher/xp-import')
  return r
}
