'use server'
// Sprint 13 · roster import actions. Staff only; same-origin server actions; rate limited; one transaction each.
import { revalidatePath } from 'next/cache'
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import type { PreparedPin } from '@/lib/security/pin-policy'
import { intakeReady, previewRoster, commitRoster, prepareRosterPins, type Plan, type Receipt, type SignInCard, type Decision } from '@/lib/intake/roster'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string; retry?: boolean }
const NOT_READY = 'Roster import is not activated on this database yet (migration 060 pending review).'

async function staff<T, P = undefined>(bucket: string, max: number, fn: (q: Queryable, user: SessionUser, prepared: P) => Promise<T>, retryable = false,
  prepare?: (db: Queryable, user: SessionUser) => Promise<P>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`${bucket}:${user.id}`, max, 1)) return { ok: false, error: 'Too many requests in one minute.' }
    const db = await getDb()
    // P2-H: slow work (PIN hashing) happens here, with no transaction or lock held; fn re-checks everything inside.
    const prepared = prepare && (await intakeReady(db)) ? await prepare(db, user) : (undefined as P)
    const data = await db.tx(async q => {
      if (!(await intakeReady(q))) throw new GameError(NOT_READY, 503)
      return fn(q, user, prepared)
    })
    revalidatePath('/teacher', 'layout')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[intake action]', e)
    return retryable
      ? { ok: false, error: 'Could not confirm the import. Retry the same request; it will not create students twice.', retry: true }
      : { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

export async function previewRosterAction(form: FormData): Promise<Result<{ importId: string; plan: Plan }>> {
  return staff('roster-preview', 20, async (q, user) => {
    const file = form.get('file')
    if (!(file instanceof File) || !file.size) throw new GameError('Choose a CSV or XLSX roster file.')
    if (file.size > 1_000_000) throw new GameError('Choose a file smaller than 1 MB.')
    return previewRoster(q, user, { fileName: file.name, bytes: Buffer.from(await file.arrayBuffer()) })
  })
}

export async function commitRosterAction(input: { importId: string; requestId: string; decisions: Record<string, Decision>; deactivateMissing: boolean; confirm: boolean }): Promise<Result<{ receipt: Receipt; cards: SignInCard[]; replayed: boolean }>> {
  const decisions: Record<string, Decision> = {}
  for (const [k, v] of Object.entries(input?.decisions ?? {}).slice(0, 600)) if (/^\d{1,4}$/.test(k) && ['skip', 'accept', 'create'].includes(v)) decisions[k] = v
  return staff('roster-commit', 10, async (q, user, pins: PreparedPin[]) => {
    if (input?.confirm !== true) throw new GameError('Confirm the preview before importing.')
    return commitRoster(q, user, { importId: String(input.importId), requestId: String(input.requestId), decisions, deactivateMissing: input.deactivateMissing === true }, pins)
  }, true, async (db, user) => input?.confirm === true ? prepareRosterPins(db, user, { importId: String(input.importId), decisions }) : [])
}
