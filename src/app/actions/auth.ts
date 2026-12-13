'use server'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getDb } from '@/lib/db'
import { createSession, destroySession, verifySecret, rateLimited, clientIp, demoModeEnabled } from '@/lib/auth'

export type LoginState = { error?: string }

async function finish(userId: string, role: string): Promise<never> {
  await createSession(userId)
  redirect(role === 'student' ? '/crawler' : '/teacher')
}

export async function staffLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get('username') ?? '').trim().toLowerCase().slice(0, 32)
  const password = String(form.get('password') ?? '').slice(0, 200)
  if (await rateLimited(`staff:${await clientIp()}`, 10, 10)) return { error: 'Too many attempts. Wait 10 minutes and try again.' }
  const db = await getDb()
  const [u] = await db.query<{ id: string; role: string; password_hash: string }>(`select id, role, password_hash from app_users where lower(username) = $1 and role in ('teacher','admin') and active`, [username])
  if (!u || !verifySecret(u.password_hash, password)) return { error: 'That username and password did not match.' }
  return finish(u.id, u.role)
}

export async function studentLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const name = String(form.get('crawler') ?? '').trim().toLowerCase().slice(0, 20)
  const code = String(form.get('code') ?? '').trim()
  if (!/^\d{4,10}$/.test(code)) return { error: 'Your access code is 4–10 digits.' }
  if (await rateLimited(`student:${await clientIp()}`, 20, 10) || await rateLimited(`student-name:${name}`, 8, 10)) return { error: 'Too many attempts. Wait a few minutes and try again.' }
  const db = await getDb()
  const [u] = await db.query<{ id: string; password_hash: string }>(`select u.id, u.password_hash from app_users u join students s on s.user_id = u.id where lower(s.crawler_name) = $1 and u.role = 'student' and u.active`, [name])
  if (!u || !verifySecret(u.password_hash, code)) return { error: 'Crawler name or access code not recognized.' }
  return finish(u.id, 'student')
}

/** One-click demonstration access. Only accounts flagged is_demo, only while DEMO_MODE is on. */
export async function demoLogin(form: FormData) {
  if (!demoModeEnabled()) redirect('/?error=demo-off')
  const passcode = process.env.DEMO_PASSCODE
  const jar = await cookies()
  if (passcode) {
    const given = String(form.get('passcode') ?? jar.get('d404_demo_pass')?.value ?? '')
    if (given !== passcode) redirect('/?error=passcode')
    jar.set('d404_demo_pass', given, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400 * 7 })
  }
  if (await rateLimited(`demo:${await clientIp()}`, 60, 10)) redirect('/?error=slow')
  const id = String(form.get('userId') ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/')
  const db = await getDb()
  const [u] = await db.query<{ id: string; role: string }>('select id, role from app_users where id = $1 and is_demo and active', [id])
  if (!u) redirect('/?error=demo')
  await destroySession()
  return finish(u.id, u.role)
}

export async function logout() {
  await destroySession()
  redirect('/')
}
