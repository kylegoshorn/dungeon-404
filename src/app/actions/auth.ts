'use server'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getDb } from '@/lib/db'
import { createSession, destroySession, verifySecret, rateLimited, clientIp, demoModeEnabled, homeFor } from '@/lib/auth'
import { safeNext } from '@/lib/east-time/core'
import { noteStudentCode, mustChangePassword, securityReady, STUDENT_LOCK, STAFF_LOCK, studentBucket, staffBucket } from '@/lib/security/accounts'
import { adminGate, demoPassToken, safeEqual, passwordLoginAllowed } from '@/lib/access-policy'

export type LoginState = { error?: string }

const DEMO_ACCOUNT_MESSAGE = 'Demonstration accounts sign in with the demo cards on this page (demo passcode required).'

const ADMIN_MESSAGES = {
  disabled: 'Administrator access is disabled on this deployment (ADMIN_PASSCODE is not configured).',
  passcode: 'Administrator passcode required or incorrect.',
} as const

async function finish(userId: string, role: string, next?: string | null): Promise<never> {
  await createSession(userId, { admin: role === 'admin' })
  if (role !== 'student' && await mustChangePassword(await getDb(), userId)) redirect('/account')
  // A validated East Time portal link (from a notification email) is honoured only for staff roles.
  redirect(role !== 'student' && next ? next : homeFor(role))
}

export async function staffLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get('username') ?? '').trim().toLowerCase().slice(0, 32)
  const password = String(form.get('password') ?? '').slice(0, 200)
  if (await rateLimited(`staff:${await clientIp()}`, 10, 10) || await rateLimited(staffBucket(username), STAFF_LOCK.max, STAFF_LOCK.minutes)) return { error: 'Too many attempts. Wait 10 minutes and try again.' }
  const db = await getDb()
  const [u] = await db.query<{ id: string; role: string; password_hash: string; is_demo: boolean }>(`select id, role, password_hash, is_demo from app_users where lower(username) = $1 and role in ('teacher','admin','team_teacher') and active`, [username])
  if (!u || !verifySecret(u.password_hash, password)) return { error: 'That username and password did not match.' }
  if (!passwordLoginAllowed(u.is_demo)) return { error: DEMO_ACCOUNT_MESSAGE }
  if (u.role === 'admin') {
    const gate = adminGate(String(form.get('adminPasscode') ?? ''))
    if (!gate.ok) return { error: ADMIN_MESSAGES[gate.reason] }
  }
  return finish(u.id, u.role, safeNext(String(form.get('next') ?? '')))
}

export async function studentLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const name = String(form.get('crawler') ?? '').trim().toLowerCase().slice(0, 20)
  const code = String(form.get('code') ?? '').trim()
  if (!/^\d{4,10}$/.test(code)) return { error: 'Your access code is 4–10 digits.' }
  if (await rateLimited(`student:${await clientIp()}`, 20, 10) || await rateLimited(studentBucket(name), STUDENT_LOCK.max, STUDENT_LOCK.minutes)) return { error: 'Too many attempts. Wait a few minutes and try again.' }
  const db = await getDb()
  const [u] = await db.query<{ id: string; password_hash: string; is_demo: boolean }>(`select u.id, u.password_hash, u.is_demo from app_users u left join students s on s.user_id = u.id
    where u.role = 'student' and u.active and (lower(s.crawler_name) = $1 or (s.user_id is null and lower(u.username) = $1))
    order by (s.user_id is null) limit 1`, [name])
  if (!u || !verifySecret(u.password_hash, code)) return { error: 'Crawler name or access code not recognized.' }
  if (!passwordLoginAllowed(u.is_demo)) return { error: DEMO_ACCOUNT_MESSAGE }
  if (await securityReady(db)) await noteStudentCode(db, u.id, code)
  return finish(u.id, 'student')
}

/**
 * One-click demonstration access. Only accounts flagged is_demo, only while demo mode is on.
 * Rate-limited before any secret is checked; the demo administrator additionally needs the admin gate.
 */
export async function demoLogin(form: FormData) {
  if (!demoModeEnabled()) redirect('/?error=demo-off')
  if (await rateLimited(`demo:${await clientIp()}`, 60, 10)) redirect('/?error=slow')
  const passcode = process.env.DEMO_PASSCODE
  const jar = await cookies()
  if (passcode) {
    const typed = String(form.get('passcode') ?? '')
    const remembered = jar.get('d404_demo_pass')?.value ?? ''
    const ok = typed ? safeEqual(typed, passcode) : safeEqual(remembered, demoPassToken(passcode))
    if (!ok) redirect('/?error=passcode')
    jar.set('d404_demo_pass', demoPassToken(passcode), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400 * 7 })
  }
  const id = String(form.get('userId') ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/')
  const db = await getDb()
  const [u] = await db.query<{ id: string; role: string }>('select id, role from app_users where id = $1 and is_demo and active', [id])
  if (!u) redirect('/?error=demo')
  if (u.role === 'admin') {
    const gate = adminGate(String(form.get('adminPasscode') ?? ''))
    if (!gate.ok) redirect(`/?error=admin-${gate.reason}`)
  }
  await destroySession()
  return finish(u.id, u.role)
}

export async function logout() {
  await destroySession()
  redirect('/')
}
