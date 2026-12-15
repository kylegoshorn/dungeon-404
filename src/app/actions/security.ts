'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { assertRole, currentTokenHash, rateLimited } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { clearStudentLockout, replaceStudentCodes, recoverTeacher, changeOwnPassword, securityReady } from '@/lib/security/accounts'

type Result = { ok: true; result: unknown } | { ok: false; error: string }

export async function securityAction(action: string, payload: Record<string, unknown>): Promise<Result> {
  try {
    const user = await assertRole('teacher', 'admin'), db = await getDb()
    if (!(await securityReady(db))) return { ok: false, error: 'Account security migration 070 is not applied yet.' }
    if (await rateLimited(`security:${user.id}`, 30, 10)) return { ok: false, error: 'Too many security changes. Wait a few minutes.' }
    const result = await db.tx(async q => {
      if (action === 'clear-lockout') return clearStudentLockout(q, user, String(payload.studentId), String(payload.reason ?? ''))
      if (action === 'replace-codes') return replaceStudentCodes(q, user, (payload.studentIds as string[]) ?? [])
      if (action === 'recover-teacher') return recoverTeacher(q, user, String(payload.teacherId), String(payload.reason ?? ''))
      throw new Error('Unknown security action')
    })
    revalidatePath('/teacher/security')
    return { ok: true, result: JSON.parse(JSON.stringify(result ?? null)) }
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
  try { const keep = await currentTokenHash(); await db.tx(q => changeOwnPassword(q, user, String(form.get('current') ?? ''), next, keep)) }
  catch (e) { return { error: e instanceof Error ? e.message : 'Unable to change the password' } }
  redirect(user.role === 'team_teacher' ? '/east-time/portal?password=changed' : '/teacher?password=changed')
}
