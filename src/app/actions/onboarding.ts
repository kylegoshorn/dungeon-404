'use server'
// New-crawler orientation. Acts only on the signed-in student (id from the session, never from the browser).
import { revalidatePath } from 'next/cache'
import { getDb } from '@/lib/db'
import { assertRole, rateLimited } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import { chooseAppearance, chooseTag, finishOnboarding, markOnboarding } from '@/lib/intake/onboarding'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
async function run<T>(fn: (uid: string) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('student')
    if (await rateLimited(`onboard:${user.id}`, 30, 1)) return { ok: false, error: 'Slow down, crawler.' }
    const data = await fn(user.id)
    revalidatePath('/crawler', 'layout')
    return { ok: true, data }
  } catch (e) {
    return { ok: false, error: e instanceof GameError ? e.message : 'Please sign in again.' }
  }
}

export async function chooseTagAction(tag: string) {
  if (typeof tag !== 'string' || tag.length > 60) return { ok: false as const, error: 'Use 3 to 20 characters.' }
  return run(async uid => (await getDb()).tx(q => chooseTag(q, uid, String(tag))))
}
export async function finishOnboardingAction(state: 'done' | 'skipped') {
  return run(async uid => (await getDb()).tx(q => finishOnboarding(q, uid, state === 'skipped' ? 'skipped' : 'done')))
}
/** Avatar appearance (boy or girl character art). Free, any time, only for the signed-in student. */
export async function chooseAppearanceAction(appearance: string) {
  return run(async uid => (await getDb()).tx(q => chooseAppearance(q, uid, String(appearance))))
}
/** Resume marker during character creation ('welcomed' or 'keep' the given crawler name). */
export async function markOnboardingAction(mark: 'welcomed' | 'keep') {
  return run(async uid => (await getDb()).tx(q => markOnboarding(q, uid, mark === 'keep' ? 'keep' : 'welcomed')))
}
