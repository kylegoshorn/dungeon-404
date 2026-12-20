// Name-based and crawler-name student sign-in: reserve, verify, finalize (P2-F). No Next.js imports.
//
//   reserve   short transaction: one pending row per bucket, or "locked", or a bounded wait outside any transaction
//             ending in "busy" (never counted)
//   verify    asynchronous scrypt, at most SCRYPT_CONCURRENCY at once per process, with NO transaction, lock or
//             connection held
//   finalize  one transaction: every verified candidate re-read FOR SHARE in id order and unchanged (PIN hash, active,
//             student role, crawler name), this attempt's reservation still live, then the session row is inserted
//             and the reservation is settled by exact row id
//
// Refund matrix (authoritative, P2-F authorization):
//   exactly one match, confirmed, session created ........ everything refunded
//   exactly one match, demo confirmation failed ........... network + matched account kept; other candidates refunded
//   several matches (identical PINs) ...................... network kept; every candidate account refunded
//   no match .............................................. network + every candidate account kept
//   more than 12 same-name candidates ..................... network only (no account reserved, nobody verified)
//   unknown name .......................................... unchanged: the typed-name bucket (crawler path) + network
//   crash, interruption or finalize failure ............... fail closed: one failure per reserved bucket; a killed
//                                                           request's rows expire into failures after 30 s
//   busy (before any reservation) ......................... nothing recorded
//   credential/status changed before finalize ............. no session; network + matched account kept
//   reservation expired before finalize ................... no session; every reserved bucket kept
import { cleanFirstName, cleanLastInitial } from '../identity.ts'
import { admitHashJobs, DUMMY_HASH, verifySecret, verifySecretAsync } from '../secrets.ts'
import type { Db } from '../db.ts'
import { MAX_CANDIDATES, pruneAttempts, reservationLive, reserve, settle, studentBucket, type Reservation } from './login-locks.ts'
import { insertSessionRow } from './sessions.ts'

export function studentSignInName(first: string, initial: string) {
  return { first: cleanFirstName(first).toLowerCase(), initial: cleanLastInitial(initial).toLowerCase() }
}

/** Pure helper kept for tests: the one candidate a PIN matches, or null when none or several match. */
export function uniquePinMatch<T extends { password_hash: string }>(candidates: T[], pin: string): T | null {
  const matches = candidates.filter(c => verifySecret(c.password_hash, pin))
  return matches.length === 1 ? matches[0] : null
}

export type StudentCandidate = { id: string; password_hash: string; crawler_name: string }
export type StudentSignIn<T> =
  | { status: 'matched'; student: T }
  | { status: 'invalid'; reason?: 'confirm' | 'changed' | 'expired' }
  | { status: 'ineligible'; student: T }
  | { status: 'locked' }
  | { status: 'busy' }
export type SignInOptions<T> = {
  /** Crawler-name path: the typed name, charged when no account has that name. */
  fallbackName?: string
  /** Extra secret for the uniquely matched account (the demonstration passcode). Failing it is a counted failure. */
  confirm?: (student: T) => boolean
  /** Not a secret check: an account that may not use PIN sign-in on this deployment. No session, nothing counted. */
  eligible?: (student: T) => boolean
  /** sha256 of the new session token; the session row is inserted only if every check passes. */
  tokenHash: string
  /** Test seam: runs after verification and before finalize. */
  beforeFinalize?: () => Promise<void>
}

export async function signInStudent<T extends StudentCandidate>(db: Db, candidates: T[], pin: string, network: string, opts: SignInOptions<T>): Promise<StudentSignIn<T>> {
  // Decision 7: an oversized same-name group is never resolved by PIN and charges only the network.
  const oversized = candidates.length > MAX_CANDIDATES
  const list = oversized ? [] : candidates
  const accounts = list.length ? list.map(c => studentBucket(c.crawler_name)) : !oversized && opts.fallbackName ? [studentBucket(opts.fallbackName)] : []
  const buckets = [...new Set([network, ...accounts])].sort()

  const release = admitHashJobs(Math.max(1, list.length))
  if (!release) return { status: 'busy' }
  let res: Awaited<ReturnType<typeof reserve>>
  try { res = await reserve(db, buckets, network) } catch (e) { release(); throw e }
  if (res === 'locked' || res === 'busy') { release(); return { status: res } }
  const reservation = res

  let matches: T[]
  try {
    const ok = list.length ? await Promise.all(list.map(c => verifySecretAsync(c.password_hash, pin))) : (await verifySecretAsync(DUMMY_HASH, pin), [])
    matches = list.filter((_, i) => ok[i])
    release()
    await opts.beforeFinalize?.()
  } catch (e) {
    release()
    await failClosed(db, reservation, buckets)
    throw e
  }

  if (matches.length === 1) {
    const [match] = matches
    const own = studentBucket(match.crawler_name)
    if (opts.confirm && !opts.confirm(match)) {
      await db.tx(q => settle(q, reservation, [network, own]))
      return { status: 'invalid', reason: 'confirm' }
    }
    if (opts.eligible && !opts.eligible(match)) {
      await db.tx(q => settle(q, reservation, []))
      return { status: 'ineligible', student: match }
    }
    let outcome: 'matched' | 'changed' | 'expired'
    try { outcome = await finalize(db, reservation, buckets, list, match, network, opts.tokenHash) }
    catch (e) { await failClosed(db, reservation, buckets); throw e }
    return outcome === 'matched' ? { status: 'matched', student: match } : { status: 'invalid', reason: outcome }
  }
  // Identical PINs never sign in; the network keeps the failure, the accounts are not charged.
  await db.tx(q => settle(q, reservation, matches.length > 1 ? [network] : buckets))
  await pruneAttempts(db)
  return { status: 'invalid' }
}

/** One failure per reserved bucket. If even this fails, the pending rows expire into failures after the TTL. */
const failClosed = (db: Db, res: Reservation, buckets: string[]) => db.tx(q => settle(q, res, buckets)).catch(() => {})

async function finalize<T extends StudentCandidate>(db: Db, res: Reservation, buckets: string[], list: T[], match: T, network: string, tokenHash: string) {
  return db.tx(async q => {
    const ids = [...new Set(list.map(c => c.id))].sort()
    const rows = await q.query<{ id: string; password_hash: string; active: boolean; role: string; crawler_name: string }>(
      `select u.id, u.password_hash, u.active, u.role, coalesce(s.crawler_name, u.username) as crawler_name
       from app_users u left join students s on s.user_id = u.id where u.id = any($1::uuid[]) order by u.id for share of u`, [ids])
    const now = new Map(rows.map(r => [r.id, r]))
    // Every verified candidate, not only the match: a peer whose PIN became identical makes the PIN ambiguous again.
    const unchanged = list.every(c => {
      const r = now.get(c.id)
      return !!r && r.active && r.role === 'student' && r.password_hash === c.password_hash && r.crawler_name === c.crawler_name
    })
    if (!unchanged) { await settle(q, res, [network, studentBucket(match.crawler_name)]); return 'changed' as const }
    if (!(await reservationLive(q, res))) { await settle(q, res, buckets); return 'expired' as const }
    await insertSessionRow(q, tokenHash, match.id)
    await settle(q, res, [])
    return 'matched' as const
  })
}
