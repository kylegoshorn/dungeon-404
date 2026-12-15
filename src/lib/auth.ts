import 'server-only'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createHash, randomBytes } from 'node:crypto'
import { getDb } from './db'
import { adminBinding, adminSessionValid, demoModeEnabled as demoPolicy } from './access-policy'

export type Role = 'admin' | 'teacher' | 'student' | 'team_teacher'
/** Where each role lands after sign-in. Core team teachers only ever see the East Time portal. */
export const homeFor = (role: string) => role === 'student' ? '/crawler' : role === 'team_teacher' ? '/east-time/portal' : '/teacher'
export type SessionUser = { id: string; role: Role; username: string; displayName: string; isDemo: boolean }

const COOKIE = 'd404_session'
const ADMIN_COOKIE = 'd404_admin'
const SESSION_HOURS = 12

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export { verifySecret } from './secrets'

export async function clientIp() {
  const h = await headers()
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'local').trim().slice(0, 64)
}

/** Simple sliding-window rate limit backed by the database (works across serverless instances). */
export async function rateLimited(bucket: string, max: number, windowMinutes: number) {
  const db = await getDb()
  const [r] = await db.query<{ n: number }>(`select count(*)::int as n from login_attempts where bucket = $1 and attempted_at > now() - make_interval(mins => $2::int)`, [bucket, windowMinutes])
  if ((r?.n ?? 0) >= max) return true
  await db.query('insert into login_attempts(bucket) values ($1)', [bucket])
  if (Math.random() < 0.05) await db.query(`delete from login_attempts where attempted_at < now() - interval '1 day'`)
  return false
}

export async function createSession(userId: string, opts: { admin?: boolean } = {}) {
  const token = randomBytes(32).toString('base64url')
  const db = await getDb()
  await db.query(`insert into sessions(token_hash, user_id, expires_at) values ($1,$2, now() + make_interval(hours => $3::int))`, [sha(token), userId, SESSION_HOURS])
  if (Math.random() < 0.1) await db.query('delete from sessions where expires_at < now()')
  const jar = await cookies()
  const cookie = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_HOURS * 3600 }
  jar.set(COOKIE, token, cookie)
  if (opts.admin) jar.set(ADMIN_COOKIE, adminBinding(token), { ...cookie, sameSite: 'strict' })
  else jar.delete(ADMIN_COOKIE)
}

export async function destroySession() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) {
    const db = await getDb()
    await db.query('delete from sessions where token_hash = $1', [sha(token)])
  }
  jar.delete(COOKIE)
  jar.delete(ADMIN_COOKIE)
}

/** Hash of this request's session token (used to keep the current session when signing others out). */
export async function currentTokenHash() {
  const t = (await cookies()).get(COOKIE)?.value
  return t ? sha(t) : undefined
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (!token || token.length > 100) return null
  const db = await getDb()
  const [u] = await db.query<{ id: string; role: Role; username: string; display_name: string; is_demo: boolean }>(
    `select u.id, u.role, u.username, u.display_name, u.is_demo from sessions s join app_users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and u.active`, [sha(token)])
  if (!u) return null
  // Deployed admin sessions must still match the current ADMIN_PASSCODE (see access-policy.ts).
  if (u.role === 'admin' && !adminSessionValid(token, jar.get(ADMIN_COOKIE)?.value)) return null
  return { id: u.id, role: u.role, username: u.username, displayName: u.display_name, isDemo: u.is_demo }
}

export async function requireRole(...roles: Role[]) {
  const user = await getSessionUser()
  if (!user) redirect('/')
  if (!roles.includes(user.role)) redirect(homeFor(user.role))
  return user
}

export const requireStaff = () => requireRole('teacher', 'admin')
export const requireStudent = () => requireRole('student')

/** For server actions / route handlers: throws instead of redirecting. */
export async function assertRole(...roles: Role[]) {
  const user = await getSessionUser()
  if (!user || !roles.includes(user.role)) throw new Error('Not authorized')
  return user
}

export const demoModeEnabled = () => demoPolicy()
