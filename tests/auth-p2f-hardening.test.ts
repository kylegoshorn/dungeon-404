// P2-F hardening (after the independent review of 26a4e1d). Real PostgreSQL only (TEST_DATABASE_URL); fictional data.
//   1. expired reservations are locked in id order before conversion: no deadlock with settlement
//   2. hash capacity is claimed after the reservation: waiting same-name attempts cannot starve unrelated sign-ins
//   3. a same-name PEER changed during verification: no session; the matched student's own account is not charged
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signInStudent } from '../src/lib/security/student-sign-in.ts'
import { ACCOUNT_LIMIT, PENDING, PENDING_TTL_SECONDS, RESERVE_QUEUE_MAX, reserve, reservingLoad, settle, type Reservation } from '../src/lib/security/login-locks.ts'
import { studentBucket } from '../src/lib/security/accounts.ts'
import { admitHashJobs, HASH_QUEUE_MAX, scryptLoad } from '../src/lib/secrets.ts'
import { setStudentActive } from '../src/lib/intake/enrollment.ts'
import { hashSecret } from '../src/lib/seed.ts'
import type { Db } from '../src/lib/db.ts'
import { actorOf, classDb, enroll, gate, NEEDS_PG, pendingRows, rows, sessionsFor, tally } from './auth-harness.ts'

let n = 0
const token = () => `fictional-hardening-token-${process.pid}-${++n}`
async function withDb(fn: (db: Db) => Promise<void>) { const db = await classDb(); try { await fn(db) } finally { await db.close() } }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
async function waitingBackends(db: Db) {
  return (await db.query<{ n: number }>(`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`))[0].n
}
async function untilWaiting(db: Db, k: number) {
  for (let i = 0; i < 400; i++) { if (await waitingBackends(db) >= k) return; await sleep(10) }
  throw new Error(`expected ${k} backends waiting on a lock`)
}
/** n fresh pending rows in `bucket` belonging to other (fictional) in-flight attempts. */
const inflight = (db: Db, bucket: string, k: number) =>
  db.query(`insert into login_attempts(bucket) select $1 from generate_series(1, $2::int)`, [PENDING + bucket, k])

// ── 1. expiry vs settlement ──────────────────────────────────────────────────────────────────────────────

/**
 * Deterministic interleaving that deadlocked with the previous unordered expiry UPDATE:
 *   blocker holds the request's LOW-id row → settle() locks in id order, queues on LOW holding nothing
 *   → reserve() expires the same two rows; the old statement locked HIGH first (physical/index order), then queued on LOW
 *   → blocker commits: settle takes LOW, waits for HIGH held by the expiry → deadlock (40P01).
 * With id-ordered expiry, reserve() queues on LOW too, holding nothing, so both finish. The rows are written HIGH-id
 * first and both bucket assignments are run, so whichever order the planner scans in, one variant reproduces the old bug.
 */
for (const variant of ['low id in the network bucket', 'low id in the account bucket'] as const) {
  test(`P2-F hardening: simultaneous reservation expiry and settlement do not deadlock (${variant})`, { skip: NEEDS_PG }, () => withDb(async db => {
    const NET = `student:fictional-expiry-${n++}`, ACCT = studentBucket(`fictexp${n}`)
    const [{ base }] = await db.query<{ base: string }>(`select (coalesce(max(id), 0) + 1000)::text as base from login_attempts`)
    const lo = String(BigInt(base) + 1n), hi = String(BigInt(base) + 500n)
    const [loBucket, hiBucket] = variant === 'low id in the network bucket' ? [NET, ACCT] : [ACCT, NET]
    for (const [id, b] of [[hi, hiBucket], [lo, loBucket]]) // HIGH id written first (physical order)
      await db.query(`insert into login_attempts(id, bucket, attempted_at) overriding system value values ($1, $2, now() - make_interval(secs => $3::int))`, [id, PENDING + b, PENDING_TTL_SECONDS + 5])
    const res: Reservation = new Map([[loBucket, lo], [hiBucket, hi]])

    const g = gate()
    let blocked!: () => void
    const blocking = new Promise<void>(r => (blocked = r))
    const blocker = db.tx(async q => { await q.query('select id from login_attempts where id = $1 for update', [lo]); blocked(); await g.wait() })
    await blocking
    const settling = db.tx(q => settle(q, res, [])).then(() => 'ok', (e: { code?: string }) => e.code ?? 'error')
    await untilWaiting(db, 1)
    const reserving = reserve(db, [NET, ACCT], NET).then(r => (r instanceof Map ? 'reserved' : r), (e: { code?: string }) => e.code ?? 'error')
    await untilWaiting(db, 2)
    g.open(); await blocker
    const outcome = await Promise.all([settling, reserving])
    assert.deepEqual(outcome, ['ok', 'reserved'], `no deadlock (40P01) and no error: ${outcome}`)
    // Both rows had expired: settle kept them as failures (never refunded); reserve() then added its own pending pair.
    assert.deepEqual([await rows(db, NET), await rows(db, ACCT), await pendingRows(db)], [1, 1, 2])
  }))
}

test('P2-F hardening: many expiring reservations settled while other attempts reserve the same buckets: no deadlock, exact counts', { skip: NEEDS_PG }, () => withDb(async db => {
  const errors: string[] = []
  for (let round = 0; round < 8; round++) {
    const NET = `student:fictional-expiry-burst-${round}`
    const accts = Array.from({ length: 4 }, (_, i) => studentBucket(`fictburst${round}x${i}`))
    // 12 attempts each reserved network + one account (3 per account); all of them are past the TTL.
    const held: Reservation[] = []
    for (let i = 0; i < 12; i++) {
      const r = await reserve(db, [NET, accts[i % 4]], NET)
      assert.ok(r instanceof Map); held.push(r)
    }
    await db.query(`update login_attempts set attempted_at = now() - make_interval(secs => $1::int) where bucket like $2`, [PENDING_TTL_SECONDS + 5, `${PENDING}%`])
    // Their owners settle (refund) while 12 new attempts on the same buckets expire them.
    const work = [
      ...held.map(r => db.tx(q => settle(q, r, [])).then(() => 'settled')),
      ...Array.from({ length: 12 }, (_, i) => reserve(db, [NET, accts[i % 4]], NET).then(r => (r instanceof Map ? 'reserved' : r))),
    ].map(p => p.catch((e: { code?: string }) => { errors.push(e.code ?? String(e)); return 'error' }))
    const t = tally(await Promise.all(work))
    assert.deepEqual(t, { settled: 12, reserved: 12 }, `round ${round}: ${JSON.stringify(t)} ${errors.join(',')}`)
    // Expired rows are never refunded: 12 failures on the network, 3 per account; the 12 new attempts are pending.
    assert.equal(await rows(db, NET), 12)
    for (const a of accts) assert.equal(await rows(db, a), 3)
    await db.query(`delete from login_attempts where bucket like $1`, [`${PENDING}%`])
  }
  assert.deepEqual(errors, [])
}))

// ── 2. hash capacity is not held while waiting ───────────────────────────────────────────────────────────

test('P2-F hardening: same-name attempts waiting near the limit hold no hash capacity and do not starve unrelated sign-ins', { skip: NEEDS_PG }, () => withDb(async db => {
  const waiting = await enroll(db, 12)        // one 12-account same-name group whose account buckets are all full
  const others = await enroll(db, 12)         // an unrelated 12-account group
  for (const s of waiting) await inflight(db, studentBucket(s.crawler_name), ACCOUNT_LIMIT)
  const before = await pendingRows(db)
  // 22 x 12 = 264 hash jobs: under the old order (admission before reserve) 21 waiting attempts held 252 of the 256 slots
  // for up to 3 s and every unrelated 12-candidate sign-in answered "busy".
  const waiters = Array.from({ length: 22 }, (_, i) => signInStudent(db, waiting, waiting[i % 12].pin, `student:fictional-waiting-${i}`, { tokenHash: token() }))
  await sleep(150)
  assert.equal(scryptLoad().admitted, 0, 'waiting attempts hold no hash admission')
  assert.equal(reservingLoad(), 22, 'each waiting attempt occupies ONE reservation-stage slot, not one per candidate')
  const t0 = performance.now()
  const unrelated = await Promise.all(others.slice(0, 3).map(s => signInStudent(db, others, s.pin, 'student:fictional-unrelated', { tokenHash: token() })))
  const ms = Math.round(performance.now() - t0)
  assert.deepEqual(unrelated.map(r => r.status), ['matched', 'matched', 'matched'], 'unrelated sign-ins proceed while others wait')
  const waited = await Promise.all(waiters)
  assert.deepEqual(tally(waited.map(r => r.status)), { busy: 22 }, 'the waiting attempts end in busy')
  // Busy records nothing: only the other attempts' 96 in-flight rows remain, no failures were added anywhere.
  assert.equal(await pendingRows(db), before)
  for (const s of waiting) assert.equal(await rows(db, studentBucket(s.crawler_name)), 0)
  assert.equal(scryptLoad().admitted, 0, 'all admissions released')
  assert.ok(ms < 3000, `unrelated sign-ins finished during the wait (${ms} ms)`)
}))

test('P2-F hardening: hash capacity rejected after reserving refunds only this attempt\'s own live rows', { skip: NEEDS_PG }, () => withDb(async db => {
  const [s] = await enroll(db, 1)
  const NET = 'student:fictional-capacity', A = studentBucket(s.crawler_name)
  await inflight(db, NET, 3)                                       // other attempts in flight on the same buckets
  await inflight(db, A, 2)
  await db.query(`insert into login_attempts(bucket) values ($1), ($2)`, [NET, A])   // earlier counted failures
  // The process saturates between this attempt's reservation and its hash admission.
  let saturate: (() => void) | null = null
  const tx = db.tx.bind(db)
  db.tx = (async (fn: Parameters<Db['tx']>[0]) => {
    const out = await tx(fn)
    if (!saturate) saturate = admitHashJobs(HASH_QUEUE_MAX - scryptLoad().admitted) ?? (() => {})
    return out
  }) as Db['tx']
  let r
  try { r = await signInStudent(db, [s], s.pin, NET, { tokenHash: token() }) } finally { db.tx = tx; (saturate as (() => void) | null)?.() }
  assert.equal(r.status, 'busy')
  assert.deepEqual([await rows(db, `${PENDING}${NET}`), await rows(db, `${PENDING}${A}`)], [3, 2], 'other attempts\' reservations untouched')
  assert.deepEqual([await rows(db, NET), await rows(db, A), await sessionsFor(db, s.id)], [1, 1, 0], 'counted failures untouched; nothing added')
  assert.equal(scryptLoad().admitted, 0)
  assert.equal((await signInStudent(db, [s], s.pin, NET, { tokenHash: token() })).status, 'matched', 'the next attempt works normally')
}))

// ── 3. same-name peer changed during verification ────────────────────────────────────────────────────────

const NET3 = 'student:fictional-peer-change'
const peerCases: [string, (db: Db, a: { id: string; pin: string }, b: { id: string }) => Promise<void>, 'peer' | 'match'][] = [
  ['peer PIN reset', async (db, _a, b) => { await db.query('update app_users set password_hash = $2 where id = $1', [b.id, hashSecret('739164')]) }, 'peer'],
  ['peer now has the same PIN (ambiguous)', async (db, a, b) => { await db.query('update app_users set password_hash = $2 where id = $1', [b.id, hashSecret(a.pin)]) }, 'peer'],
  ['peer deactivated', async (db, _a, b) => { const admin = await actorOf(db, 'admin'); await db.tx(q => setStudentActive(q, admin.id, b.id, false)) }, 'peer'],
  ['matched account PIN reset', async (db, a) => { await db.query('update app_users set password_hash = $2 where id = $1', [a.id, hashSecret('739164')]) }, 'match'],
  ['matched account deactivated', async (db, a) => { const admin = await actorOf(db, 'admin'); await db.tx(q => setStudentActive(q, admin.id, a.id, false)) }, 'match'],
]
for (const [label, change, who] of peerCases) {
  test(`P2-F hardening: ${label} during verification → no session; ${who === 'peer' ? 'network kept, accounts refunded' : 'network + matched account kept'}`, { skip: NEEDS_PG }, () => withDb(async db => {
    const [a, b] = await enroll(db, 2)
    const r = await signInStudent(db, [a, b], a.pin, NET3, { tokenHash: token(), beforeFinalize: () => change(db, a, b) })
    assert.deepEqual([r.status, r.status === 'invalid' ? r.reason : undefined], ['invalid', 'changed'])
    assert.equal(await sessionsFor(db, a.id), 0, 'a stale or ambiguous attempt never creates a session')
    assert.deepEqual([await rows(db, NET3), await rows(db, studentBucket(a.crawler_name)), await rows(db, studentBucket(b.crawler_name)), await pendingRows(db)],
      [1, who === 'match' ? 1 : 0, 0, 0])
    if (label === 'peer PIN reset') {
      // Revalidated against the current state, the student signs in normally on the next attempt.
      const [now] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [b.id])
      assert.equal((await signInStudent(db, [a, { ...b, password_hash: now.password_hash }], a.pin, NET3, { tokenHash: token() })).status, 'matched')
    }
    if (label === 'peer now has the same PIN (ambiguous)') {
      const [now] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [b.id])
      assert.equal((await signInStudent(db, [a, { ...b, password_hash: now.password_hash }], a.pin, NET3, { tokenHash: token() })).status, 'invalid', 'still ambiguous: refused')
    }
  }))
}

test('P2-F hardening: the reservation stage is bounded synchronously, before any database work', { skip: NEEDS_PG }, () => withDb(async db => {
  const NET = 'student:fictional-flood'
  await inflight(db, NET, 120)                                     // the network is full of in-flight attempts: every reserve waits
  const flood = Array.from({ length: RESERVE_QUEUE_MAX + 40 }, () => reserve(db, [NET], NET))
  assert.equal(reservingLoad(), RESERVE_QUEUE_MAX, 'no more than RESERVE_QUEUE_MAX attempts enter the reservation stage')
  const out = tally((await Promise.all(flood)).map(r => (r instanceof Map ? 'reserved' : r)))
  assert.deepEqual(out, { busy: RESERVE_QUEUE_MAX + 40 }, 'the overflow and the timed-out waiters answer busy; nothing recorded')
  assert.deepEqual([await rows(db, NET), await pendingRows(db), reservingLoad()], [0, 120, 0])
}))
