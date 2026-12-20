'use server'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getDb } from '@/lib/db'
import { setSessionCookie, destroySession, rateLimited, clientIp, demoModeEnabled, homeFor } from '@/lib/auth'
import { safeNext } from '@/lib/east-time/core'
import { noteStudentCode, mustChangePassword, securityReady, STAFF_LOCK, staffBucket } from '@/lib/security/accounts'
import { studentSignInName, signInStudent } from '@/lib/security/student-sign-in'
import { createDemoSession, createVerifiedSession, newSessionToken } from '@/lib/security/sessions'
import { admitHashJobs, verifySecretAsync } from '@/lib/secrets'
import { adminGate, demoPassToken, safeEqual, passwordLoginAllowed } from '@/lib/access-policy'

export type LoginState = { error?: string }

const DEMO_ACCOUNT_MESSAGE = 'Demonstration accounts sign in with the demo cards on this page (demo passcode required).'

// "busy" is never a wrong-PIN attempt: nothing was recorded, so the student simply tries again.
const BUSY = { error: 'Sign-in is busy right now. Wait a few seconds and try again.' }
const SLOW = { error: 'Sign-in took too long. Please try again.' }

const ADMIN_MESSAGES = {
  disabled: 'Administrator access is disabled on this deployment (ADMIN_PASSCODE is not configured).',
  passcode: 'Administrator passcode required or incorrect.',
} as const

/** The session row already exists (created atomically with its checks); set the cookie and go home. */
async function finish(userId: string, role: string, token: string, next?: string | null): Promise<never> {
  await setSessionCookie(token, { admin: role === 'admin' })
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
  const release = admitHashJobs(1)
  if (!release) return BUSY
  let ok: boolean
  try { ok = !!u && await verifySecretAsync(u.password_hash, password) } finally { release() }
  if (!u || !ok) return { error: 'That username and password did not match.' }
  if (!passwordLoginAllowed(u.is_demo)) return { error: DEMO_ACCOUNT_MESSAGE }
  if (u.role === 'admin') {
    const gate = adminGate(String(form.get('adminPasscode') ?? ''))
    if (!gate.ok) return { error: ADMIN_MESSAGES[gate.reason] }
  }
  // P2-F: the session is created only if the account is still active and still has the password just verified.
  const { token, tokenHash } = newSessionToken()
  if (!(await createVerifiedSession(db, { userId: u.id, passwordHash: u.password_hash, roles: [u.role], tokenHash }))) return { error: 'That username and password did not match.' }
  return finish(u.id, u.role, token, safeNext(String(form.get('next') ?? '')))
}

export async function studentLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const name = String(form.get('crawler') ?? '').trim().toLowerCase().slice(0, 20)
  const code = String(form.get('code') ?? '').trim()
  if (form.get('method') === 'name') return studentNameLogin(form, code)
  if (!/^\d{4,10}$/.test(code)) return { error: 'Your access code is 4–10 digits.' }
  const db = await getDb()
  const [u] = await db.query<{ id: string; password_hash: string; is_demo: boolean; crawler_name: string }>(`select u.id, u.password_hash, u.is_demo, coalesce(s.crawler_name,u.username) as crawler_name from app_users u left join students s on s.user_id = u.id
    where u.role = 'student' and u.active and (lower(s.crawler_name) = $1 or (s.user_id is null and lower(u.username) = $1))
    order by (s.user_id is null) limit 1`, [name])
  const { token, tokenHash } = newSessionToken()
  // A deployed demonstration account cannot use the crawler-name path (unchanged: refused, nothing recorded).
  const attempt = await signInStudent(db, u ? [u] : [], code, `student:${await clientIp()}`, { fallbackName: name, eligible: s => passwordLoginAllowed(s.is_demo), tokenHash })
  if (attempt.status === 'locked') return { error: 'Too many attempts. Wait a few minutes and try again.' }
  if (attempt.status === 'busy') return BUSY
  if (attempt.status === 'ineligible') return { error: DEMO_ACCOUNT_MESSAGE }
  if (attempt.status === 'invalid') return attempt.reason === 'expired' ? SLOW : { error: 'Crawler name or access code not recognized.' }
  if (await securityReady(db)) await noteStudentCode(db, attempt.student.id, code)
  return finish(attempt.student.id, 'student', token)
}

// Name sign-in: keep the same per-account lockout as the crawler fallback. No roster is exposed.
async function studentNameLogin(form:FormData,code:string):Promise<LoginState>{
 const invalid={error:'First name, last initial or PIN did not match. If needed, use your crawler name or ask your teacher.'}
 if(!/^\d{4,10}$/.test(code))return {error:'Enter your numeric PIN (normally six digits).'}
 let name
 try{name=studentSignInName(String(form.get('first')??'').slice(0,80),String(form.get('initial')??'').slice(0,4))}catch{return invalid}
 const db=await getDb()
 const candidates=await db.query<{id:string;password_hash:string;is_demo:boolean;crawler_name:string}>(`select u.id,u.password_hash,u.is_demo,s.crawler_name
 from students s join app_users u on u.id=s.user_id
 where u.role='student' and u.active and
 ((lower(to_jsonb(s)->>'first_name')=$1 and lower(to_jsonb(s)->>'last_initial')=$2)
 or (u.is_demo and to_jsonb(s)->>'first_name' is null and lower(split_part(trim(s.real_name),' ',1))=$1
 and lower(left(regexp_replace(trim(s.real_name),'^.*[[:space:]]+',''),1))=$2))
 order by u.id limit 13`,[name.first,name.initial])
 // Bounded hashing work; unusually large name collisions use the unique crawler-name fallback.
 // Oversized collision groups (more than 12) cannot be resolved by PIN and count only against the network limit
 // (enforced inside signInStudent).
 // The publicly documented demo PIN never grants access without the existing demo gate. A wrong demonstration
 // passcode counts as a failed attempt for the network and that demo account, like a wrong PIN.
 const pass=process.env.DEMO_PASSCODE
 const demoGate=(s:{is_demo:boolean})=>passwordLoginAllowed(s.is_demo)||(demoModeEnabled()&&!!pass&&safeEqual(String(form.get('demoPasscode')??''),pass))
 const {token,tokenHash}=newSessionToken()
 const attempt=await signInStudent(db,candidates,code,`student:${await clientIp()}`,{confirm:demoGate,tokenHash})
 if(attempt.status==='locked')return {error:'Too many attempts. Try again in a few minutes or ask your teacher.'}
 if(attempt.status==='busy')return BUSY
 if(attempt.status==='ineligible')return invalid
 if(attempt.status==='invalid')return attempt.reason==='confirm'?{error:'A fictional demo account also requires the demonstration passcode. You can use the demo cards below.'}:attempt.reason==='expired'?SLOW:invalid
 const u=attempt.student
 if(await securityReady(db))await noteStudentCode(db,u.id,code)
 return finish(u.id,'student',token)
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
  const { token, tokenHash } = newSessionToken()
  if (!(await createDemoSession(db, { userId: u.id, tokenHash }))) redirect('/?error=demo')
  return finish(u.id, u.role, token)
}

export async function logout() {
  await destroySession()
  redirect('/')
}
