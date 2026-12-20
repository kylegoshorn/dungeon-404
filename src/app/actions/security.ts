'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { assertRole, currentTokenHash, rateLimited } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { clearNetworkLockout, clearStudentLockout, replaceStudentCodes, recoverTeacher, changeOwnPassword, prepareOwnPassword, prepareStudentCodes, prepareTeacherRecovery, securityReady } from '@/lib/security/accounts'

type Result = { ok: true; result: unknown } | { ok: false; error: string }

export async function securityAction(action: string, payload: Record<string, unknown>): Promise<Result> {
  try {
    const user = await assertRole('teacher', 'admin'), db = await getDb()
    if (!(await securityReady(db))) return { ok: false, error: 'Account security migration 070 is not applied yet.' }
    if (await rateLimited(`security:${user.id}`, 30, 10)) return { ok: false, error: 'Too many security changes. Wait a few minutes.' }
    // P2-F: new codes and passwords are hashed before the transaction opens.
    const ids = Array.isArray(payload.studentIds) ? (payload.studentIds as unknown[]).map(String) : []
    const codes = action === 'replace-codes' ? await prepareStudentCodes(ids) : []
    const recovery = action === 'recover-teacher' && user.role === 'admin' ? await prepareTeacherRecovery() : null
    const result = await db.tx(async q => {
      if (action === 'clear-lockout') return clearStudentLockout(q, user, String(payload.studentId), String(payload.reason ?? ''))
      if (action === 'replace-codes') return replaceStudentCodes(q, user, ids, codes, { confirm: payload.confirm === true })
      if (action === 'recover-teacher') return recoverTeacher(q, user, String(payload.teacherId), String(payload.reason ?? ''), recovery ?? { temp: '', hash: '' })
      throw new Error('Unknown security action')
    })
    revalidatePath('/teacher/security')
    return { ok: true, result: JSON.parse(JSON.stringify(result ?? null)) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Unable to save' }
  }
}

/**
 * P2-G. Administrator only, enforced here from the session (not by the page) and again in clearNetworkLockout. Separate
 * from securityAction so the teacher-allowed path can never reach it. Every field of the payload is re-validated server-side.
 */
export async function networkRecoveryAction(payload: { ref?: unknown; reason?: unknown; confirm?: unknown; expected?: unknown }): Promise<Result> {
  try {
    const user = await assertRole('admin'), db = await getDb()
    if (!(await securityReady(db))) return { ok: false, error: 'Account security migration 070 is not applied yet.' }
    if (await rateLimited(`security:${user.id}`, 30, 10)) return { ok: false, error: 'Too many security changes. Wait a few minutes.' }
    const input = { ref: typeof payload?.ref === 'string' ? payload.ref : '', reason: typeof payload?.reason === 'string' ? payload.reason : '', confirm: payload?.confirm === true, expected: typeof payload?.expected === 'number' ? payload.expected : NaN }
    const result = await db.tx(q => clearNetworkLockout(q, user, input))
    revalidatePath('/teacher/security')
    return { ok: true, result }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Unable to save' }
  }
}

export type PasswordState = { error?: string }
export async function changePasswordAction(_: PasswordState, form: FormData): Promise<PasswordState> {
  const user = await assertRole('teacher', 'admin', 'team_teacher').catch(() => null)
  if (!user) return { error: 'Please sign in again.' }
  if (await rateLimited(`password:${user.id}`, 8, 10)) return { error: 'Too many attempts. Wait 10 minutes.' }
  const next = String(form.get('next') ?? ''), confirm = String(form.get('confirm') ?? '')
  if (next !== confirm) return { error: 'The new passwords do not match.' }
  const db = await getDb()
  try {
    const keep = await currentTokenHash()
    const prepared = await prepareOwnPassword(db, user, String(form.get('current') ?? ''), next)
    await db.tx(q => changeOwnPassword(q, user, prepared, keep))
  }
  catch (e) { return { error: e instanceof Error ? e.message : 'Unable to change the password' } }
  redirect(user.role === 'team_teacher' ? '/east-time/portal?password=changed' : '/teacher?password=changed')
}
