'use server'
// Automatic achievements, teacher side. Same contract as the other teacher actions: staff session, ownership checks in the
// library functions, one transaction for each change, audit. The switches never award anything by themselves.
import { revalidatePath } from 'next/cache'
import { getDb, type Db, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { assertClassroom } from '@/lib/access'
import { GameError } from '@/lib/game/engine'
import { approveNextQuarter, cancelNextQuarter, giveByHand, keepBadge, setSwitches, takeBack } from '@/lib/achievements/control'
import { checkNow, classRows, momentOf, schoolDay } from '@/lib/achievements/catch-up'
import { readSeasons } from '@/lib/achievements/evidence'
import { confirmTyping, type TypingStatus } from '@/lib/achievements/typing'

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
async function run<T>(fn: (db: Db, user: SessionUser) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`achievement-desk:${user.id}`, 120, 1)) return { ok: false, error: 'Too many actions in one minute. Take a breath.' }
    const data = await fn(await getDb(), user)
    revalidatePath('/', 'layout')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[achievement action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}
const tx = <T>(fn: (q: Queryable, user: SessionUser) => Promise<T>) => run((db, user) => db.tx(q => fn(q, user)))

export async function setAchievementSwitchesAction(patch: { on?: boolean; badges?: Record<string, boolean> }) {
  return tx(async (q, u) => { await setSwitches(q, u, { on: patch?.on, badges: patch?.badges }) })
}
export async function approveQuarterBadgesAction(start: boolean) { return tx(async (q, u) => { await (start === true ? approveNextQuarter(q, u) : cancelNextQuarter(q, u)) }) }
export async function takeBadgeBackAction(studentId: string, achievementId: string, note: string) { return tx((q, u) => takeBack(q, u, studentId, achievementId, note)) }
export async function giveBadgeAction(studentId: string, achievementId: string, note: string) { return tx((q, u) => giveByHand(q, u, studentId, achievementId, note)) }
export async function keepBadgeAction(studentId: string, achievementId: string) { return tx((q, u) => keepBadge(q, u, studentId, achievementId)) }
export async function checkClassNowAction(classroomId: string) {
  return run(async (db, u) => { await assertClassroom(db, u, classroomId); const r = await checkNow(db, classroomId, u.id); return { awarded: r?.awarded ?? 0, students: r?.students ?? 0, left: (r?.left ?? 0) + (r?.failed ?? 0), paused: r?.paused ?? false } })
}
export async function confirmTypingAction(input: { classroomId: string; monday: string; students: Record<string, TypingStatus> }) {
  return tx(async (q, u) => {
    const season = (await readSeasons(q)).find(s => s.active)
    if (!season) throw new GameError('There is no active quarter.')
    const d = await schoolDay(q, await classRows(q), new Date())
    return confirmTyping(q, u, input, season, momentOf(d, input.classroomId))
  })
}
