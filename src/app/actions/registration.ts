'use server'
// Phase A · student self-registration (public, rate limited) and teacher enrollment controls (staff, scoped).
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, clientIp, demoModeEnabled, getSessionUser, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import {
  approveRegistration, assignSeat, lockAllRegistration, openAllRegistration, regenerateJoinCode, registerStudent, registrationReady,
  rejectRegistration, setRegistrationOpen, REG_COOKIE,
} from '@/lib/enrollment/registration'
import { createClassroom } from '@/lib/classroom/manage'

export type JoinState = { error?: string }

export async function joinAction(_: JoinState, form: FormData): Promise<JoinState> {
  if (await getSessionUser()) return { error: 'Sign out first. Someone is already signed in on this device.' }
  const db = await getDb()
  if (!(await registrationReady(db))) return { error: 'Registration is not available yet. Ask your teacher.' }
  const ip = await clientIp()
  // A whole class can share one school network address: a generous network limit, plus a tight limit per name.
  if (await rateLimited(`register:${ip}`, 90, 10)) return { error: 'Too many sign-ups from this network right now. Wait a few minutes and try again.' }
  const first = String(form.get('first') ?? ''), initial = String(form.get('initial') ?? '')
  if (await rateLimited(`register-name:${first.trim().toLowerCase().slice(0, 40)}|${initial.trim().toLowerCase().slice(0, 2)}`, 5, 60)) return { error: 'Too many tries with that name. Ask your teacher for help.' }
  let r
  try {
    r = await registerStudent(db, { first, initial, code: String(form.get('code') ?? ''), pin: String(form.get('pin') ?? ''), confirm: String(form.get('confirm') ?? ''), requestId: String(form.get('requestId') ?? '') })
  } catch (e) {
    if (e instanceof GameError) return { error: e.message }
    console.error('[join]', e)
    return { error: 'Something went wrong. Nothing was saved. Try again.' }
  }
  if (r.status === 'refused') return { error: r.error }
  ;(await cookies()).set(REG_COOKIE, r.ticket, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/join', maxAge: 7 * 86400 })
  redirect('/join/status')
}

/** Leave the waiting screen on a shared iPad (forgets this device's ticket; the request itself is unchanged). */
export async function forgetTicketAction() {
  ;(await cookies()).delete({ name: REG_COOKIE, path: '/join' })
  redirect('/')
}

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
async function staff<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`enroll:${user.id}`, 120, 1)) return { ok: false, error: 'Too many actions in one minute.' }
    const db = await getDb()
    const data = await db.tx(async q => {
      if (!(await registrationReady(q))) throw new GameError('Student enrollment needs database migration 100 first.', 503)
      return fn(q, user)
    })
    revalidatePath('/teacher/enrollment')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[enrollment action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

export async function openRegistrationAction(classroomId: string, minutes: number) {
  return staff((q, u) => setRegistrationOpen(q, u, String(classroomId), true, Number(minutes)))
}
export async function lockRegistrationAction(classroomId: string) {
  return staff((q, u) => setRegistrationOpen(q, u, String(classroomId), false))
}
export async function lockAllRegistrationAction() {
  return staff((q, u) => lockAllRegistration(q, u))
}
export async function openAllRegistrationAction(minutes: number, confirm: string) {
  return staff((q, u) => openAllRegistration(q, u, Number(minutes), String(confirm ?? '')))
}
export async function regenerateCodeAction(classroomId: string) {
  return staff((q, u) => regenerateJoinCode(q, u, String(classroomId)))
}
export async function approveRegistrationAction(id: string, seat: number | null) {
  return staff((q, u) => approveRegistration(q, u, String(id), { isDemo: demoModeEnabled(), seat: seat === null || seat === undefined ? null : Number(seat) }))
}
export async function rejectRegistrationAction(id: string) {
  return staff((q, u) => rejectRegistration(q, u, String(id)))
}
export async function assignSeatAction(classroomId: string, studentId: string, seat: number) {
  return staff((q, u) => assignSeat(q, u, String(classroomId), String(studentId), Number(seat)))
}
/** Teachers create their own classrooms (no administrator account needed). Registration starts locked. */
export async function createClassroomAction(input: { name: string; grade: string; period: string }) {
  return staff((q, u) => createClassroom(q, u, { name: String(input?.name ?? ''), grade: String(input?.grade ?? ''), period: String(input?.period ?? '') }))
}
