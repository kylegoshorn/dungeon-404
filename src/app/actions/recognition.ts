'use server'
// Sprint 12 recognition actions. Same contract as teacher actions: staff session, ownership checks in the
// library functions, one transaction, audit. Kept in a separate file to avoid editing shared actions.
import { revalidatePath } from 'next/cache'
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import { setRecognitionPrefs, setRecognitionSettings, type Prefs, type RecognitionSettings } from '@/lib/recognition/hall'
import { submitShowcase, teacherCreateShowcase, moderateShowcase, editShowcase, type Draft, type ShowcaseStatus } from '@/lib/recognition/showcase'
import { grantAwards, correctAward, revokeAward, publishAward, publishDueAwards, dismissRecommendation, type GrantInput, type Correction } from '@/lib/recognition/awards'

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }

async function run<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>, roles: ('teacher' | 'admin' | 'student')[] = ['teacher', 'admin']): Promise<Result<T>> {
  try {
    const user = await assertRole(...roles)
    if (await rateLimited(`recognition:${user.id}`, user.role === 'student' ? 20 : 300, 1)) return { ok: false, error: 'Too many actions in one minute. Take a breath.' }
    const db = await getDb()
    const data = await db.tx(q => fn(q, user))
    revalidatePath('/', 'layout')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[recognition action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

export async function grantAwardsAction(input: GrantInput) { return run((q, u) => grantAwards(q, u, input)) }
export async function correctAwardAction(id: string, patch: Correction) { return run((q, u) => correctAward(q, u, id, patch)) }
export async function revokeAwardAction(id: string, reason: string) { return run((q, u) => revokeAward(q, u, id, reason)) }
export async function publishAwardAction(id: string) { return run((q, u) => publishAward(q, u, id)) }
export async function publishDueAction(classroomId: string) { return run((q, u) => publishDueAwards(q, u, classroomId)) }
export async function dismissRecommendationAction(classroomId: string, key: string) { return run((q, u) => dismissRecommendation(q, u, classroomId, key)) }
export async function setMyPrefsAction(patch: Partial<Prefs>) { return run((q, u) => setRecognitionPrefs(q, u, u.id, patch), ['student']) }
export async function setStudentPrefsAction(studentId: string, patch: Partial<Prefs>) { return run((q, u) => setRecognitionPrefs(q, u, studentId, patch)) }
export async function setRecognitionSettingsAction(classroomId: string, patch: Partial<RecognitionSettings>) { return run((q, u) => setRecognitionSettings(q, u, classroomId, patch)) }
export async function submitShowcaseAction(d: Draft) { return run((q, u) => submitShowcase(q, u, d), ['student']) }
export async function teacherCreateShowcaseAction(studentId: string, d: Draft) { return run((q, u) => teacherCreateShowcase(q, u, studentId, d)) }
export async function moderateShowcaseAction(id: string, status: ShowcaseStatus, feedback?: string) { return run((q, u) => moderateShowcase(q, u, id, status, feedback)) }
export async function editShowcaseAction(id: string, d: Partial<Draft> & { feedback?: string }) { return run((q, u) => editShowcase(q, u, id, d)) }
