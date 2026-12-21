// P2-F shared locking and reservation helpers (no Next.js imports).
//
// LOCK ORDER (every transaction that touches sign-in state follows it, so none can deadlock with another):
//   1. advisory locks `student-login:<bucket>`, sorted by bucket name
//   2. app_users rows, in id order (FOR UPDATE to change a credential or status, FOR SHARE to create a session)
//   3. sessions and login_attempts rows
// Credential hashing never happens while any of these is held (hash first, then open the transaction).
//
// RESERVATIONS. A sign-in attempt first inserts one `pending:<bucket>` row per bucket in login_attempts (the existing
// table: no migration). A pending row counts toward the limit while the attempt is in flight, so simultaneous
// attempts can never exceed 8 per account or 120 per network. The attempt then keeps the row as a failure (the
// bucket loses its prefix) or deletes it, by exact row id only. A row still pending after PENDING_TTL_SECONDS
// (the request was killed) becomes an ordinary failure, and that attempt can no longer create a session.
import type { Db, Queryable } from '../db.ts'

export const PENDING = 'pending:'
export const NETWORK_LIMIT = 120
export const ACCOUNT_LIMIT = 8
export const WINDOW_MINUTES = 10
export const MAX_CANDIDATES = 12
export const PENDING_TTL_SECONDS = 30
/** Longest an attempt waits for in-flight attempts to finish near a limit before answering "busy" (never counted). */
export const WAIT_MAX_MS = 3000
/** Attempts per process allowed to wait at once; more get "busy" immediately. */
export const WAIT_QUEUE_MAX = 200
/**
 * Attempts per process allowed in the reservation stage at once (reserving or waiting), counted ONE per attempt however
 * many candidates it has. More get "busy" synchronously, before touching the database. Hash capacity is claimed only
 * after a reservation succeeds, so this bound (not the hash queue) is what keeps a flood off the connection pool.
 */
export const RESERVE_QUEUE_MAX = 256
/**
 * Reservation transactions per process open at once. Attempts on one network serialize on its advisory lock anyway; this
 * keeps them queued in memory (no connection held) instead of parking pooled connections on that lock, so unrelated
 * pages, finalization, staff sign-in and sign-ins on other networks always find a free connection.
 * P2-H Part 4: 2, measured with the production pool (DB_POOL_MAX 5) against 3 and 4 (docs/benchmarks/p2h-pool5.json):
 * sign-in latency equal or better in every scenario, and at most 4 of 5 connections busy (4 filled the pool: 5 of 5).
 * Leaves 3 of 5 connections for finalize, staff sign-in and page requests. Hosted connection limits are unchanged.
 */
export const RESERVE_TX_CONCURRENCY = 2

export const studentBucket = (crawlerName: string) => `student-name:${crawlerName.trim().toLowerCase().slice(0, 20)}`
const sortedUnique = (xs: string[]) => [...new Set(xs)].sort()
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/**
 * Step 1 of the lock order. Transaction-scoped, so they work through the Supabase transaction pooler. One round trip:
 * the array is sorted here and unnest reads elements out in array order (documented), so locks are taken in sorted
 * order; EXPLAIN shows a plain function scan with no reordering.
 */
export async function lockBuckets(q: Queryable, buckets: string[]) {
  const sorted = sortedUnique(buckets)
  if (sorted.length === 1) { await q.query('select pg_advisory_xact_lock(hashtextextended($1::text,0))', [`student-login:${sorted[0]}`]); return }
  if (sorted.length) await q.query(`select pg_advisory_xact_lock(hashtextextended('student-login:' || b, 0)) from unnest($1::text[]) with ordinality as t(b, i) order by i`, [sorted])
}

/**
 * Steps 1–2 for a credential or status change on students: advisory locks on their sign-in buckets (sorted), then their
 * app_users rows FOR UPDATE in id order. Returns the locked rows. Call inside the write transaction, after hashing.
 */
export async function lockStudentAccounts(q: Queryable, userIds: string[]) {
  const ids = sortedUnique(userIds)
  if (!ids.length) return []
  const names = await q.query<{ id: string; crawler_name: string }>(
    `select u.id, coalesce(s.crawler_name, u.username) as crawler_name from app_users u left join students s on s.user_id = u.id
     where u.id = any($1::uuid[])`, [ids])
  await lockBuckets(q, names.map(n => studentBucket(n.crawler_name)))
  return q.query<{ id: string; role: string; active: boolean; crawler_name: string }>(
    `select u.id, u.role, u.active, coalesce(s.crawler_name, u.username) as crawler_name
     from app_users u left join students s on s.user_id = u.id where u.id = any($1::uuid[]) order by u.id for update of u`, [ids])
}

/** Step 2 for staff accounts (no student bucket): the row FOR UPDATE. */
export async function lockUserRow(q: Queryable, userId: string) {
  return (await q.query<{ id: string; role: string; username: string; active: boolean }>(
    'select id, role, username, active from app_users where id = $1 for update', [userId]))[0]
}

// ── reservations ──────────────────────────────────────────────────────────────────────────────────────

/** bucket → id of this attempt's own pending row. */
export type Reservation = Map<string, string>
export type ReserveResult = Reservation | 'locked' | 'busy'

let waitingAttempts = 0
let reservingAttempts = 0
export const waitingLoad = () => waitingAttempts
export const reservingLoad = () => reservingAttempts

/**
 * Step 3, inside a transaction that already holds the buckets' advisory locks: convert this bucket set's expired
 * pending rows into counted failures, keeping their original time. Rows are locked in id order before the update.
 */
export async function expireReservations(q: Queryable, buckets: string[]) {
  await q.query(`with expired as (
      select id from login_attempts where bucket = any($1::text[]) and attempted_at <= now() - make_interval(secs => $2::int)
      order by id for update)
    update login_attempts a set bucket = substr(a.bucket, ${PENDING.length + 1}) from expired e where a.id = e.id`,
  [sortedUnique(buckets).map(b => PENDING + b), PENDING_TTL_SECONDS])
}

let reserveTxOpen = 0, reserveTxLimit = RESERVE_TX_CONCURRENCY
const reserveTxQueue: (() => void)[] = []
/** Benchmark seam only (tests/auth-pool-benchmark.test.ts): compare limits in one process. Never called by the app. */
export function setReserveTxConcurrencyForBenchmark(n: number) { reserveTxLimit = Math.max(1, Math.floor(n)); return () => { reserveTxLimit = RESERVE_TX_CONCURRENCY } }
async function reserveTxSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (reserveTxOpen < reserveTxLimit) reserveTxOpen++
  else await new Promise<void>(r => reserveTxQueue.push(r))           // the releasing attempt hands its slot over
  try { return await fn() } finally { const next = reserveTxQueue.shift(); if (next) next(); else reserveTxOpen-- }
}

/** One short transaction: expire stale reservations, count, and either reserve, refuse, or ask the caller to wait. */
async function tryReserve(db: Db, buckets: string[], network: string): Promise<Reservation | 'locked' | 'wait'> {
  return reserveTxSlot(() => db.tx(async q => {
    await lockBuckets(q, buckets)
    // Reservations of killed requests become ordinary failures (visible to Account Security, counted by the limits).
    // The expired rows are locked FIRST, in ascending id order (LockRows above the Sort), and only then converted.
    // settle() and reservationLive() lock their rows in ascending id order too, so every login_attempts row lock in
    // the sign-in path is taken in one global order: no cycle, no deadlock between expiry and settlement. A row the
    // owner settled while we waited no longer matches (re-checked under the lock) and is skipped.
    await expireReservations(q, buckets)
    // Count and (only when every bucket has room) reserve, in one statement.
    const [r] = await q.query<{ locked: boolean; wait: boolean; reserved: { id: string; bucket: string }[] | null }>(
      `with c as (
         select b, case when b = $4 then $5::int else $6::int end as lim,
           (select count(*) from login_attempts a where a.bucket = b and a.attempted_at > now() - make_interval(mins => $2::int))::int as failures,
           (select count(*) from login_attempts a where a.bucket = $3 || b)::int as inflight
         from unnest($1::text[]) b),
       v as (select coalesce(bool_or(failures >= lim), false) as locked, coalesce(bool_or(failures + inflight >= lim), false) as wait from c),
       ins as (insert into login_attempts(bucket) select $3 || b from unnest($1::text[]) b where not (select wait from v)
         returning id::text as id, substr(bucket, ${PENDING.length + 1}) as bucket)
       select v.locked, v.wait, (select json_agg(json_build_object('id', id, 'bucket', bucket)) from ins) as reserved from v`,
      [buckets, WINDOW_MINUTES, PENDING, network, NETWORK_LIMIT, ACCOUNT_LIMIT])
    if (r.locked) return 'locked'
    if (r.wait || !r.reserved) return 'wait'
    return new Map(r.reserved.map(x => [x.bucket, String(x.id)]))
  }))
}

/**
 * Reserve one row per bucket. Near a limit, when only in-flight attempts could still fill it, wait OUTSIDE any
 * transaction (no lock or connection held) for at most WAIT_MAX_MS, then answer "busy". "busy" records nothing.
 */
export async function reserve(db: Db, buckets: string[], network: string): Promise<ReserveResult> {
  // Checked and counted synchronously (before the first await), so a burst cannot overrun the bound.
  if (reservingAttempts >= RESERVE_QUEUE_MAX) return 'busy'
  reservingAttempts++
  const list = sortedUnique(buckets)
  const started = performance.now()
  let waiting = false
  try {
    for (;;) {
      const r = await tryReserve(db, list, network)
      if (r !== 'wait') return r
      if (!waiting) {
        if (waitingAttempts >= WAIT_QUEUE_MAX) return 'busy'
        waiting = true; waitingAttempts++
      }
      if (performance.now() - started > WAIT_MAX_MS) return 'busy'
      await sleep(15 + Math.random() * 20)
    }
  } finally { reservingAttempts--; if (waiting) waitingAttempts-- }
}

/**
 * Settle this attempt's own rows, by exact id: `keep` buckets become failures, the rest are refunded (deleted).
 * Only rows that are still pending AND unexpired can be refunded: an expired reservation stays a failure, so a slow or
 * resumed request cannot erase a counted attempt. Affecting zero rows is safe (another request already expired them).
 */
export async function settle(q: Queryable, res: Reservation, keep: string[]) {
  const ids = [...res.values()]
  if (!ids.length) return
  const keepIds = [...res].filter(([b]) => keep.includes(b)).map(([, id]) => id)
  // One statement. Rows still pending are locked in id order; an expired one becomes a failure whatever the outcome
  // (keeping its original time), a kept one becomes a failure now, the rest are deleted. Rows already settled or
  // expired by another request are not matched at all.
  await q.query(`with mine as (
      select id, attempted_at <= now() - make_interval(secs => $3::int) as expired from login_attempts
      where id = any($1::bigint[]) and bucket like 'pending:%' order by id for update),
    kept as (update login_attempts a set bucket = substr(a.bucket, ${PENDING.length + 1}), attempted_at = case when m.expired then a.attempted_at else now() end
      from mine m where a.id = m.id and (m.expired or a.id = any($2::bigint[])) returning a.id),
    refunded as (delete from login_attempts a using mine m where a.id = m.id and not m.expired and not (a.id = any($2::bigint[])) returning a.id)
    select (select count(*) from kept)::int as kept, (select count(*) from refunded)::int as refunded`, [ids, keepIds, PENDING_TTL_SECONDS])
}

/** Inside the finalize transaction: lock this attempt's rows and report whether every one is still a live reservation. */
export async function reservationLive(q: Queryable, res: Reservation) {
  const ids = [...res.values()]
  if (!ids.length) return true
  const live = await q.query<{ id: string }>(`select id::text as id from login_attempts
    where id = any($1::bigint[]) and bucket like 'pending:%' and attempted_at > now() - make_interval(secs => $2::int) order by id for update`, [ids, PENDING_TTL_SECONDS])
  return live.length === ids.length
}

/** Occasional housekeeping, outside the sign-in path's transactions. */
export async function pruneAttempts(db: Queryable) {
  if (Math.random() < 0.05) await db.query(`delete from login_attempts where attempted_at < now() - interval '1 day'`)
}
