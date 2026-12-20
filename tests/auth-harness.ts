// Shared helpers for the P2-F authentication harness (tests/auth-concurrency.test.ts). Fictional data only.
// Real-PostgreSQL scenarios need TEST_DATABASE_URL pointing at a THROWAWAY local server
// (scripts/throwaway-postgres.sh); never point it at a hosted or shared project.
//
// Which implementation runs (AUTH_IMPL):
//   unset / auto  production P2-F if it exports the contract below, otherwise the current f627162 flow
//   current       the current flow (attemptStudentPin + unconditional session insert, as auth.ts does today)
//   reference     tests/p2f-reference.ts, the test-only model that proves the contract tests can pass
//
// P2-F CONTRACT (names production must export; behavior is specified by the tests):
//   src/lib/secrets.ts                 verifySecretAsync(stored, given), hashSecretAsync(secret), SCRYPT_CONCURRENCY
//   src/lib/security/student-sign-in.ts signInStudent(db, candidates, pin, networkBucket,
//                                         { fallbackName?, confirm?, tokenHash, beforeFinalize? })
//                                       → {status:'matched',student} | {status:'invalid',reason?} | {status:'locked'} | {status:'busy'}
//                                       beforeFinalize is a test seam: called after verification, before finalize.
//   src/lib/security/sessions.ts       createVerifiedSession(db, { userId, passwordHash, roles, tokenHash }) → boolean
//   src/lib/security/accounts.ts       prepareStudentCodes(ids), replaceStudentCodes(q, user, ids, prepared),
//                                       prepareTeacherRecovery(), recoverTeacher(q, user, teacherId, reason, prepared)
import crypto from 'node:crypto'
import { syncBuiltinESMExports } from 'node:module'
import { freshDb } from './helpers.ts'
import { hashSecret } from '../src/lib/seed.ts'
import * as signInModule from '../src/lib/security/student-sign-in.ts'
import * as secretsModule from '../src/lib/secrets.ts'
import * as accountsModule from '../src/lib/security/accounts.ts'
import type { Db, Queryable } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { makeReference, PENDING, type Candidate } from './p2f-reference.ts'
export type { Candidate }

export const REAL_PG = !!process.env.TEST_DATABASE_URL
/** `skip` value for scenarios that need true parallelism (PGlite runs one transaction at a time). */
export const NEEDS_PG: string | false = REAL_PG ? false : 'requires TEST_DATABASE_URL (throwaway local PostgreSQL; see docs/AUTH_CONCURRENCY_TESTS.md)'
/** `todo` value for required P2-F behavior. Runs and reports; does not fail the suite until P2-F lands. */
export const P2F_PENDING = 'P2-F pending: expected to fail against f627162; remove this marker when P2-F is implemented'

const any = (m: object) => m as Record<string, unknown>
const sessionsPath = '../src/lib/security/sessions.ts'
const sessionsModule: Record<string, unknown> = await import(sessionsPath).catch(() => ({}))
const PRODUCTION_P2F = typeof any(signInModule).signInStudent === 'function'

type Result = { status: string; student: Candidate | null; reason?: string }
type SignInOpts = { fallbackName?: string; confirm?: (s: Candidate) => boolean; beforeFinalize?: () => Promise<void>; tokenHash?: string }
export type Impl = {
  name: string
  kind: 'current' | 'reference' | 'production'
  scryptConcurrency: number | null
  verifySecretAsync: ((stored: string, given: string) => Promise<boolean>) | null
  signIn(db: Db, candidates: Candidate[], pin: string, network: string, opts?: SignInOpts): Promise<Result>
  staffSignIn(db: Db, username: string, password: string, opts?: { beforeFinalize?: () => Promise<void> }): Promise<boolean>
  bulkReplace(db: Db, actor: SessionUser, ids: string[]): Promise<{ id: string; code: string }[]>
  recover(db: Db, actor: SessionUser, teacherId: string, reason: string): Promise<{ temporaryPassword: string }>
  load?: () => { running: number; queued: number; waiting: number; admitted: number }
  stats?: ReturnType<typeof makeReference>['stats']
}

let tokens = 0
const newToken = () => `fictional-token-${process.pid}-${++tokens}-${crypto.randomUUID()}`
const staffRow = async (db: Db, username: string) => (await db.query<{ id: string; password_hash: string; role: string }>(
  `select id, password_hash, role from app_users where lower(username) = $1 and role in ('teacher','admin','team_teacher') and active`, [username.toLowerCase()]))[0]
const insertSession = (db: Queryable, tokenHash: string, userId: string) =>
  db.query(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => 12))`, [tokenHash, userId])

/**
 * f627162 as it ran before P2-F: attemptStudentPin, then createSession's unconditional insert. Available only on a
 * checkout that still has those functions (AUTH_IMPL=current at f627162 or bf6dcb4); P2-F removed them.
 */
const legacy = any(signInModule), legacyAccounts = any(accountsModule)
const missing = () => { throw new Error('AUTH_IMPL=current needs the pre-P2-F code (f627162); this checkout has P2-F') }
type LegacyAttempt = (db: Db, c: Candidate[], pin: string, net: string, fallback?: string, confirm?: (s: Candidate) => boolean) => Promise<{ status: string; reason?: string; student?: Candidate }>
type LegacyTx = (q: Queryable, u: SessionUser, ...rest: unknown[]) => Promise<never>
export const currentImpl: Impl = {
  name: 'current (f627162)', kind: 'current', scryptConcurrency: null, verifySecretAsync: null,
  async signIn(db, candidates, pin, network, opts = {}) {
    const attempt = (legacy.attemptStudentPin ?? missing) as LegacyAttempt
    const a = await attempt(db, candidates, pin, network, opts.fallbackName, opts.confirm)
    if (a.status !== 'matched') return { status: a.status, student: null, reason: a.status === 'invalid' ? a.reason : undefined }
    await opts.beforeFinalize?.()
    await insertSession(db, opts.tokenHash ?? newToken(), (a.student as Candidate).id)
    return { status: 'matched', student: a.student as Candidate }
  },
  async staffSignIn(db, username, password, opts = {}) {     // staffLogin: read hash, verifySecret, then finish() → createSession
    const u = await staffRow(db, username)
    if (!u || !secretsModule.verifySecret(u.password_hash, password)) return false
    await opts.beforeFinalize?.()
    await insertSession(db, newToken(), u.id)
    return true
  },
  async bulkReplace(db, actor, ids) { return db.tx(q => (legacyAccounts.replaceStudentCodes as LegacyTx)(q, actor, ids)) },
  async recover(db, actor, teacherId, reason) { return db.tx(q => (legacyAccounts.recoverTeacher as LegacyTx)(q, actor, teacherId, reason)) },
}

type P2F = {
  name: string; SCRYPT_CONCURRENCY: number
  verifySecretAsync(stored: string, given: string): Promise<boolean>
  signInStudent(db: Db, c: Candidate[], pin: string, net: string, o: SignInOpts & { tokenHash: string }): Promise<{ status: string; student?: Candidate; reason?: string }>
  createVerifiedSession(db: Db, a: { userId: string; passwordHash: string; roles: string[]; tokenHash: string }): Promise<boolean>
  prepareStudentCodes(ids: string[]): Promise<{ id: string; code: string; hash: string }[]>
  replaceStudentCodes(q: Queryable, u: SessionUser, ids: string[], p: unknown, o?: { confirm?: boolean }): Promise<{ id: string; code: string }[]>
  prepareTeacherRecovery(): Promise<{ temp: string; hash: string }>
  recoverTeacher(q: Queryable, u: SessionUser, id: string, reason: string, p: unknown): Promise<{ temporaryPassword: string }>
}
/** Wraps a P2-F implementation (production or reference) in the harness interface. */
export function p2fImpl(p: P2F, kind: 'reference' | 'production', extra: Partial<Impl> = {}): Impl {
  return {
    name: p.name, kind, scryptConcurrency: p.SCRYPT_CONCURRENCY, verifySecretAsync: p.verifySecretAsync, ...extra,
    async signIn(db, candidates, pin, network, opts = {}) {
      const r = await p.signInStudent(db, candidates, pin, network, { ...opts, tokenHash: opts.tokenHash ?? newToken() })
      return { status: r.status, student: r.student ?? null, reason: r.reason }
    },
    async staffSignIn(db, username, password, opts = {}) {
      const u = await staffRow(db, username)
      if (!u || !await p.verifySecretAsync(u.password_hash, password)) return false
      await opts.beforeFinalize?.()
      return p.createVerifiedSession(db, { userId: u.id, passwordHash: u.password_hash, roles: ['teacher', 'admin', 'team_teacher'], tokenHash: newToken() })
    },
    async bulkReplace(db, actor, ids) { const prepared = await p.prepareStudentCodes(ids); return db.tx(q => p.replaceStudentCodes(q, actor, ids, prepared, { confirm: true })) },   // P2-H: bulk needs confirm
    async recover(db, actor, teacherId, reason) { const prepared = await p.prepareTeacherRecovery(); return db.tx(q => p.recoverTeacher(q, actor, teacherId, reason, prepared)) },
  }
}
export function referenceImpl(config: Parameters<typeof makeReference>[0] = {}): Impl {
  const r = makeReference(config)
  return p2fImpl(r as unknown as P2F, 'reference', { load: r.scryptLoad, stats: r.stats })
}
function productionImpl(): Impl {
  const p = { ...any(secretsModule), ...any(signInModule), ...sessionsModule, ...any(accountsModule), name: 'production P2-F' } as unknown as P2F
  return p2fImpl(p, 'production')
}
const choice = process.env.AUTH_IMPL ?? 'auto'
export const IMPL: Impl = choice === 'reference' ? referenceImpl() : choice === 'current' || !PRODUCTION_P2F ? currentImpl : productionImpl()
/** True when the implementation under test is expected to satisfy the P2-F contract. */
export const P2F_ACTIVE = IMPL.kind !== 'current'

// ── databases and fictional students ─────────────────────────────────────────

/** Migrated + fictional-seeded database; the pool size models the Supabase transaction pooler. */
export async function classDb(max = 15): Promise<Db> {
  const previous = process.env.DB_POOL_MAX
  process.env.DB_POOL_MAX = String(max)
  try { return await freshDb() } finally { if (previous === undefined) delete process.env.DB_POOL_MAX; else process.env.DB_POOL_MAX = previous }
}

const hashes = new Map<string, string>()
const hashOf = (pin: string) => { let h = hashes.get(pin); if (!h) { h = hashSecret(pin); hashes.set(pin, h) } return h }
let batch = 0
export type Enrolled = Candidate & { pin: string }
/** Enroll n fictional students in the first demo class. Equal PINs share one hash to keep setup fast. */
export async function enroll(db: Db, n: number, pinFor: (i: number) => string = i => String(500000 + i)): Promise<Enrolled[]> {
  const tag = `F${(++batch).toString(36)}${crypto.randomBytes(2).toString('hex')}`
  const [c] = await db.query<{ id: string }>('select id from classrooms order by name limit 1')
  const names = Array.from({ length: n }, (_, i) => `${tag}x${i}`)
  const pins = Array.from({ length: n }, (_, i) => pinFor(i))
  const users = await db.query<{ id: string; username: string }>(
    `insert into app_users(role, username, display_name, password_hash, is_demo) select 'student', u, u, h, true from unnest($1::text[], $2::text[]) as t(u, h) returning id, username`,
    [names, pins.map(hashOf)])
  const byName = new Map(users.map(u => [u.username, u.id]))
  await db.query(`insert into students(user_id, classroom_id, real_name, crawler_name) select id, $2, 'Fictional Student', n from unnest($1::uuid[], $3::text[]) as t(id, n)`,
    [names.map(x => byName.get(x)), c.id, names])
  return names.map((crawler_name, i) => ({ id: byName.get(crawler_name)!, crawler_name, password_hash: hashOf(pins[i]), pin: pins[i], is_demo: true }))
}
/** Students 2k and 2k+1 form a same-name pair (both are candidates for each other's sign-in). */
export const pairOf = <T>(list: T[], i: number) => [list[i - (i % 2)], list[i - (i % 2) + 1]]
export const actorOf = async (db: Db, role: 'admin' | 'teacher') => {
  const [a] = await db.query<{ id: string; username: string }>('select id, username from app_users where role = $1 and active order by username limit 1', [role])
  return { id: a.id, role, username: a.username, displayName: a.username, isDemo: true } as SessionUser
}

export async function rows(db: Queryable, bucket?: string) {
  const [r] = bucket ? await db.query<{ n: number }>('select count(*)::int as n from login_attempts where bucket = $1', [bucket])
    : await db.query<{ n: number }>(`select count(*)::int as n from login_attempts where bucket not like 'pending:%'`)
  return r.n
}
export async function pendingRows(db: Queryable) {
  return (await db.query<{ n: number }>(`select count(*)::int as n from login_attempts where bucket like $1`, [`${PENDING}%`]))[0].n
}
export const sessionsFor = async (db: Queryable, id: string) => (await db.query<{ n: number }>('select count(*)::int as n from sessions where user_id = $1', [id]))[0].n

// ── instrumentation ──────────────────────────────────────────────────────────

/** Counts scrypt work and whether any of it ran while a transaction of `db` was open. Call restore() after. */
export function instrumentScrypt(db?: Db) {
  const orig = { scrypt: crypto.scrypt, scryptSync: crypto.scryptSync, tx: db?.tx }
  const s = { syncCalls: 0, asyncCalls: 0, inFlight: 0, maxInFlight: 0, duringTx: 0, openTx: 0 }
  crypto.scryptSync = ((...a: Parameters<typeof crypto.scryptSync>) => { s.syncCalls++; if (s.openTx) s.duringTx++; return orig.scryptSync(...a) }) as typeof crypto.scryptSync
  crypto.scrypt = ((...a: unknown[]) => {
    s.asyncCalls++; if (s.openTx) s.duringTx++; s.inFlight++; s.maxInFlight = Math.max(s.maxInFlight, s.inFlight)
    const cb = a.pop() as (e: Error | null, k: Buffer) => void
    return (orig.scrypt as unknown as (...x: unknown[]) => void)(...a, (e: Error | null, k: Buffer) => { s.inFlight--; cb(e, k) })
  }) as typeof crypto.scrypt
  syncBuiltinESMExports()
  if (db) db.tx = (async (fn: (q: Queryable) => Promise<unknown>) => orig.tx!.call(db, async (q: Queryable) => { s.openTx++; try { return await fn(q) } finally { s.openTx-- } })) as Db['tx']
  return { stats: s, restore() { crypto.scrypt = orig.scrypt; crypto.scryptSync = orig.scryptSync; syncBuiltinESMExports(); if (db) db.tx = orig.tx! } }
}

/** Event-loop blocking while `fn` runs: largest single stall and total blocked time (ms). */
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

/** Polls PostgreSQL: open-but-idle transactions and advisory locks in this database (what waiting sign-ins hold). */
export function heldWhileWaiting(db: Db) {
  const s = { samples: 0, maxIdleInTx: 0, maxAdvisory: 0 }; let running = true
  const loop = (async () => {
    while (running) {
      const [r] = await db.query<{ tx: number; adv: number }>(`select
        (select count(*) from pg_stat_activity where datname = current_database() and state like 'idle in transaction%')::int as tx,
        (select count(*) from pg_locks where locktype = 'advisory' and database = (select oid from pg_database where datname = current_database()))::int as adv`)
      s.samples++; s.maxIdleInTx = Math.max(s.maxIdleInTx, r.tx); s.maxAdvisory = Math.max(s.maxAdvisory, r.adv)
      await new Promise(r => setTimeout(r, 5))
    }
  })()
  return async () => { running = false; await loop; return s }
}

/** A promise opened later, and a counter that resolves when N callers have arrived. */
export function gate() { let open!: () => void; const p = new Promise<void>(r => (open = r)); return { wait: () => p, open } }
export function arrivals(n: number) { let k = 0, done!: () => void; const p = new Promise<void>(r => (done = r)); return { arrive() { if (++k === n) done() }, all: () => p, get count() { return k } } }

export const pct = (values: number[], p: number) => { const s = [...values].sort((a, b) => a - b); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : 0 }
export const timed = async <T>(fn: () => Promise<T>) => { const s = performance.now(); const result = await fn(); return { result, ms: Math.round(performance.now() - s) } }
export const tally = (values: string[]) => values.reduce<Record<string, number>>((m, v) => (m[v] = (m[v] ?? 0) + 1, m), {})
