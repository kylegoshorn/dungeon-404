'use server'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getDb } from '@/lib/db'
import { createSession, destroySession, verifySecret, rateLimited, clientIp, demoModeEnabled, homeFor } from '@/lib/auth'
import { safeNext } from '@/lib/east-time/core'
import { noteStudentCode, mustChangePassword, securityReady, STAFF_LOCK, staffBucket } from '@/lib/security/accounts'
import { studentSignInName, attemptStudentPin } from '@/lib/security/student-sign-in'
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
  if (form.get('method') === 'name') return studentNameLogin(form, code)
  if (!/^\d{4,10}$/.test(code)) return { error: 'Your access code is 4–10 digits.' }
  const db = await getDb()
  const [u] = await db.query<{ id: string; password_hash: string; is_demo: boolean; crawler_name: string }>(`select u.id, u.password_hash, u.is_demo, coalesce(s.crawler_name,u.username) as crawler_name from app_users u left join students s on s.user_id = u.id
    where u.role = 'student' and u.active and (lower(s.crawler_name) = $1 or (s.user_id is null and lower(u.username) = $1))
    order by (s.user_id is null) limit 1`, [name])
  const attempt = await attemptStudentPin(db, u ? [u] : [], code, `student:${await clientIp()}`, name)
  if (attempt.status === 'locked') return { error: 'Too many attempts. Wait a few minutes and try again.' }
  if (attempt.status === 'invalid') return { error: 'Crawler name or access code not recognized.' }
  if (!passwordLoginAllowed(attempt.student.is_demo)) return { error: DEMO_ACCOUNT_MESSAGE }
  if (await securityReady(db)) await noteStudentCode(db, attempt.student.id, code)
  return finish(attempt.student.id, 'student')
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
 // Oversized collision groups cannot be resolved by PIN, but still count against the network limit.
 // The publicly documented demo PIN never grants access without the existing demo gate. A wrong demonstration
 // passcode counts as a failed attempt for the network and that demo account, like a wrong PIN.
 const pass=process.env.DEMO_PASSCODE
 const demoGate=(s:{is_demo:boolean})=>passwordLoginAllowed(s.is_demo)||(demoModeEnabled()&&!!pass&&safeEqual(String(form.get('demoPasscode')??''),pass))
 const attempt=await attemptStudentPin(db,candidates.length>12?[]:candidates,code,`student:${await clientIp()}`,undefined,demoGate)
 if(attempt.status==='locked')return {error:'Too many attempts. Try again in a few minutes or ask your teacher.'}
 if(attempt.status==='invalid')return attempt.reason==='confirm'?{error:'A fictional demo account also requires the demonstration passcode. You can use the demo cards below.'}:invalid
 const u=attempt.student
 if(await securityReady(db))await noteStudentCode(db,u.id,code)
 return finish(u.id,'student')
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
