// Deterministic P2-F contract checks (any database). Each check builds its own fictional database, throws an
// AssertionError on a contract violation and returns a short diagnostic. They are run against the implementation
// under test (tests/auth-concurrency.test.ts) and against deliberately broken reference variants
// (tests/auth-contract-mutants.test.ts) to show each check catches the mistake it targets.
import assert from 'node:assert/strict'
import { setStudentActive } from '../src/lib/intake/enrollment.ts'
import { studentBucket, STUDENT_LOCK } from '../src/lib/security/accounts.ts'
import { verifySecret, NEW_CODE, weakCode } from '../src/lib/secrets.ts'
import { hashSecret } from '../src/lib/seed.ts'
import type { Db, Queryable } from '../src/lib/db.ts'
import { PENDING } from './p2f-reference.ts'
import { actorOf, arrivals, classDb, enroll, gate, instrumentScrypt, pairOf, pendingRows, rows, sessionsFor, timed, type Impl } from './auth-harness.ts'

export const NET = 'student:fictional-school-network'
const WRONG = '000111'
async function withDb<T>(fn: (db: Db) => Promise<T>, max = 15): Promise<T> { const db = await classDb(max); try { return await fn(db) } finally { await db.close() } }
const pendingFor = (db: Queryable, bucket: string, n: number, ageSeconds = 0) =>
  db.query(`insert into login_attempts(bucket, attempted_at) select $1, now() - make_interval(secs => $3::int) from generate_series(1, $2::int)`, [PENDING + bucket, n, ageSeconds])

// ── refund matrix ────────────────────────────────────────────────────────────

/** Universal rows: success, wrong PIN, ambiguous PIN, P1-E confirm failure (must hold before and after P2-F). */
export const refundMatrixUniversal = (impl: Impl) => withDb(async db => {
  const [a, b] = await enroll(db, 2)                                  // a same-name pair with different PINs
  const A = studentBucket(a.crawler_name), B = studentBucket(b.crawler_name)
  const counts = async () => ({ net: await rows(db, NET), a: await rows(db, A), b: await rows(db, B), pending: await pendingRows(db) })
  const reset = () => db.query('delete from login_attempts')

  assert.equal((await impl.signIn(db, [a, b], a.pin, NET)).status, 'matched')
  assert.deepEqual(await counts(), { net: 0, a: 0, b: 0, pending: 0 }, 'success: everything refunded')
  assert.equal(await sessionsFor(db, a.id), 1)

  assert.equal((await impl.signIn(db, [a, b], WRONG, NET)).status, 'invalid')
  assert.deepEqual(await counts(), { net: 1, a: 1, b: 1, pending: 0 }, 'wrong PIN: network and every candidate charged once')
  await reset()

  await db.query('update app_users set password_hash = $2 where id = $1', [b.id, a.password_hash])
  assert.equal((await impl.signIn(db, [a, { ...b, password_hash: a.password_hash }], a.pin, NET)).status, 'invalid')
  assert.deepEqual(await counts(), { net: 1, a: 0, b: 0, pending: 0 }, 'ambiguous PIN: network only')
  await db.query('update app_users set password_hash = $2 where id = $1', [b.id, b.password_hash])
  await reset()

  const r = await impl.signIn(db, [a, b], a.pin, NET, { confirm: () => false })
  assert.deepEqual([r.status, r.reason], ['invalid', 'confirm'])
  assert.deepEqual(await counts(), { net: 1, a: 1, b: 0, pending: 0 }, 'P1-E confirm failure: network and the matched account only')
  assert.equal(await sessionsFor(db, a.id), 1, 'no new session on confirm failure')
  return 'success 0/0/0 · wrong 1/1/1 · ambiguous 1/0/0 · confirm 1/1/0'
})

/** Decision 7: more than 12 candidates charge only the network; exactly 12 are still verified. */
export const oversizedGroup = (impl: Impl) => withDb(async db => {
  const group = await enroll(db, 13)                                    // distinct PINs: the >12 rule, not ambiguity, decides
  const charged = async () => (await Promise.all(group.map(s => rows(db, studentBucket(s.crawler_name))))).reduce((a, b) => a + b, 0)
  const right = await impl.signIn(db, group, group[4].pin, NET)
  assert.notEqual(right.status, 'matched', 'an oversized group never signs in by PIN, even with a correct PIN')
  assert.equal(await sessionsFor(db, group[4].id), 0)
  const wrong = await impl.signIn(db, group, WRONG, NET)
  assert.equal(wrong.status, 'invalid')
  assert.equal(await rows(db, NET), 2, 'oversized: one network failure per attempt')
  assert.equal(await charged(), 0, 'oversized: no account charged')
  assert.equal(await pendingRows(db), 0)
  await db.query('delete from login_attempts')
  const twelve = await enroll(db, 12)
  assert.equal((await impl.signIn(db, twelve, twelve[5].pin, NET)).status, 'matched', '12 candidates are still verified')
  assert.equal((await impl.signIn(db, twelve, WRONG, NET)).status, 'invalid')
  assert.equal(await rows(db, NET), 1)
  for (const s of twelve) assert.equal(await rows(db, studentBucket(s.crawler_name)), 1)
  return '13 candidates → network only, no sign-in; 12 candidates → verified and charged'
})

/** Refunds delete this request's own reservation rows by id, never "a row of the bucket". */
export const exactRefund = (impl: Impl) => withDb(async db => {
  const [s] = await enroll(db, 1)
  const bReached = gate(), release = gate()
  let b: Promise<{ status: string }> | undefined
  const a = await impl.signIn(db, [s], s.pin, NET, {
    beforeFinalize: async () => {
      b = impl.signIn(db, [s], WRONG, NET, { beforeFinalize: async () => { bReached.open(); await release.wait() } })
      await Promise.race([bReached.wait(), b])                          // B has reserved (P2-F) or finished (today)
    },
  })
  release.open()
  assert.equal(a.status, 'matched'); assert.equal((await b!).status, 'invalid')
  assert.equal(await rows(db, NET), 1, 'the wrong attempt is counted once on the network')
  assert.equal(await rows(db, studentBucket(s.crawler_name)), 1, 'the wrong attempt is counted once on the account')
  assert.equal(await pendingRows(db), 0, 'no reservation left behind')
  assert.equal(await sessionsFor(db, s.id), 1)
  return 'interleaved success + failure: network 1, account 1, pending 0'
})

/** P2-F outcomes beyond today's: failure during verification, interrupted request, finalize failure. */
export const failClosed = (impl: Impl) => withDb(async db => {
  const [a, b] = await enroll(db, 2)
  const A = studentBucket(a.crawler_name), B = studentBucket(b.crawler_name)
  const broken = { ...b, password_hash: 'scrypt$x$AAAA$AAAA' }          // verification throws
  await assert.rejects(impl.signIn(db, [a, broken], WRONG, NET))
  assert.deepEqual([await rows(db, NET), await rows(db, A), await rows(db, B), await pendingRows(db)], [1, 1, 1, 0], 'crash during verification: one failure per bucket')
  await db.query('delete from login_attempts')

  await assert.rejects(impl.signIn(db, [a], a.pin, NET, { beforeFinalize: async () => { throw new Error('fictional interruption') } }))
  assert.deepEqual([await rows(db, NET), await rows(db, A), await pendingRows(db), await sessionsFor(db, a.id)], [1, 1, 0, 0], 'interrupted after verification: one failure per bucket, no session')
  await db.query('delete from login_attempts')

  await db.query(`insert into sessions(token_hash, user_id, expires_at) values ('fictional-duplicate', $1, now() + interval '1 hour')`, [a.id])
  await assert.rejects(impl.signIn(db, [a], a.pin, NET, { tokenHash: 'fictional-duplicate' }))
  assert.equal(await sessionsFor(db, a.id), 1, 'finalize failure creates no session')
  assert.ok(await rows(db, NET) <= 1 && await rows(db, A) <= 1, 'finalize failure leaves at most one row per bucket')
  assert.equal(await pendingRows(db), 0)
  return 'verify crash 1/1/1 · interrupted 1/1 · finalize failure ≤1/≤1, no session'
})

/** A request killed between reserve and finalize leaves pending rows that later count as failures. */
export const expiredReservations = (impl: Impl, ttlSeconds = 30) => withDb(async db => {
  const [s] = await enroll(db, 1)
  const A = studentBucket(s.crawler_name)
  const tx = db.tx
  await assert.rejects(impl.signIn(db, [s], s.pin, NET, {
    beforeFinalize: async () => { db.tx = (async () => { throw new Error('fictional lost connection') }) as Db['tx']; throw new Error('fictional kill') },
  }))
  db.tx = tx
  assert.equal(await pendingRows(db), 2, 'the killed request leaves its two reservations')
  await db.query(`update login_attempts set attempted_at = now() - make_interval(secs => $1::int)`, [ttlSeconds + 5])
  assert.equal((await impl.signIn(db, [s], s.pin, NET)).status, 'matched')
  assert.deepEqual([await rows(db, NET), await rows(db, A), await pendingRows(db)], [1, 1, 0], 'expired reservations became failures')
  await pendingFor(db, A, STUDENT_LOCK.max - 1, ttlSeconds + 5)
  assert.equal((await impl.signIn(db, [s], s.pin, NET)).status, 'locked', 'expired reservations count toward the account limit')
  return 'killed request → 2 pending → expired → counted as failures'
})

/** Waiting is bounded, ends in "busy", and a busy response is never counted as a failure. */
export const busyNotCounted = (impl: Impl, waitMaxMs = 3000) => withDb(async db => {
  const [s] = await enroll(db, 1)
  const A = studentBucket(s.crawler_name)
  await pendingFor(db, A, STUDENT_LOCK.max)                             // 8 attempts in flight elsewhere, never finishing
  const { result, ms } = await timed(() => impl.signIn(db, [s], s.pin, NET))
  assert.equal(result.status, 'busy', 'at the limit with only in-flight attempts: busy, not locked or invalid')
  assert.ok(ms <= waitMaxMs + 1500, `wait bounded (${ms} ms)`)
  assert.deepEqual([await rows(db, A), await rows(db, NET), await pendingRows(db), await sessionsFor(db, s.id)], [0, 0, STUDENT_LOCK.max, 0], 'busy is not a failure')
  return `busy after ${ms} ms; nothing counted`
})

// ── credential changes during verification ──────────────────────────────────

type Mid = (db: Db, ctx: { a: Awaited<ReturnType<typeof enroll>>[number]; b: Awaited<ReturnType<typeof enroll>>[number] }) => Promise<void>
const changedDuringVerification = (impl: Impl, label: string, change: Mid) => withDb(async db => {
  const [a, b] = await enroll(db, 2)
  const r = await impl.signIn(db, [a, b], a.pin, NET, { beforeFinalize: () => change(db, { a, b }) })
  assert.notEqual(r.status, 'matched', `${label}: no sign-in`)
  assert.equal(await sessionsFor(db, a.id), 0, `${label}: no session row`)
  assert.ok(await rows(db, NET) <= 1 && await rows(db, studentBucket(a.crawler_name)) <= 1, `${label}: at most one row per bucket`)
  assert.equal(await pendingRows(db), 0)
  return `${label}: refused (${r.status}${r.reason ? `/${r.reason}` : ''})`
})
export const resetDuringVerification = (impl: Impl) =>
  changedDuringVerification(impl, 'PIN replaced', async (db, { a }) => { await impl.bulkReplace(db, await actorOf(db, 'admin'), [a.id]) })
export const deactivatedDuringVerification = (impl: Impl) =>
  changedDuringVerification(impl, 'deactivated', async (db, { a }) => { const admin = await actorOf(db, 'admin'); await db.tx(q => setStudentActive(q, admin.id, a.id, false)) })
export const peerPinChangedDuringVerification = (impl: Impl) =>
  changedDuringVerification(impl, 'same-name peer now has the same PIN', async (db, { a, b }) => { await db.query('update app_users set password_hash = $2 where id = $1', [b.id, hashSecret(a.pin)]) })
export const renamedDuringVerification = (impl: Impl) =>
  changedDuringVerification(impl, 'crawler renamed', async (db, { a }) => { await db.query('update students set crawler_name = $2 where user_id = $1', [a.id, `${a.crawler_name.slice(0, 14)}rn`]) })

/** Accepted residual (W4): a same-name peer added mid-attempt does not redirect the verified sign-in. */
export const peerAddedDuringVerification = (impl: Impl) => withDb(async db => {
  const [a, b] = await enroll(db, 2)
  let added: { id: string } | undefined
  const r = await impl.signIn(db, [a, b], a.pin, NET, { beforeFinalize: async () => { [added] = await enroll(db, 1, () => a.pin) } })
  assert.equal(r.status, 'matched'); assert.equal(r.student!.id, a.id)
  assert.equal(await sessionsFor(db, added!.id), 0)
  return 'peer added mid-attempt: verified account only (accepted residual)'
})

// ── credential changes: hashing, lock ordering, recovery ─────────────────────

export const bulkHashesOutsideTransaction = (impl: Impl) => withDb(async db => {
  const students = await enroll(db, 30)
  const admin = await actorOf(db, 'admin')
  const inst = instrumentScrypt(db)
  const txStart: number[] = [], txMs: number[] = []
  const tx = db.tx
  db.tx = (async (fn: (q: Queryable) => Promise<unknown>) => { const s = performance.now(); txStart.push(s); try { return await tx.call(db, fn) } finally { txMs.push(performance.now() - s) } }) as Db['tx']
  let out: { id: string; code: string }[]
  try { out = await impl.bulkReplace(db, admin, students.map(s => s.id).reverse()) } finally { db.tx = tx; inst.restore() }
  const writeMs = Math.round(Math.max(...txMs))
  assert.equal(inst.stats.duringTx, 0, `no PIN hashing while the write transaction is open (${inst.stats.duringTx} hashes inside)`)
  assert.ok(writeMs < 300, `write transaction for 30 students took ${writeMs} ms`)
  assert.equal(out.length, 30)
  for (const o of out) {
    assert.match(o.code, NEW_CODE); assert.equal(o.code.length, 6, 'decision 1: six-digit codes'); assert.ok(!weakCode(o.code))
    const [u] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [o.id])
    assert.ok(verifySecret(u.password_hash, o.code))
  }
  const [aud] = await db.query<{ m: string }>(`select metadata::text as m from audit_log where action = 'security.code.replace' order by created_at desc limit 1`)
  for (const o of out) assert.ok(!aud.m.includes(o.code), 'audit never contains a code')
  return `30 codes: hashes inside transaction ${inst.stats.duringTx}, write transaction ${writeMs} ms`
})

export const recoveryConcurrent = (impl: Impl) => withDb(async db => {
  const admin = await actorOf(db, 'admin'), teacher = await actorOf(db, 'teacher')
  await db.query(`insert into sessions(token_hash, user_id, expires_at) values ('fictional-teacher-session', $1, now() + interval '1 hour')`, [teacher.id])
  const inst = instrumentScrypt(db)
  let results: { temporaryPassword: string }[]
  try { results = await Promise.all([impl.recover(db, admin, teacher.id, 'Fictional identity check A'), impl.recover(db, admin, teacher.id, 'Fictional identity check B')]) } finally { inst.restore() }
  const [u] = await db.query<{ password_hash: string; must_change_password: boolean }>('select password_hash, must_change_password from app_users where id = $1', [teacher.id])
  const valid = results.filter(r => verifySecret(u.password_hash, r.temporaryPassword))
  assert.equal(valid.length, 1, 'exactly one temporary password is valid (the later recovery)')
  assert.equal(u.must_change_password, true)
  assert.equal(await sessionsFor(db, teacher.id), 0)
  const [aud] = await db.query<{ n: number }>(`select count(*)::int as n from audit_log where action = 'security.teacher.recover' and entity_id = $1`, [teacher.id])
  assert.equal(aud.n, 2)
  assert.equal(inst.stats.duringTx, 0, `no password hashing inside the recovery transaction (${inst.stats.duringTx})`)
  return 'two simultaneous recoveries: one valid password, 2 audit rows, sessions 0, no hashing in transaction'
})

export const staffSessionAfterRecovery = (impl: Impl) => withDb(async db => {
  const admin = await actorOf(db, 'admin'), teacher = await actorOf(db, 'teacher')
  await db.query('update app_users set password_hash = $2 where id = $1', [teacher.id, hashSecret('fictional-teacher-pass')])
  const ok = await impl.staffSignIn(db, teacher.username, 'fictional-teacher-pass', { beforeFinalize: async () => { await impl.recover(db, admin, teacher.id, 'Fictional identity check') } })
  assert.equal(ok, false, 'a password verified before recovery must not create a session')
  assert.equal(await sessionsFor(db, teacher.id), 0)
  return 'teacher sign-in racing recovery: refused'
})

// ── waiting near capacity ───────────────────────────────────────────────────

/** 120 legitimate sign-ins in flight fill the network; the 121st waits outside any transaction and then succeeds. */
export const waitsOutsideTransactions = (impl: Impl) => withDb(async db => {
  const students = await enroll(db, 121)
  const reached = arrivals(120), release = gate()
  const first = students.slice(0, 120).map(s => impl.signIn(db, [s], s.pin, NET, { beforeFinalize: async () => { reached.arrive(); await release.wait() } }))
  await reached.all()
  let inTx = 0, windowStart = 0
  const tx = db.tx
  db.tx = (async (fn: (q: Queryable) => Promise<unknown>) => { const s = performance.now(); try { return await tx.call(db, fn) } finally { if (windowStart) inTx += performance.now() - Math.max(s, windowStart) } }) as Db['tx']
  windowStart = performance.now()
  const last = impl.signIn(db, [students[120]], students[120].pin, NET)
  await new Promise(r => setTimeout(r, 300))
  const unrelated = await timed(() => db.query('select 1'))             // waiting requests must not occupy the pool
  await new Promise(r => setTimeout(r, 300))
  const window = performance.now() - windowStart, share = inTx / window
  db.tx = tx; release.open()
  const all = await Promise.all([...first, last])
  assert.equal((await last).status, 'matched', 'a legitimate sign-in near capacity waits; it is not refused')
  assert.ok(all.every(r => r.status === 'matched'))
  assert.ok(share < 0.3, `the waiting sign-in spent ${(share * 100).toFixed(0)}% of its wait inside transactions`)
  assert.ok(unrelated.ms < 100, `an unrelated query during the wait took ${unrelated.ms} ms`)
  assert.deepEqual([await rows(db), await pendingRows(db)], [0, 0])
  return `121st sign-in waited; ${(share * 100).toFixed(1)}% of the wait inside short reserve transactions; unrelated query ${unrelated.ms} ms`
})

// ── bounded hashing ─────────────────────────────────────────────────────────

export const boundedHashing = (impl: Impl) => withDb(async db => {
  assert.ok(impl.verifySecretAsync, 'verifySecretAsync is exported')
  const c = impl.scryptConcurrency
  assert.ok(typeof c === 'number' && c >= 1 && c <= 3, `SCRYPT_CONCURRENCY ${c} is between 1 and 3 (below the default libuv threadpool of 4)`)
  const h = hashSecret('482915')
  assert.equal(await impl.verifySecretAsync!(h, '482915'), true)
  assert.equal(await impl.verifySecretAsync!(h, '482916'), false)
  assert.equal(await impl.verifySecretAsync!(null as unknown as string, '482915'), false)
  const students = await enroll(db, 20)
  const inst = instrumentScrypt()
  try { await Promise.all(students.map((s, i) => impl.signIn(db, pairOf(students, i), s.pin, NET))) } finally { inst.restore() }
  assert.equal(inst.stats.syncCalls, 0, 'no synchronous scrypt during sign-in')
  assert.ok(inst.stats.maxInFlight <= c!, `at most ${c} scrypt jobs at once (saw ${inst.stats.maxInFlight})`)
  return `SCRYPT_CONCURRENCY ${c}; max simultaneous scrypt jobs ${inst.stats.maxInFlight}`
})
