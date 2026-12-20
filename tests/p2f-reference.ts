// TEST-ONLY reference model of the P2-F contract. NOT production code and never imported by src/.
//
// Purpose: prove that every P2-F contract test in tests/auth-concurrency.test.ts can pass with real PostgreSQL and
// real scrypt, and give the implementation a measured target. Production must export the same names (see
// tests/auth-harness.ts, "P2-F contract"). Variants with deliberate defects (`mutation`) let
// tests/auth-contract-mutants.test.ts show the tests catch real mistakes.
import crypto from 'node:crypto'
import type { Db, Queryable } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { STUDENT_LOCK, staffBucket, studentBucket } from '../src/lib/security/accounts.ts'
import { assertStudents } from '../src/lib/access.ts'
import { audit, GameError } from '../src/lib/game/engine.ts'
import { newAccessCode, tempPassword } from '../src/lib/secrets.ts'

export type Candidate = { id: string; password_hash: string; crawler_name: string; is_demo?: boolean }
export type Outcome<T> = { status: 'matched'; student: T } | { status: 'invalid'; reason?: 'confirm' | 'changed' } | { status: 'locked' } | { status: 'busy' }
export type SignInOpts<T> = { fallbackName?: string; confirm?: (s: T) => boolean; tokenHash: string; beforeFinalize?: () => Promise<void> }
export type Mutation = 'refund-by-bucket' | 'oversize-charges' | 'no-recheck' | 'inflight-refuses' | 'wait-in-transaction' | 'unbounded-hashing'

export type Config = {
  scryptConcurrency: number   // simultaneous scrypt jobs per instance (decision 5: start at 2, compare 3)
  hashQueueMax: number        // queued + running scrypt jobs per instance before new sign-ins get "busy"
  waitQueueMax: number        // sign-ins per instance allowed to wait near capacity before new ones get "busy"
  waitMaxMs: number           // longest a sign-in waits near capacity before "busy" (never counted as a failure)
  pendingTtlSeconds: number   // an unfinished reservation older than this counts as a failure (killed request)
  mutation?: Mutation
}
export const DEFAULTS: Config = { scryptConcurrency: 2, hashQueueMax: 256, waitQueueMax: 200, waitMaxMs: 3000, pendingTtlSeconds: 30 }

export const NETWORK_LIMIT = 120
export const MAX_CANDIDATES = 12
export const PENDING = 'pending:'
const SESSION_HOURS = 12
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const sortedUnique = (xs: string[]) => [...new Set(xs)].sort()

export function makeReference(partial: Partial<Config> = {}) {
  const cfg: Config = { ...DEFAULTS, ...partial }
  const m = cfg.mutation
  const stats = { maxAdmitted: 0, maxRunning: 0, maxQueued: 0, maxWaiting: 0, busyHash: 0, busyWait: 0, waitedMs: [] as number[], reservationMs: [] as number[] }

  // ── bounded asynchronous scrypt ─────────────────────────────────────────────
  let running = 0, waitingSignIns = 0, admitted = 0
  const queue: (() => void)[] = []
  async function limited<T>(fn: () => Promise<T>): Promise<T> {
    const limit = m === 'unbounded-hashing' ? Infinity : cfg.scryptConcurrency
    if (running >= limit) await new Promise<void>(r => queue.push(r)); else running++
    stats.maxRunning = Math.max(stats.maxRunning, running); stats.maxQueued = Math.max(stats.maxQueued, queue.length)
    try { return await fn() } finally { const next = queue.shift(); if (next) next(); else running-- }
  }
  const scryptAsync = (secret: string, salt: Buffer, len: number, N: number) =>
    limited(() => new Promise<Buffer>((res, rej) => crypto.scrypt(secret, salt, len, { N, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k))))

  async function verifySecretAsync(stored: string | null, given: string) {
    if (!stored || !given) return false
    const [algo, n, saltB64, hashB64] = stored.split('$')
    if (algo !== 'scrypt') return false
    const expected = Buffer.from(hashB64, 'base64')
    const actual = await scryptAsync(given, Buffer.from(saltB64, 'base64'), expected.length, Number(n))
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
  }
  async function hashSecretAsync(secret: string) {
    const salt = crypto.randomBytes(16)
    const hash = await scryptAsync(secret, salt, 32, 16384)
    return `scrypt$16384$${salt.toString('base64')}$${hash.toString('base64')}`
  }
  const DUMMY = `scrypt$16384$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`

  // ── reservations ────────────────────────────────────────────────────────────
  type Reservation = Map<string, string>      // bucket → login_attempts.id of this request's pending row
  const limitFor = (bucket: string, network: string) => bucket === network ? NETWORK_LIMIT : STUDENT_LOCK.max
  const lock = async (q: Queryable, buckets: string[]) => { for (const b of sortedUnique(buckets)) await q.query('select pg_advisory_xact_lock(hashtextextended($1::text,0))', [`student-login:${b}`]) }

  /** One short transaction. Returns 'wait' near capacity; the caller waits OUTSIDE any transaction. */
  async function tryReserve(db: Db, buckets: string[], network: string): Promise<'locked' | 'wait' | Reservation> {
    return db.tx(async q => {
      await lock(q, buckets)
      // Expired reservations (killed requests) become ordinary failures, visible to Account Security.
      await q.query(`update login_attempts set bucket = substr(bucket, ${PENDING.length + 1}) where bucket = any($1::text[]) and attempted_at <= now() - make_interval(secs => $2::int)`,
        [buckets.map(b => PENDING + b), cfg.pendingTtlSeconds])
      const counts = await q.query<{ bucket: string; failures: number; inflight: number }>(
        `select b as bucket,
           (select count(*) from login_attempts a where a.bucket = b and a.attempted_at > now() - make_interval(mins => $2::int))::int as failures,
           (select count(*) from login_attempts a where a.bucket = $3 || b)::int as inflight
         from unnest($1::text[]) b`, [buckets, STUDENT_LOCK.minutes, PENDING])
      let wait = false
      for (const c of counts) {
        const limit = limitFor(c.bucket, network)
        if (c.failures >= limit) return 'locked'
        if (c.failures + c.inflight >= limit) wait = true
      }
      if (wait) {
        if (m === 'inflight-refuses') return 'locked'
        if (m === 'wait-in-transaction') { await sleep(25); return 'wait' }
        return 'wait'
      }
      const rows = await q.query<{ id: string; bucket: string }>(
        `insert into login_attempts(bucket) select $2 || b from unnest($1::text[]) b returning id::text as id, substr(bucket, ${PENDING.length + 1}) as bucket`, [buckets, PENDING])
      return new Map(rows.map(r => [r.bucket, r.id]))
    })
  }

  async function reserve(db: Db, buckets: string[], network: string): Promise<'locked' | 'busy' | Reservation> {
    const started = performance.now()
    let waiting = false
    try {
      for (;;) {
        const r = await tryReserve(db, buckets, network)
        if (r !== 'wait') { if (waiting) stats.waitedMs.push(performance.now() - started); return r }
        if (!waiting) {
          if (waitingSignIns >= cfg.waitQueueMax) { stats.busyWait++; return 'busy' }
          waiting = true; waitingSignIns++; stats.maxWaiting = Math.max(stats.maxWaiting, waitingSignIns)
        }
        if (performance.now() - started > cfg.waitMaxMs) { stats.busyWait++; return 'busy' }
        await sleep(15 + Math.random() * 20)                  // no transaction, no lock, no connection held
      }
    } finally { if (waiting) waitingSignIns-- }
  }

  /** Keep some reserved rows as failures and delete the rest — by exact row id only. */
  async function settle(q: Queryable, res: Reservation, keep: string[]) {
    const keepIds = [...res].filter(([b]) => keep.includes(b)).map(([, id]) => id)
    const refundIds = [...res].filter(([b]) => !keep.includes(b)).map(([, id]) => id)
    if (keepIds.length) await q.query(`update login_attempts set bucket = substr(bucket, ${PENDING.length + 1}), attempted_at = now() where id = any($1::bigint[]) and bucket like 'pending:%'`, [keepIds])
    if (m === 'refund-by-bucket') {
      for (const [b] of [...res].filter(([b]) => !keep.includes(b)))
        await q.query(`delete from login_attempts where id = (select id from login_attempts where bucket = $1 order by id desc limit 1)`, [PENDING + b])
    } else if (refundIds.length) await q.query('delete from login_attempts where id = any($1::bigint[])', [refundIds])
  }

  /** Atomic revalidation + session: every verified candidate unchanged (row locks in id order), then the session row. */
  async function finalize<T extends Candidate>(db: Db, res: Reservation, list: T[], match: T, network: string, tokenHash: string): Promise<boolean> {
    return db.tx(async q => {
      let unchanged = true
      if (m !== 'no-recheck') {
        const ids = list.map(c => c.id).sort()
        const rows = await q.query<{ id: string; password_hash: string; active: boolean; role: string; crawler_name: string }>(
          `select u.id, u.password_hash, u.active, u.role, coalesce(s.crawler_name, u.username) as crawler_name
           from app_users u left join students s on s.user_id = u.id where u.id = any($1::uuid[]) order by u.id for share of u`, [ids])
        const now = new Map(rows.map(r => [r.id, r]))
        unchanged = list.every(c => { const r = now.get(c.id); return !!r && r.active && r.role === 'student' && r.password_hash === c.password_hash && r.crawler_name === c.crawler_name })
      }
      if (!unchanged) { await settle(q, res, [network, studentBucket(match.crawler_name)]); return false }
      await q.query(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => $3::int))`, [tokenHash, match.id, SESSION_HOURS])
      await settle(q, res, [])
      return true
    })
  }

  async function signInStudent<T extends Candidate>(db: Db, candidates: T[], pin: string, network: string, opts: SignInOpts<T>): Promise<Outcome<T>> {
    const oversized = candidates.length > MAX_CANDIDATES && m !== 'oversize-charges'
    const list = oversized ? [] : candidates
    const accounts = list.length ? list.map(c => studentBucket(c.crawler_name)) : (!oversized && opts.fallbackName ? [studentBucket(opts.fallbackName)] : [])
    const buckets = sortedUnique([network, ...accounts])
    // Admission is synchronous, before any await, so a burst cannot overrun the bound.
    const jobs = Math.max(1, list.length)
    if (admitted + jobs > cfg.hashQueueMax && m !== 'unbounded-hashing') { stats.busyHash++; return { status: 'busy' } }
    admitted += jobs
    stats.maxAdmitted = Math.max(stats.maxAdmitted, admitted)
    let released = false
    const release = () => { if (!released) { released = true; admitted -= jobs } }
    const res = await reserve(db, buckets, network).catch(e => { release(); throw e })
    if (res === 'locked' || res === 'busy') { release(); return { status: res } }
    const t0 = performance.now()
    try {
      let matches: T[]
      try {
        const ok = list.length ? await Promise.all(list.map(c => verifySecretAsync(c.password_hash, pin))) : (await verifySecretAsync(DUMMY, pin), [])
        matches = list.filter((_, i) => ok[i])
        release()
        await opts.beforeFinalize?.()
      } catch (e) {
        // Fails closed: one failure per reserved bucket. If even this fails, the pending rows expire into failures.
        await db.tx(q => settle(q, res, buckets)).catch(() => {})
        throw e
      }
      if (matches.length === 1) {
        const [match] = matches
        if (opts.confirm && !opts.confirm(match)) { await db.tx(q => settle(q, res, [network, studentBucket(match.crawler_name)])); return { status: 'invalid', reason: 'confirm' } }
        let created: boolean
        try { created = await finalize(db, res, list, match, network, opts.tokenHash) }
        catch (e) { await db.tx(q => settle(q, res, [])).catch(() => {}); throw e }   // best-effort refund; failure leaves ≤1 row per bucket
        return created ? { status: 'matched', student: match } : { status: 'invalid', reason: 'changed' }
      }
      await db.tx(q => settle(q, res, matches.length > 1 ? [network] : buckets))
      if (Math.random() < 0.05) await db.query(`delete from login_attempts where attempted_at < now() - interval '1 day'`)
      return { status: 'invalid' }
    } finally { release(); stats.reservationMs.push(performance.now() - t0) }
  }

  /** Staff/student shared rule: a session only for the credential that was verified, on a still-active account. */
  async function createVerifiedSession(db: Db, a: { userId: string; passwordHash: string; roles: string[]; tokenHash: string }) {
    return db.tx(async q => {
      const [u] = await q.query<{ id: string }>(`select id from app_users where id = $1 and active and role = any($2::text[]) and password_hash = $3 for share`, [a.userId, a.roles, a.passwordHash])
      if (!u && m !== 'no-recheck') return false
      await q.query(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => $3::int))`, [a.tokenHash, a.userId, SESSION_HOURS])
      return true
    })
  }

  // ── credential changes: hash first, then a short transaction with ordered locks ─────────────
  type Prepared = { id: string; code: string; hash: string }
  const prepareStudentCodes = async (ids: string[]): Promise<Prepared[]> =>
    Promise.all(sortedUnique(ids).slice(0, 200).map(async id => { const code = newAccessCode(); return { id, code, hash: await hashSecretAsync(code) } }))

  async function replaceStudentCodes(q: Queryable, user: SessionUser, studentIds: string[], prepared: Prepared[]) {
    if (user.role !== 'teacher' && user.role !== 'admin') throw new GameError('Staff authorization required', 403)
    const ids = sortedUnique(studentIds).slice(0, 200)
    if (!ids.length) throw new GameError('Choose at least one student')
    const byId = new Map(prepared.map(p => [p.id, p]))
    if (ids.some(id => !byId.has(id))) throw new GameError('Codes were not prepared for every student')
    await assertStudents(q, user, ids)
    const names = await q.query<{ id: string; crawler: string; name: string }>('select user_id as id, crawler_name as crawler, real_name as name from students where user_id = any($1::uuid[]) order by user_id', [ids])
    await lock(q, names.map(n => studentBucket(n.crawler)))                                          // 1. advisory, sorted
    const locked = await q.query<{ id: string }>(`select id from app_users where id = any($1::uuid[]) and role = 'student' order by id for update`, [ids])   // 2. rows, by id
    if (locked.length !== ids.length) throw new GameError('Student not found', 404)
    const out: { id: string; name: string; crawler: string; code: string }[] = []
    for (const n of names) {
      await q.query(`update app_users set password_hash = $2, short_code_seen_at = null, credential_changed_at = now() where id = $1`, [n.id, byId.get(n.id)!.hash])
      await q.query('delete from sessions where user_id = $1', [n.id])
      await q.query('delete from login_attempts where bucket = $1', [studentBucket(n.crawler)])
      out.push({ id: n.id, name: n.name, crawler: n.crawler, code: byId.get(n.id)!.code })
    }
    await audit(q, user.id, 'security.code.replace', 'student', ids.length === 1 ? ids[0] : 'bulk', { count: ids.length, studentIds: ids })
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }

  async function prepareTeacherRecovery() { const temp = tempPassword(); return { temp, hash: await hashSecretAsync(temp) } }
  async function recoverTeacher(q: Queryable, user: SessionUser, teacherId: string, reason: string, prepared: { temp: string; hash: string }) {
    if (user.role !== 'admin') throw new GameError('Administrator authorization required', 403)
    const why = reason.trim().slice(0, 200)
    if (!why) throw new GameError('Enter the reason and how the teacher’s identity was confirmed')
    if (teacherId === user.id) throw new GameError('Use Change password for your own account')
    const [t] = await q.query<{ username: string }>(`select username from app_users where id = $1 and role = 'teacher' for update`, [teacherId])
    if (!t) throw new GameError('Teacher account not found', 404)
    await q.query(`update app_users set password_hash = $2, must_change_password = true, credential_changed_at = now() where id = $1`, [teacherId, prepared.hash])
    await q.query('delete from sessions where user_id = $1', [teacherId])
    await q.query('delete from login_attempts where bucket = $1', [staffBucket(t.username)])
    await audit(q, user.id, 'security.teacher.recover', 'app_user', teacherId, { reason: why })
    return { username: t.username, temporaryPassword: prepared.temp }
  }

  return {
    name: m ? `reference (mutation: ${m})` : 'reference', cfg, stats,
    SCRYPT_CONCURRENCY: cfg.scryptConcurrency, NETWORK_LIMIT, MAX_CANDIDATES,
    verifySecretAsync, hashSecretAsync, signInStudent, createVerifiedSession,
    prepareStudentCodes, replaceStudentCodes, prepareTeacherRecovery, recoverTeacher,
    scryptLoad: () => ({ running, queued: queue.length, waiting: waitingSignIns, admitted }),
  }
}
export type Reference = ReturnType<typeof makeReference>
