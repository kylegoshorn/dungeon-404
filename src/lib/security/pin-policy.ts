// P2-H: the six-digit student PIN policy (no Next.js imports).
//
//   * Real student PINs are EXACTLY six numeric digits, from a CSPRNG, leading zeros kept (a PIN is a string, never a
//     number), and never a trivial pattern (000000, 123456, 987654, ...).
//   * Every path that creates or resets a student credential validates server-side with assertStudentPin or generates
//     with newStudentPin; four- and five-digit PINs are refused there.
//   * Existing legacy 4–5 digit PINs keep working at sign-in until replaced (no credential is invalidated without the
//     approved replacement plan); migration 080 records which accounts are KNOWN to be compliant.
//   * The fictional demo PIN (4040) exists only on is_demo accounts created by the demo seed; no creation or reset path
//     can set it, and demo accounts are excluded from the launch-readiness count only because they are fictional.
import crypto from 'node:crypto'
import type { Queryable } from '../db.ts'
import { GameError } from '../game/engine.ts'
import { admitHashJobs, hashSecretAsync, weakCode } from '../secrets.ts'

export const STUDENT_PIN = /^\d{6}$/
export const PIN_RULE = 'Student PINs are exactly 6 digits (leading zeros allowed) and not a simple pattern like 123456 or 000000'

/** Six random digits from the operating system CSPRNG, uniformly over 000000–999999, weak patterns skipped. */
export function newStudentPin() {
  for (;;) { const c = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0'); if (!weakCode(c)) return c }
}

/** Server-side validation for every teacher- or administrator-chosen student PIN. */
export function assertStudentPin(code: unknown): string {
  if (typeof code !== 'string' || !STUDENT_PIN.test(code) || weakCode(code)) throw new GameError(PIN_RULE)
  return code
}

let ready = false
/** Migration 080 applied? Cached once true (like securityReady); every write below is skipped until it is. */
export async function pinPolicyReady(q: Queryable) {
  if (ready) return true
  const [r] = await q.query<{ n: number }>("select count(*)::int as n from information_schema.columns where table_name = 'app_users' and column_name = 'pin_six_digit_at'")
  ready = (r?.n ?? 0) > 0
  return ready
}

/** The accounts' PINs were just set by a path that generated or validated exactly six digits. */
export async function markSixDigit(q: Queryable, userIds: string[]) {
  if (!userIds.length || !(await pinPolicyReady(q))) return
  await q.query('update app_users set pin_six_digit_at = now() where id = any($1::uuid[])', [userIds])
}

/**
 * After a SUCCESSFUL sign-in, the typed PIN's length is known (it matched). Six digits: the account is compliant.
 * Anything else: legacy (also flagged by short_code_seen_at for 4–5 digits). Nothing about the PIN itself is stored.
 *
 * `verifiedHash` is the stored hash the typed PIN was verified against (P2-H review L-1). This runs after the session
 * transaction, so a teacher may have replaced the PIN in between; every replacement writes a new salted hash, so the
 * `password_hash = verifiedHash` guard makes a stale sign-in a no-op instead of overwriting the newer credential's
 * metadata (e.g. clearing pin_six_digit_at that markSixDigit just set for a new six-digit PIN).
 */
export async function notePinLength(q: Queryable, userId: string, typed: string, verifiedHash: string) {
  if (!(await pinPolicyReady(q))) return
  if (STUDENT_PIN.test(typed)) await q.query('update app_users set pin_six_digit_at = coalesce(pin_six_digit_at, now()) where id = $1 and password_hash = $2', [userId, verifiedHash])
  else await q.query('update app_users set pin_six_digit_at = null where id = $1 and password_hash = $2', [userId, verifiedHash])
}

export type PinStatus = 'six-digit' | 'legacy-short' | 'unknown' | 'demo'
/** SQL expression (u = app_users) for an account's PIN status; requires migrations 070 and 080. */
export const PIN_STATUS_SQL = `case when u.is_demo then 'demo' when u.pin_six_digit_at is not null then 'six-digit'
  when u.short_code_seen_at is not null then 'legacy-short' else 'unknown' end`

// ── P2-H / Part 5: credential hashing for creation and replacement, never inside a transaction ──────────────────
// Bulk work hashes in small sequential chunks, each admitted through the same per-process admission bound sign-in
// uses (admitHashJobs), so a 150-student import never queues more than CHUNK hashes ahead of a student's sign-in.

export type PreparedPin = { code: string; hash: string }
export const PIN_HASH_CHUNK = 8
const BUSY_WAIT_MS = 3000

async function admit(jobs: number) {
  const until = performance.now() + BUSY_WAIT_MS
  for (;;) {
    const release = admitHashJobs(jobs)
    if (release) return release
    if (performance.now() > until) throw new GameError('The server is busy. Try again in a few seconds.')
    await new Promise(r => setTimeout(r, 20))
  }
}

/** Hash already-validated PINs (call OUTSIDE any transaction). Order is preserved. */
export async function hashPins(codes: string[]): Promise<PreparedPin[]> {
  const out: PreparedPin[] = []
  for (let i = 0; i < codes.length; i += PIN_HASH_CHUNK) {
    const part = codes.slice(i, i + PIN_HASH_CHUNK)
    const release = await admit(part.length)
    try { out.push(...await Promise.all(part.map(async code => ({ code, hash: await hashSecretAsync(code) })))) } finally { release() }
  }
  return out
}
/** A teacher- or administrator-chosen PIN: validated server-side (exactly six digits), then hashed. */
export async function prepareStudentPin(code: unknown) { return (await hashPins([assertStudentPin(code)]))[0] }
/** n new random six-digit PINs, hashed. */
export function prepareNewPins(n: number) { return hashPins(Array.from({ length: n }, newStudentPin)) }
