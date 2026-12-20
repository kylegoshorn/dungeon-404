// Shared helpers for the P2-F authentication concurrency harness (tests/auth-concurrency.test.ts).
// Fictional data only. Real-PostgreSQL scenarios need TEST_DATABASE_URL pointing at a THROWAWAY local server
// (scripts/throwaway-postgres.sh); never point it at a hosted or shared project.
import { emptyDb, freshDb } from './helpers.ts'
import { hashSecret } from '../src/lib/seed.ts'
import * as signInModule from '../src/lib/security/student-sign-in.ts'
import type { Db, Queryable } from '../src/lib/db.ts'

export const REAL_PG = !!process.env.TEST_DATABASE_URL
/** `skip` value for scenarios that need true parallelism (PGlite runs every transaction one at a time). */
export const NEEDS_PG: string | false = REAL_PG ? false : 'requires TEST_DATABASE_URL (throwaway local PostgreSQL; see docs/AUTH_CONCURRENCY_TESTS.md)'
/** `todo` value for assertions that describe P2-F behavior. They run and report, but do not fail the suite until P2-F lands. */
export const P2F_PENDING = 'P2-F pending: expected to fail against f627162; remove this marker when reserve → verify → finalize is implemented'

/**
 * P2-F contract these tests expect (see the Spec A plan). Until it exists the harness uses the current flow.
 *   finalizeStudentSignIn(db, attempt, tokenHash): Promise<boolean>
 *     Creates the session only if the matched account is still an active student with the same password hash
 *     (FOR SHARE recheck) and refunds the attempt's reservation in the same transaction. Returns false otherwise.
 *   verifySecretAsync(stored, given): Promise<boolean>   (src/lib/secrets.ts)
 */
const p2f = signInModule as unknown as Record<string, unknown>
export const hasFinalize = typeof p2f.finalizeStudentSignIn === 'function'
type Attempt = Awaited<ReturnType<typeof signInModule.attemptStudentPin>>
export type Candidate = { id: string; password_hash: string; crawler_name: string; is_demo?: boolean }

/** A postgres.js-backed (or PGlite) database whose pool size models the Supabase transaction pooler. */
export async function poolDb(opts: { max?: number; seeded?: boolean } = {}): Promise<Db> {
  const previous = process.env.DB_POOL_MAX
  process.env.DB_POOL_MAX = String(opts.max ?? 15)
  try { return opts.seeded ? await freshDb() : await emptyDb() } finally {
    if (previous === undefined) delete process.env.DB_POOL_MAX; else process.env.DB_POOL_MAX = previous
  }
}

/** The login_attempts shape from db/migrations/001_dungeon_core.sql, for unseeded databases. */
export async function attemptsTable(db: Db) {
  await db.exec(`create table if not exists login_attempts (id bigint generated always as identity primary key, bucket text not null, attempted_at timestamptz not null default now());
    create index if not exists login_attempts_bucket on login_attempts(bucket, attempted_at desc)`)
}

const hashes = new Map<string, string>()
const hashOf = (pin: string) => { let h = hashes.get(pin); if (!h) { h = hashSecret(pin); hashes.set(pin, h) } return h }
/** In-memory fictional candidates. Equal PINs share one hash to keep setup fast; buckets stay distinct per crawler name. */
export function fictional(n: number, prefix: string, pinFor: (i: number) => string = i => String(500000 + i)): (Candidate & { pin: string })[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${prefix}-${i}`, crawler_name: `${prefix}${i}`, pin: pinFor(i), password_hash: hashOf(pinFor(i)) }))
}

export async function rows(db: Queryable, bucket?: string) {
  const [r] = bucket ? await db.query<{ n: number }>('select count(*)::int as n from login_attempts where bucket=$1', [bucket])
    : await db.query<{ n: number }>('select count(*)::int as n from login_attempts')
  return r.n
}

/**
 * Session creation after a match. Current implementation (f627162): finish() → createSession() inserts the session
 * unconditionally (src/lib/auth.ts createSession). With P2-F: finalizeStudentSignIn's conditional insert.
 */
export async function finishSession(db: Db, attempt: Attempt & { status: 'matched' }, tokenHash: string): Promise<boolean> {
  if (hasFinalize) return (p2f.finalizeStudentSignIn as (d: Db, a: unknown, t: string) => Promise<boolean>)(db, attempt, tokenHash)
  await db.query(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => 12))`, [tokenHash, (attempt.student as Candidate).id])
  return true
}

let tokens = 0
/** The full student sign-in as the server action performs it. `session: false` stops after the PIN decision. */
export async function signIn(db: Db, candidates: Candidate[], pin: string, network: string, opts: { session?: boolean; fallbackName?: string } = {}) {
  const attempt = await signInModule.attemptStudentPin(db, candidates, pin, network, opts.fallbackName)
  if (attempt.status !== 'matched' || !opts.session) return { status: attempt.status as string, student: attempt.status === 'matched' ? attempt.student : null }
  const ok = await finishSession(db, attempt, `fictional-token-${process.pid}-${++tokens}-${Math.random()}`)
  return { status: ok ? 'matched' : 'stale', student: attempt.student }
}

/**
 * Event-loop blocking while `fn` runs: the largest single stall and the total time the loop was blocked (ms).
 * Synchronous scrypt blocks every other request on the instance for the whole hash; asynchronous scrypt does not.
 */
export async function eventLoopStall<T>(fn: () => Promise<T>): Promise<{ result: T; stallMs: number; blockedMs: number }> {
  let max = 0, total = 0, last = performance.now()
  const timer = setInterval(() => { const now = performance.now(), late = Math.max(0, now - last - 5); max = Math.max(max, late); if (late > 2) total += late; last = now }, 5)
  try { const result = await fn(); return { result, stallMs: Math.round(max), blockedMs: Math.round(total) } } finally { clearInterval(timer) }
}

/** Unrelated page-style reads every `everyMs` while a burst runs; returns their latencies. */
export function unrelatedReads(db: Db, everyMs = 10) {
  const latencies: number[] = []; let running = true
  const loop = (async () => { while (running) { const s = performance.now(); await db.query('select 1'); latencies.push(performance.now() - s); await new Promise(r => setTimeout(r, everyMs)) } })()
  return async () => { running = false; await loop; return latencies }
}

export const pct = (values: number[], p: number) => { const s = [...values].sort((a, b) => a - b); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : 0 }
export const timed = async <T>(fn: () => Promise<T>) => { const s = performance.now(); const result = await fn(); return { result, ms: Math.round(performance.now() - s) } }
export const tally = (values: string[]) => values.reduce<Record<string, number>>((m, v) => (m[v] = (m[v] ?? 0) + 1, m), {})
