// Convergence H: access-code upgrades, sign-in lockout management and teacher-account recovery.
// Every change is audited. Nothing here silently invalidates an account: legacy 4–5 digit codes keep
// working until a teacher replaces them, and every replacement is shown to the teacher exactly once.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom, assertStudents } from '../access.ts'
import { audit, GameError } from '../game/engine.ts'
import { admitHashJobs, hashSecretAsync, tempPassword, verifySecretAsync } from '../secrets.ts'
import { markSixDigit, pinPolicyReady, PIN_STATUS_SQL, prepareNewPins, prepareStudentPin, type PinStatus } from './pin-policy.ts'
import { ACCOUNT_LIMIT, lockBuckets, lockStudentAccounts, lockUserRow, NETWORK_LIMIT, studentBucket, WINDOW_MINUTES } from './login-locks.ts'

// P2-F: every credential change hashes BEFORE its write transaction (prepare*), then changes the credential inside a
// short transaction that follows the lock order in login-locks.ts. Changing a credential deletes the account's
// sessions; a sign-in verified against the old credential cannot create a new one (see sessions.ts, student-sign-in.ts).

export const STUDENT_LOCK = { max: ACCOUNT_LIMIT, minutes: WINDOW_MINUTES }
export const STAFF_LOCK = { max: 10, minutes: 10 }
export { studentBucket }
export const staffBucket = (username: string) => `staff-name:${username.trim().toLowerCase().slice(0, 32)}`

const staff = (u: SessionUser) => { if (u.role !== 'teacher' && u.role !== 'admin') throw new GameError('Staff authorization required', 403) }
const admin = (u: SessionUser) => { if (u.role !== 'admin') throw new GameError('Administrator authorization required', 403) }

/** Called after a successful student sign-in. Records (never blocks) a legacy short code. */
/**
 * After a successful sign-in with a short code. `verifiedHash` is the stored hash the code was verified against: the
 * marker is written only while the account still has THAT credential, so a slow legacy sign-in that finishes after a
 * teacher replaced the PIN cannot flag the new credential (P2-H review L-1; every replacement writes a new salted hash).
 */
export async function noteStudentCode(q: Queryable, userId: string, code: string, verifiedHash: string) {
  if (code.length < 6) await q.query('update app_users set short_code_seen_at = coalesce(short_code_seen_at, now()) where id = $1 and password_hash = $2', [userId, verifiedHash])
}

export type SecurityRow = { id: string; name: string; crawler: string; shortCode: boolean; locked: boolean; attempts: number; pin: PinStatus }
/** One class's sign-in status: who still uses a short code, who is currently locked out. */
export async function classSecurity(q: Queryable, user: SessionUser, classroomId: string): Promise<SecurityRow[]> {
  staff(user); await assertClassroom(q, user, classroomId)
  const pinSql = (await pinPolicyReady(q)) ? PIN_STATUS_SQL : `case when u.is_demo then 'demo' when u.short_code_seen_at is not null then 'legacy-short' else 'unknown' end`
  const rows = await q.query<{ id: string; name: string; crawler: string; short: boolean; attempts: number; pin: PinStatus }>(
    `select s.user_id as id, s.real_name as name, s.crawler_name as crawler, u.short_code_seen_at is not null as short, ${pinSql} as pin,
       (select count(*)::int from login_attempts a where a.bucket = 'student-name:' || lower(s.crawler_name) and a.attempted_at > now() - make_interval(mins => $2::int)) as attempts
     from students s join app_users u on u.id = s.user_id where s.classroom_id = $1 and u.active order by s.real_name`, [classroomId, STUDENT_LOCK.minutes])
  return rows.map(r => ({ id: r.id, name: r.name, crawler: r.crawler, shortCode: r.short, attempts: r.attempts, locked: r.attempts >= STUDENT_LOCK.max, pin: r.pin }))
}

export type PinReadiness = { real: number; sixDigit: number; legacyShort: number; unknown: number; needsReplacement: number }
/**
 * P2-H launch readiness: active real (non-demo) student accounts in this staff member's classes (every class for an
 * administrator) by PIN status. Classroom launch requires needsReplacement = 0. Null until migration 080 is applied.
 */
export async function pinReadiness(q: Queryable, user: SessionUser): Promise<PinReadiness | null> {
  staff(user)
  if (!(await pinPolicyReady(q))) return null
  const [r] = await q.query<{ real: number; six: number; short: number; unknown: number }>(`select count(*)::int as real,
      count(*) filter (where u.pin_six_digit_at is not null)::int as six,
      count(*) filter (where u.pin_six_digit_at is null and u.short_code_seen_at is not null)::int as short,
      count(*) filter (where u.pin_six_digit_at is null and u.short_code_seen_at is null)::int as unknown
    from students s join app_users u on u.id = s.user_id join classrooms c on c.id = s.classroom_id
    where u.role = 'student' and u.active and not u.is_demo and ($1 = 'admin' or c.teacher_id = $2)`, [user.role, user.id])
  return { real: r.real, sixDigit: r.six, legacyShort: r.short, unknown: r.unknown, needsReplacement: r.short + r.unknown }
}

/** Clear a student's sign-in lockout (the per-name attempt window). The device/IP limit is untouched. */
export async function clearStudentLockout(q: Queryable, user: SessionUser, studentId: string, reason: string) {
  staff(user); await assertStudents(q, user, [studentId])
  const why = reason.trim().slice(0, 200)
  if (!why) throw new GameError('Enter a reason for clearing the lockout')
  const [s] = await q.query<{ crawler_name: string }>('select crawler_name from students where user_id = $1', [studentId])
  // Same advisory lock as sign-in reservations, so a clear and a count never interleave. Deletes counted failures of
  // this account only: in-flight reservations (pending rows) and every other account and network are untouched.
  await lockBuckets(q, [studentBucket(s.crawler_name)])
  const cleared = await q.query('delete from login_attempts where bucket = $1 returning 1', [studentBucket(s.crawler_name)])
  await audit(q, user.id, 'security.lockout.clear', 'student', studentId, { attempts: cleared.length, reason: why })
  return { cleared: cleared.length }
}

// ── P2-G: administrator network recovery ───────────────────────────────────────────────────────────────────

/** Student sign-in network buckets are exactly `student:<address>`; account buckets are `student-name:...`. */
const NETWORK_PREFIX = 'student:'
/** Networks with at least this many counted failures in the window are listed (a quarter of the limit). */
export const NETWORK_WATCH = Math.ceil(NETWORK_LIMIT / 4)
export const NETWORK_LOCK = { max: NETWORK_LIMIT, minutes: WINDOW_MINUTES, watch: NETWORK_WATCH }

/** Display form of a network: never the full address (IPv4 a.b.x.x; IPv6 first two groups; anything else shortened). */
export function maskNetwork(bucket: string) {
  const addr = bucket.startsWith(NETWORK_PREFIX) ? bucket.slice(NETWORK_PREFIX.length) : bucket
  const v4 = addr.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/)
  if (v4) return `${v4[1]}.${v4[2]}.x.x`
  if (addr.includes(':')) return `${addr.split(':').slice(0, 2).join(':')}:…`
  if (addr === 'local' || addr === 'unknown') return addr
  return addr.length > 4 ? `${addr.slice(0, 4)}…` : '…'
}

export type NetworkRow = { ref: string; network: string; failures: number; locked: boolean; recoversInMinutes: number | null }
/**
 * Administrator view: student sign-in networks with at least NETWORK_WATCH counted failures in the current window.
 * `ref` is the id of the network's newest counted failure row: an opaque server-side reference (no address is sent to
 * the browser). Estimated recovery = when the oldest failures leave the window so the count drops below the limit.
 */
export async function lockedNetworks(q: Queryable, user: SessionUser): Promise<NetworkRow[]> {
  admin(user)
  const rows = await q.query<{ bucket: string; ref: string; failures: number; recovers_in: number | null }>(
    `with f as (
       select id, bucket, attempted_at, row_number() over (partition by bucket order by attempted_at, id) as k, count(*) over (partition by bucket) as n
       from login_attempts where left(bucket, ${NETWORK_PREFIX.length}) = $1 and attempted_at > now() - make_interval(mins => $2::int))
     select bucket, max(id)::text as ref, n::int as failures,
       ceil(extract(epoch from (max(case when k = n - $3::int + 1 then attempted_at end) + make_interval(mins => $2::int) - now())) / 60)::int as recovers_in
     from f group by bucket, n having n >= $4::int order by n desc, bucket limit 20`,
    [NETWORK_PREFIX, WINDOW_MINUTES, NETWORK_LIMIT, NETWORK_WATCH])
  return rows.map(r => ({ ref: r.ref, network: maskNetwork(r.bucket), failures: r.failures, locked: r.failures >= NETWORK_LIMIT, recoversInMinutes: r.failures >= NETWORK_LIMIT ? Math.max(1, r.recovers_in ?? 1) : null }))
}

export type NetworkRecovery = { ref: string; reason: string; confirm: boolean; expected?: number }
/**
 * Administrator only: clear the counted failures of ONE student sign-in network. The network is identified by a
 * reference to one of its own counted failure rows (validated here, server-side). Under the network's sign-in advisory
 * lock, deletes rows whose bucket is exactly that network: pending reservations (`pending:student:...`), every other
 * network, individual student account buckets and staff buckets are never matched. The limits are unchanged; there is
 * no clear-all. Audited with the masked network, the reason, the number cleared and the result.
 */
export async function clearNetworkLockout(q: Queryable, user: SessionUser, input: NetworkRecovery) {
  admin(user)
  if (input.confirm !== true) throw new GameError('Confirm the network recovery before clearing')
  const why = typeof input.reason === 'string' ? input.reason.trim() : ''
  if (why.length < 5 || why.length > 200 || /[\u0000-\u001f\u007f]/.test(why)) throw new GameError('Enter a reason of 5 to 200 characters (recorded in the audit log)')
  const ref = typeof input.ref === 'string' ? input.ref : ''
  if (!/^[1-9]\d{0,18}$/.test(ref)) throw new GameError('Choose a network from the list')
  // P2-H Part 6: the request also carries the failure count the administrator saw and confirmed. A reference that is
  // stale (row gone, outside the window, or no longer the newest failure) or a count that changed is refused, so a
  // clear never applies to a network state the administrator did not review.
  const expected = input.expected
  if (typeof expected !== 'number' || !Number.isInteger(expected) || expected < 1 || expected > 100000) throw new GameError('Refresh the page and choose the network again')
  const STALE = 'This network changed since the page loaded. Refresh the page and review it again.'
  const [first] = await q.query<{ bucket: string }>(`select bucket from login_attempts where id = $1::bigint and left(bucket, ${NETWORK_PREFIX.length}) = $2`, [ref, NETWORK_PREFIX])
  if (!first) throw new GameError('That network has no counted sign-in failures now. Refresh the page.', 404)
  await lockBuckets(q, [first.bucket])                        // the same lock sign-in reservations take for this network
  // Re-validated under the lock (a sign-in or another clear may have finished while we waited for it).
  const [now] = await q.query<{ present: boolean; recent: boolean; newest: string | null; failures: number }>(
    `select exists(select 1 from login_attempts where id = $1::bigint and bucket = $2) as present,
       exists(select 1 from login_attempts where id = $1::bigint and bucket = $2 and attempted_at > now() - make_interval(mins => $3::int)) as recent,
       (select max(id)::text from login_attempts where bucket = $2 and attempted_at > now() - make_interval(mins => $3::int)) as newest,
       (select count(*)::int from login_attempts where bucket = $2 and attempted_at > now() - make_interval(mins => $3::int)) as failures`,
    [ref, first.bucket, WINDOW_MINUTES])
  if (!now.present || !now.recent) throw new GameError('That network has no counted sign-in failures now. Refresh the page.', 404)
  if (now.newest !== ref || now.failures !== expected) throw new GameError(STALE, 409)
  const row = first
  const network = maskNetwork(row.bucket)
  // Exactly the reviewed failures: counted rows of this network inside the window (older rows no longer count anyway
  // and are pruned by housekeeping), so the audited number always equals the number the administrator confirmed.
  const cleared = (await q.query('delete from login_attempts where bucket = $1 and attempted_at > now() - make_interval(mins => $2::int) returning 1', [row.bucket, WINDOW_MINUTES])).length
  const result = cleared ? 'cleared' : 'already-clear'
  await audit(q, user.id, 'security.network.clear', 'network', network, { network, attempts: cleared, reason: why, result })
  return { network, cleared, result }
}

/** New codes, hashed outside any transaction. One entry per distinct student (at most 200). */
export type PreparedCode = { id: string; code: string; hash: string }
export async function prepareStudentCodes(studentIds: string[]): Promise<PreparedCode[]> {
  const ids = [...new Set(studentIds)].sort().slice(0, 200)
  // P2-H: six-digit CSPRNG PINs, hashed in bounded chunks through the shared hashing admission, no transaction open.
  const pins = await prepareNewPins(ids.length)
  return ids.map((id, i) => ({ id, code: pins[i].code, hash: pins[i].hash }))
}

/**
 * Replace access codes with new random 6-digit codes. Returns each new code once, for the teacher to
 * hand out; only the hash is stored and the audit log never contains a code. Old sessions are signed out.
 * `prepared` comes from prepareStudentCodes, called before the transaction.
 */
export async function replaceStudentCodes(q: Queryable, user: SessionUser, studentIds: string[], prepared: PreparedCode[], opts: { confirm?: boolean } = {}) {
  staff(user)
  const ids = [...new Set(studentIds)].sort().slice(0, 200)
  if (!ids.length) throw new GameError('Choose at least one student')
  // P2-H: replacing more than one student's PIN needs an explicit confirmation in the request itself (the browser
  // confirmation dialog alone is not trusted).
  if (ids.length > 1 && opts.confirm !== true) throw new GameError('Confirm the replacement of every selected student’s PIN')
  const byId = new Map(prepared.map(p => [p.id, p]))
  if (ids.some(id => !byId.has(id))) throw new GameError('New codes were not prepared for every student')
  await assertStudents(q, user, ids)
  const locked = await lockStudentAccounts(q, ids)                      // advisory (sorted), then rows by id
  const names = await q.query<{ id: string; name: string; crawler: string }>(
    'select user_id as id, real_name as name, crawler_name as crawler from students where user_id = any($1::uuid[]) order by user_id', [ids])
  if (names.length !== ids.length || locked.some(r => r.role !== 'student')) throw new GameError('Student not found', 404)
  const out: { id: string; name: string; crawler: string; code: string }[] = []
  for (const s of names) {
    const p = byId.get(s.id)!
    await q.query('update app_users set password_hash = $2, short_code_seen_at = null, credential_changed_at = now() where id = $1', [s.id, p.hash])
    await q.query('delete from sessions where user_id = $1', [s.id])
    await q.query('delete from login_attempts where bucket = $1', [studentBucket(s.crawler)])
    out.push({ id: s.id, name: s.name, crawler: s.crawler, code: p.code })
  }
  await markSixDigit(q, ids)
  await audit(q, user.id, 'security.code.replace', 'student', ids.length === 1 ? ids[0] : 'bulk', { count: ids.length, studentIds: ids })
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** A teacher-chosen code for one student, validated and hashed outside any transaction. */
export async function prepareStudentCode(code: unknown) {
  // P2-H: exactly six digits (leading zeros kept), validated here on the server; hashed with bounded admission.
  return { hash: (await prepareStudentPin(code)).hash }
}
/** Individual student code change (Student tools). The caller authorizes; old sessions are signed out. */
export async function setStudentCode(q: Queryable, studentId: string, prepared: { hash: string }) {
  const [row] = await lockStudentAccounts(q, [studentId])
  if (!row || row.role !== 'student') throw new GameError('Student not found', 404)
  await q.query('update app_users set password_hash = $2 where id = $1', [studentId, prepared.hash])
  if (await securityReady(q)) await q.query('update app_users set short_code_seen_at = null, credential_changed_at = now() where id = $1', [studentId])
  await markSixDigit(q, [studentId])
  await q.query('delete from sessions where user_id = $1', [studentId])
}

/** One-time temporary password, hashed outside any transaction. */
export async function prepareTeacherRecovery() { const temp = tempPassword(); return { temp, hash: await hashSecretAsync(temp) } }

/** Administrator-authorized recovery of a teacher account: one-time temporary password, sessions revoked. */
export async function recoverTeacher(q: Queryable, user: SessionUser, teacherId: string, reason: string, prepared: { temp: string; hash: string }) {
  admin(user)
  const why = reason.trim().slice(0, 200)
  if (!why) throw new GameError('Enter the reason and how the teacher’s identity was confirmed')
  if (teacherId === user.id) throw new GameError('Use Change password for your own account')
  const t = await lockUserRow(q, teacherId)
  if (!t || t.role !== 'teacher') throw new GameError('Teacher account not found', 404)
  await q.query('update app_users set password_hash = $2, must_change_password = true, credential_changed_at = now() where id = $1', [teacherId, prepared.hash])
  await q.query('delete from sessions where user_id = $1', [teacherId])
  await q.query('delete from login_attempts where bucket = $1', [staffBucket(t.username)])
  await audit(q, user.id, 'security.teacher.recover', 'app_user', teacherId, { reason: why })
  return { username: t.username, temporaryPassword: prepared.temp }
}

/** Own password change, step 1 (no transaction): check the current password and hash the new one. */
export async function prepareOwnPassword(q: Queryable, user: SessionUser, current: string, next: string) {
  if (user.role !== 'team_teacher') staff(user)
  const [u] = await q.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [user.id])
  const release = admitHashJobs(2)
  if (!release) throw new GameError('The server is busy. Try again in a few seconds.')
  try {
    if (!u || !(await verifySecretAsync(u.password_hash, current))) throw new GameError('Current password is incorrect')
    if (next.length < 12 || next.length > 200) throw new GameError('Choose a password of at least 12 characters')
    if (next === current) throw new GameError('Choose a different password')
    return { verifiedHash: u.password_hash, hash: await hashSecretAsync(next) }
  } finally { release() }
}
/** Own password change, step 2 (short transaction). Refused if the password changed since step 1. Other sessions are signed out. */
export async function changeOwnPassword(q: Queryable, user: SessionUser, prepared: { verifiedHash: string; hash: string }, keepToken?: string) {
  if (user.role !== 'team_teacher') staff(user)
  await lockUserRow(q, user.id)
  const [u] = await q.query<{ password_hash: string }>('select password_hash from app_users where id = $1 and active', [user.id])
  if (!u || u.password_hash !== prepared.verifiedHash) throw new GameError('Your password was just changed elsewhere. Sign in again.')
  await q.query('update app_users set password_hash = $2, must_change_password = false, credential_changed_at = now() where id = $1', [user.id, prepared.hash])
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
