// Convergence H: access-code upgrades, sign-in lockout management and teacher-account recovery.
// Every change is audited. Nothing here silently invalidates an account: legacy 4–5 digit codes keep
// working until a teacher replaces them, and every replacement is shown to the teacher exactly once.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom, assertStudents } from '../access.ts'
import { audit, GameError } from '../game/engine.ts'
import { hashSecret } from '../seed.ts'
import { newAccessCode, tempPassword, verifySecret } from '../secrets.ts'

export const STUDENT_LOCK = { max: 8, minutes: 10 }
export const STAFF_LOCK = { max: 10, minutes: 10 }
export const studentBucket = (crawlerName: string) => `student-name:${crawlerName.trim().toLowerCase().slice(0, 20)}`
export const staffBucket = (username: string) => `staff-name:${username.trim().toLowerCase().slice(0, 32)}`

const staff = (u: SessionUser) => { if (u.role !== 'teacher' && u.role !== 'admin') throw new GameError('Staff authorization required', 403) }
const admin = (u: SessionUser) => { if (u.role !== 'admin') throw new GameError('Administrator authorization required', 403) }

/** Called after a successful student sign-in. Records (never blocks) a legacy short code. */
export async function noteStudentCode(q: Queryable, userId: string, code: string) {
  if (code.length < 6) await q.query('update app_users set short_code_seen_at = coalesce(short_code_seen_at, now()) where id = $1', [userId])
}

export type SecurityRow = { id: string; name: string; crawler: string; shortCode: boolean; locked: boolean; attempts: number }
/** One class's sign-in status: who still uses a short code, who is currently locked out. */
export async function classSecurity(q: Queryable, user: SessionUser, classroomId: string): Promise<SecurityRow[]> {
  staff(user); await assertClassroom(q, user, classroomId)
  const rows = await q.query<{ id: string; name: string; crawler: string; short: boolean; attempts: number }>(
    `select s.user_id as id, s.real_name as name, s.crawler_name as crawler, u.short_code_seen_at is not null as short,
       (select count(*)::int from login_attempts a where a.bucket = 'student-name:' || lower(s.crawler_name) and a.attempted_at > now() - make_interval(mins => $2::int)) as attempts
     from students s join app_users u on u.id = s.user_id where s.classroom_id = $1 and u.active order by s.real_name`, [classroomId, STUDENT_LOCK.minutes])
  return rows.map(r => ({ id: r.id, name: r.name, crawler: r.crawler, shortCode: r.short, attempts: r.attempts, locked: r.attempts >= STUDENT_LOCK.max }))
}

/** Clear a student's sign-in lockout (the per-name attempt window). The device/IP limit is untouched. */
export async function clearStudentLockout(q: Queryable, user: SessionUser, studentId: string, reason: string) {
  staff(user); await assertStudents(q, user, [studentId])
  const why = reason.trim().slice(0, 200)
  if (!why) throw new GameError('Enter a reason for clearing the lockout')
  const [s] = await q.query<{ crawler_name: string }>('select crawler_name from students where user_id = $1', [studentId])
  const cleared = await q.query('delete from login_attempts where bucket = $1 returning 1', [studentBucket(s.crawler_name)])
  await audit(q, user.id, 'security.lockout.clear', 'student', studentId, { attempts: cleared.length, reason: why })
  return { cleared: cleared.length }
}

/**
 * Replace access codes with new random 6-digit codes. Returns each new code once, for the teacher to
 * hand out; only the hash is stored and the audit log never contains a code. Old sessions are signed out.
 */
export async function replaceStudentCodes(q: Queryable, user: SessionUser, studentIds: string[]) {
  staff(user)
  const ids = [...new Set(studentIds)].slice(0, 200)
  if (!ids.length) throw new GameError('Choose at least one student')
  await assertStudents(q, user, ids)
  const out: { id: string; name: string; crawler: string; code: string }[] = []
  for (const id of ids) {
    const code = newAccessCode()
    const [s] = await q.query<{ name: string; crawler: string }>(
      `update app_users u set password_hash = $2, short_code_seen_at = null, credential_changed_at = now() from students s
       where u.id = $1 and s.user_id = u.id and u.role = 'student' returning s.real_name as name, s.crawler_name as crawler`, [id, hashSecret(code)])
    if (!s) throw new GameError('Student not found', 404)
    await q.query('delete from sessions where user_id = $1', [id])
    await q.query('delete from login_attempts where bucket = $1', [studentBucket(s.crawler)])
    out.push({ id, name: s.name, crawler: s.crawler, code })
  }
  await audit(q, user.id, 'security.code.replace', 'student', ids.length === 1 ? ids[0] : 'bulk', { count: ids.length, studentIds: ids })
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** Administrator-authorized recovery of a teacher account: one-time temporary password, sessions revoked. */
export async function recoverTeacher(q: Queryable, user: SessionUser, teacherId: string, reason: string) {
  admin(user)
  const why = reason.trim().slice(0, 200)
  if (!why) throw new GameError('Enter the reason and how the teacher’s identity was confirmed')
  if (teacherId === user.id) throw new GameError('Use Change password for your own account')
  const temp = tempPassword()
  const [t] = await q.query<{ username: string }>(
    `update app_users set password_hash = $2, must_change_password = true, credential_changed_at = now() where id = $1 and role = 'teacher' returning username`, [teacherId, hashSecret(temp)])
  if (!t) throw new GameError('Teacher account not found', 404)
  await q.query('delete from sessions where user_id = $1', [teacherId])
  await q.query('delete from login_attempts where bucket = $1', [staffBucket(t.username)])
  await audit(q, user.id, 'security.teacher.recover', 'app_user', teacherId, { reason: why })
  return { username: t.username, temporaryPassword: temp }
}

/** Staff change their own password (required after recovery). Other sessions are signed out. */
export async function changeOwnPassword(q: Queryable, user: SessionUser, current: string, next: string, keepToken?: string) {
  if (user.role !== 'team_teacher') staff(user)
  const [u] = await q.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [user.id])
  if (!u || !verifySecret(u.password_hash, current)) throw new GameError('Current password is incorrect')
  if (next.length < 12 || next.length > 200) throw new GameError('Choose a password of at least 12 characters')
  if (next === current) throw new GameError('Choose a different password')
  await q.query('update app_users set password_hash = $2, must_change_password = false, credential_changed_at = now() where id = $1', [user.id, hashSecret(next)])
  await q.query('delete from sessions where user_id = $1 and token_hash is distinct from $2', [user.id, keepToken ?? null])
  await audit(q, user.id, 'security.password.change', 'app_user', user.id)
}

export async function teacherAccounts(q: Queryable, user: SessionUser) {
  admin(user)
  return q.query<{ id: string; username: string; display_name: string; must_change_password: boolean; credential_changed_at: string | null }>(
    "select id, username, display_name, must_change_password, credential_changed_at from app_users where role = 'teacher' and active order by display_name")
}

let ready = false
/** Migration 070 applied? (Columns, so checked through the catalog; cached once true.) */
export async function securityReady(q: Queryable) {
  if (ready) return true
  const [r] = await q.query<{ n: number }>("select count(*)::int as n from information_schema.columns where table_name = 'app_users' and column_name = 'must_change_password'")
  ready = (r?.n ?? 0) > 0
  return ready
}
export async function mustChangePassword(q: Queryable, userId: string) {
  if (!(await securityReady(q))) return false
  const [r] = await q.query<{ m: boolean }>('select must_change_password as m from app_users where id = $1', [userId])
  return !!r?.m
}
