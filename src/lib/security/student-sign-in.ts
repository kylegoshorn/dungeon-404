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
//   busy (wait timeout, or hash capacity full) ............ nothing recorded (own live reservations refunded by id)
//   matched account changed before finalize ............... no session; network + matched account kept
//   only a same-name peer changed before finalize ......... no session; network kept, accounts refunded
//   reservation expired before finalize ................... no session; every reserved bucket kept
//   same-name group changed before finalize (P2-H) ........ no session; network kept, accounts refunded (a new,
//                                                           reactivated or renamed member, or the group grew past 12)
import { cleanFirstName, cleanLastInitial } from '../identity.ts'
import { admitHashJobs, DUMMY_HASH, hashRoomFor, verifySecret, verifySecretAsync } from '../secrets.ts'
import type { Db } from '../db.ts'
import { MAX_CANDIDATES, pruneAttempts, reservationLive, reserve, settle, studentBucket, type Reservation } from './login-locks.ts'
import { insertSessionRow } from './sessions.ts'
import { groupKey, lockNameGroupShared, nameCandidates } from './name-group.ts'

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
  /**
   * Name path (P2-H): the cleaned, lowercase name the candidates were selected by. Finalize then takes the group's
   * shared advisory lock and re-reads the COMPLETE active group; any member that was not verified (created, reactivated
   * or renamed in) or a group larger than MAX_CANDIDATES refuses the session. See name-group.ts.
   */
  group?: { first: string; initial: string }
  /** Test seam: runs after verification and before finalize. */
  beforeFinalize?: () => Promise<void>
  /** Test seam: runs inside the finalize transaction after every check and before the session row is inserted. */
  inFinalize?: () => Promise<void>
}

export async function signInStudent<T extends StudentCandidate>(db: Db, candidates: T[], pin: string, network: string, opts: SignInOptions<T>): Promise<StudentSignIn<T>> {
  // Decision 7: an oversized same-name group is never resolved by PIN and charges only the network.
  const oversized = candidates.length > MAX_CANDIDATES
  const list = oversized ? [] : candidates
  const accounts = list.length ? list.map(c => studentBucket(c.crawler_name)) : !oversized && opts.fallbackName ? [studentBucket(opts.fallbackName)] : []
  const buckets = [...new Set([network, ...accounts])].sort()

  // Hashing capacity is claimed only AFTER the reservation, so an attempt waiting (up to WAIT_MAX_MS) for same-name
  // in-flight attempts holds no hash slot and cannot starve unrelated sign-ins. A cheap pre-check skips the database
  // when the hash queue is already full (nothing recorded); admission itself is decided after reserve().
  const jobs = Math.max(1, list.length)
  if (!hashRoomFor(jobs)) return { status: 'busy' }
  const res = await reserve(db, buckets, network)
  if (res === 'locked' || res === 'busy') return { status: res }
  const reservation = res
  const release = admitHashJobs(jobs)
  if (!release) {
    // Capacity rejected after reserving: refund this attempt's OWN live rows by exact id (settle never touches other
    // rows, and an own row that already expired stays a failure). No PIN was checked, so nothing is counted.
    await db.tx(q => settle(q, reservation, [])).catch(() => {})
    return { status: 'busy' }
  }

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
    try { outcome = await finalize(db, reservation, buckets, list, match, network, opts) }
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

async function finalize<T extends StudentCandidate>(db: Db, res: Reservation, buckets: string[], list: T[], match: T, network: string, opts: SignInOptions<T>) {
  return db.tx(async q => {
    const ids = [...new Set(list.map(c => c.id))].sort()
    if (opts.group) {
      // Level 0 of the lock order: membership writes hold this key exclusively until they commit, so the group read
      // below is the committed group and cannot gain a member before this transaction ends.
      await lockNameGroupShared(q, groupKey(opts.group.first, opts.group.initial))
      const verified = new Set(ids)
      const group = await nameCandidates(q, opts.group.first, opts.group.initial)
      if (group.length > MAX_CANDIDATES || group.some(g => !verified.has(g.id))) {
        // The PIN was checked against a group that no longer exists. Nothing about the matched account changed, so
        // this mirrors "only a same-name peer changed": network kept, accounts refunded, no session.
        await settle(q, res, [network])
        return 'changed' as const
      }
    }
    const rows = await q.query<{ id: string; password_hash: string; active: boolean; role: string; crawler_name: string }>(
      `select u.id, u.password_hash, u.active, u.role, coalesce(s.crawler_name, u.username) as crawler_name
       from app_users u left join students s on s.user_id = u.id where u.id = any($1::uuid[]) order by u.id for share of u`, [ids])
    const now = new Map(rows.map(r => [r.id, r]))
    // Every verified candidate, not only the match: a peer whose PIN became identical makes the PIN ambiguous again.
    const unchanged = list.every(c => {
      const r = now.get(c.id)
      return !!r && r.active && r.role === 'student' && r.password_hash === c.password_hash && r.crawler_name === c.crawler_name
    })
    if (!unchanged) {
      // Stale attempt: no session. If the matched account itself changed (new PIN, deactivated, renamed, role), keep
      // network + matched account, as before. If ONLY a same-name peer changed while the matched account is exactly as
      // verified, the PIN was proven correct for an account that did not change: keep the network failure (the attempt
      // still produced no session) and do not charge the student's own account for a staff action on a peer. This
      // mirrors the identical-PIN row of the matrix (network kept, accounts refunded) and never creates a session.
      const m = now.get(match.id)
      const matchUnchanged = !!m && m.active && m.role === 'student' && m.password_hash === match.password_hash && m.crawler_name === match.crawler_name
      await settle(q, res, matchUnchanged ? [network] : [network, studentBucket(match.crawler_name)])
      return 'changed' as const
    }
    if (!(await reservationLive(q, res))) { await settle(q, res, buckets); return 'expired' as const }
    await opts.inFinalize?.()
    await insertSessionRow(q, opts.tokenHash, match.id)
    await settle(q, res, [])
    return 'matched' as const
  })
}
