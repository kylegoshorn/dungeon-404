// P2-F authentication regression, concurrency and performance harness. Fictional data only.
//
// • The implementation under test is chosen in tests/auth-harness.ts (AUTH_IMPL: current | reference | auto).
// • NEEDS_PG scenarios need true parallelism: TEST_DATABASE_URL → a THROWAWAY local PostgreSQL. Otherwise skipped.
// • P2F scenarios state required P2-F behavior at full strength. Against the current code they are reported as
//   "todo" (expected failures). Against the reference model or production P2-F they are ordinary tests and must pass.
// • Everything else must hold before and after P2-F.
// Measurements and the decision record are in docs/AUTH_CONCURRENCY_TESTS.md.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import { setStudentActive } from '../src/lib/intake/enrollment.ts'
import { STUDENT_LOCK, clearStudentLockout, studentBucket } from '../src/lib/security/accounts.ts'
import { verifySecret, verifySecretAsync } from '../src/lib/secrets.ts'
import { hashSecret } from '../src/lib/seed.ts'
import * as C from './auth-checks.ts'
import { gate } from './auth-harness.ts'
import { IMPL, NEEDS_PG, P2F_ACTIVE, P2F_PENDING, REAL_PG, actorOf, classDb, enroll, eventLoopStall, instrumentScrypt, pairOf, pct, pendingRows, rows, sessionsFor, tally, timed, unrelatedReads, type Enrolled } from './auth-harness.ts'
import { WAIT_MAX_MS } from '../src/lib/security/login-locks.ts'
import type { Db } from '../src/lib/db.ts'

const NET = C.NET, WRONG = '000111', NETWORK_LIMIT = 120
/** todo marker for P2-F requirements: expected failures against the current code only. */
const P2F = P2F_ACTIVE ? false : P2F_PENDING
const both = { todo: P2F }
const pgOnly = (p2f = false) => ({ skip: NEEDS_PG, todo: p2f ? P2F : false })
type T = { after: (fn: () => Promise<void>) => void; diagnostic: (s: string) => void }
async function dbFor(t: T, max = 15) { const db = await classDb(max); t.after(() => db.close()); return db }
const check = (fn: (impl: typeof IMPL) => Promise<string>) => async (t: T) => t.diagnostic(await fn(IMPL))
const okStatuses = (statuses: string[], allowed: string[]) => assert.deepEqual(statuses.filter(s => !allowed.includes(s)), [], `unexpected statuses: ${JSON.stringify(tally(statuses))}`)

test(`implementation under test: ${IMPL.name}; real PostgreSQL: ${REAL_PG}`, t => { t.diagnostic(`AUTH_IMPL=${process.env.AUTH_IMPL ?? 'auto'}`) })

// ═════════════════════════ 1. Refund matrix and policy (deterministic, any database)

test('refund matrix (current policy): success 0 · wrong PIN 1/1/1 · ambiguous network only · P1-E confirm network + matched', check(C.refundMatrixUniversal))
test('exact refunds: an interleaved success never deletes another request\'s failure rows', check(C.exactRefund))
test('decision 7: more than 12 same-name candidates charge only the network; 12 are still verified', both, check(C.oversizedGroup))
test('oversized-group rule is still applied by the name sign-in action', () => {
  const src = readFileSync(new URL('../src/app/actions/auth.ts', import.meta.url), 'utf8')
  // P2-H: the candidate query lives in name-group.ts (shared with finalize's group re-read); the action calls it.
  const group = readFileSync(new URL('../src/lib/security/name-group.ts', import.meta.url), 'utf8')
  assert.match(src, /const candidates=await nameCandidates\(db,name\.first,name\.initial\)/)
  assert.match(group, /order by u\.id limit 13`/, 'candidate lookup still reads at most 13 rows')
  assert.match(src, /candidates\.length>12\?\[\]:candidates|signInStudent\(/, 'the >12 rule is applied (in the action today, or inside signInStudent)')
})
test('P2-F fails closed: verification crash, interrupted request and finalize failure leave at most one row per bucket', both, check(C.failClosed))
test('P2-F: a killed request\'s reservations expire into counted failures', both, check(C.expiredReservations))
test('P2-F: waiting near the limit is bounded and ends "busy", which is never counted as a failure', both, check(C.busyNotCounted))

// ═════════════════════════ 2. Credential changes during verification (deterministic)

test('P2-F: a PIN replaced after verification prevents the session', both, check(C.resetDuringVerification))
test('P2-F: deactivation after verification prevents the session', both, check(C.deactivatedDuringVerification))
test('P2-F: a same-name peer whose PIN becomes identical during verification prevents the session', both, check(C.peerPinChangedDuringVerification))
test('P2-F: a crawler rename during verification prevents the session', both, check(C.renamedDuringVerification))
test('accepted residual: a same-name peer added during verification cannot receive the session', check(C.peerAddedDuringVerification))

// ═════════════════════════ 3. Bulk resets, hashing, teacher recovery (deterministic)

test('P2-F: bulk PIN replacement hashes before the write transaction; six-digit codes; short transaction', both, check(C.bulkHashesOutsideTransaction))
test('P2-F: two simultaneous recoveries of one teacher: one valid password, audited, no hashing in the transaction', both, check(C.recoveryConcurrent))
test('P2-F: a teacher password verified before recovery commits cannot create a session', both, check(C.staffSessionAfterRecovery))
test('P2-F: bounded asynchronous scrypt (1–3 at once), no synchronous scrypt during sign-in', both, check(C.boundedHashing))
test('waiting near capacity: the 121st legitimate sign-in waits outside transactions and then succeeds', check(C.waitsOutsideTransactions))

// ═════════════════════════ 4. Classroom scale (real PostgreSQL)

test('30 simultaneous sign-ins: all succeed, nothing recorded', pgOnly(), async t => {
  const db = await dbFor(t); const s = await enroll(db, 30)
  const { result, ms } = await timed(() => Promise.all(s.map(x => IMPL.signIn(db, [x], x.pin, NET))))
  assert.deepEqual(tally(result.map(r => r.status)), { matched: 30 })
  assert.deepEqual([await rows(db), await pendingRows(db)], [0, 0])
  t.diagnostic(`30 sign-ins in ${ms} ms`)
})

// Timing (Gemini P2-H review, finding M-2). 30 same-name pairs = 60 scrypt verifications through SCRYPT_CONCURRENCY 2, so
// the slowest sign-in can never beat "60 hashes at concurrency 2" on the machine running the test (the HASH FLOOR:
// ~0.9 s on a 2-CPU developer machine, 1.1–1.2 s on a slow shared GitHub runner, ~1.7 s on one CPU). Measured on
// 2026-12-21 the overhead P2-F adds on top of that floor was 16–148 ms at 1, 2 and 4 CPUs. Therefore:
//   • everywhere:            overhead beyond the floor measured in this same test < 250 ms (locking, queueing, pool),
//                            plus the unchanged 150 ms unrelated-read bound — independent of how fast the CPU is;
//   • calibrated benchmark:  AUTH_PERF_STRICT=1 also enforces the absolute 1.0 s target unchanged (the benchmark
//                            host must have a hash floor under 1.0 s, or the target is physically unreachable).
// Production timeouts, limits and hashing cost are not changed by this split.
const PERF_STRICT = process.env.AUTH_PERF_STRICT === '1'
const OVERHEAD_BUDGET_MS = 250
async function hashFloorMs() {
  const h = hashSecret('482915'), start = performance.now()
  await Promise.all(Array.from({ length: 60 }, () => verifySecretAsync(h, '000000')))
  return Math.round(performance.now() - start)
}

test(`P2-F: 30 simultaneous same-name sign-ins — overhead beyond the hash floor < ${OVERHEAD_BUDGET_MS} ms${PERF_STRICT ? ' and within 1.0 s (calibrated benchmark)' : ''}; unrelated reads under 150 ms`, pgOnly(true), async t => {
  const db = await dbFor(t); const s = await enroll(db, 60)
  const before = await hashFloorMs()
  const stop = unrelatedReads(db)
  const lat = await Promise.all(s.slice(0, 30).map(async (x, i) => { const r = await timed(() => IMPL.signIn(db, pairOf(s, i), x.pin, NET)); assert.equal(r.result.status, 'matched'); return r.ms }))
  const reads = await stop()
  const floor = Math.min(before, await hashFloorMs()), slowest = Math.max(...lat)
  t.diagnostic(`hash floor ${floor} ms; sign-in p50 ${pct(lat, 0.5)} / max ${slowest} ms (overhead ${slowest - floor} ms); unrelated reads p95 ${pct(reads, 0.95)} / max ${Math.round(Math.max(...reads))} ms; absolute 1.0 s target ${PERF_STRICT ? 'ENFORCED' : `reported only (${slowest < 1000 ? 'met' : 'not met'} on this host; set AUTH_PERF_STRICT=1 on the calibrated benchmark host)`}`)
  assert.ok(slowest - floor < OVERHEAD_BUDGET_MS, `slowest sign-in ${slowest} ms is ${slowest - floor} ms over this machine's hash floor of ${floor} ms`)
  assert.ok(Math.max(...reads) < 150, `slowest unrelated read ${Math.round(Math.max(...reads))} ms`)
  if (PERF_STRICT) {
    assert.ok(floor < 1000, `AUTH_PERF_STRICT host is not calibrated: 60 hashes at concurrency 2 take ${floor} ms`)
    assert.ok(slowest < 1000, `slowest sign-in ${slowest} ms`)
  }
})

test('150 simultaneous sign-ins from one network: none refused as invalid or locked; nothing recorded', pgOnly(), async t => {
  const db = await dbFor(t); const s = await enroll(db, 150)
  const stop = unrelatedReads(db)
  const { result, ms } = await timed(() => Promise.all(s.map(x => IMPL.signIn(db, [x], x.pin, NET))))
  const reads = await stop(), statuses = tally(result.map(r => r.status))
  t.diagnostic(`150 in ${ms} ms: ${JSON.stringify(statuses)}; unrelated reads p95 ${pct(reads, 0.95)} ms`)
  assert.deepEqual(statuses, { matched: 150 })
  assert.deepEqual([await rows(db), await pendingRows(db)], [0, 0])
})

test('150 sign-ins spread over 3 seconds: all succeed', pgOnly(), async t => {
  const db = await dbFor(t); const s = await enroll(db, 150)
  const lat: number[] = []
  const result = await Promise.all(s.map(async (x, i) => { await new Promise(r => setTimeout(r, i * 20)); const r = await timed(() => IMPL.signIn(db, [x], x.pin, NET)); lat.push(r.ms); return r.result }))
  assert.deepEqual(tally(result.map(r => r.status)), { matched: 150 })
  t.diagnostic(`spread over 3 s: per-request p50 ${pct(lat, 0.5)} / p95 ${pct(lat, 0.95)} / max ${Math.max(...lat)} ms`)
})

test('P2-F: database pool responsiveness — unrelated reads p95 under 250 ms during 150 simultaneous sign-ins (pool 15)', pgOnly(true), async t => {
  const db = await dbFor(t, 15); const s = await enroll(db, 150)
  const stop = unrelatedReads(db)
  const { ms } = await timed(() => Promise.all(s.map(x => IMPL.signIn(db, [x], x.pin, NET))))
  const reads = await stop()
  t.diagnostic(`150 sign-ins ${ms} ms; unrelated reads p50 ${pct(reads, 0.5)} / p95 ${pct(reads, 0.95)} / max ${Math.round(Math.max(...reads))} ms (n=${reads.length})`)
  assert.ok(pct(reads, 0.95) < 250, `p95 ${pct(reads, 0.95)} ms`)
})

test('P2-F: the server is not blocked by PIN hashing during 30 same-name sign-ins; threadpool stays responsive', pgOnly(true), async t => {
  const db = await dbFor(t); const s = await enroll(db, 60)
  const probes: number[] = []; let probing = true
  const probe = (async () => { while (probing) { const p = performance.now(); await fs.stat(new URL(import.meta.url)); probes.push(performance.now() - p); await new Promise(r => setTimeout(r, 5)) } })()
  const { stallMs, blockedMs } = await eventLoopStall(() => Promise.all(s.slice(0, 30).map((x, i) => IMPL.signIn(db, pairOf(s, i), x.pin, NET))))
  probing = false; await probe
  t.diagnostic(`largest stall ${stallMs} ms, total blocked ${blockedMs} ms, threadpool probe max ${Math.round(Math.max(...probes))} ms`)
  assert.ok(stallMs < 50, `stall ${stallMs} ms`); assert.ok(blockedMs < 150, `blocked ${blockedMs} ms`)
  assert.ok(Math.max(...probes) < 50, `threadpool probe ${Math.round(Math.max(...probes))} ms`)
})

// ═════════════════════════ 5. Limits under concurrency (decision 6) and the waiting mechanism

test('12 simultaneous wrong PINs on one account: exactly 8 counted; the rest refused', pgOnly(), async t => {
  const db = await dbFor(t); const [v] = await enroll(db, 1)
  const out = await Promise.all(Array.from({ length: 12 }, () => IMPL.signIn(db, [v], WRONG, NET)))
  const statuses = out.map(r => r.status)
  assert.equal(statuses.filter(s => s === 'invalid').length, STUDENT_LOCK.max); okStatuses(statuses, ['invalid', 'locked', 'busy'])
  assert.equal(await rows(db, studentBucket(v.crawler_name)), STUDENT_LOCK.max)
  assert.equal((await IMPL.signIn(db, [v], v.pin, NET)).status, 'locked')
  t.diagnostic(JSON.stringify(tally(statuses)))
})

test('400 simultaneous wrong PINs from one network: exactly 120 counted', pgOnly(), async t => {
  const db = await dbFor(t, 55); const a = await enroll(db, 400, () => '246813')
  const { result, ms } = await timed(() => Promise.all(a.map(x => IMPL.signIn(db, [x], WRONG, NET))))
  const statuses = result.map(r => r.status)
  assert.equal(statuses.filter(s => s === 'invalid').length, NETWORK_LIMIT); okStatuses(statuses, ['invalid', 'locked', 'busy'])
  assert.equal(await rows(db, NET), NETWORK_LIMIT); assert.equal(await pendingRows(db), 0)
  t.diagnostic(`${ms} ms: ${JSON.stringify(tally(statuses))}`)
})

test('mixed below the limit: 100 legitimate + 60 wrong at once — every student signs in, exactly 60 counted', pgOnly(), async t => {
  const db = await dbFor(t); const legit = await enroll(db, 100), victims = await enroll(db, 60)
  const out = await Promise.all([...legit.map(x => IMPL.signIn(db, [x], x.pin, NET)), ...victims.map(x => IMPL.signIn(db, [x], WRONG, NET))])
  assert.deepEqual(tally(out.slice(0, 100).map(r => r.status)), { matched: 100 })
  assert.deepEqual(tally(out.slice(100).map(r => r.status)), { invalid: 60 })
  assert.equal(await rows(db, NET), 60)
  for (const v of victims) assert.equal(await rows(db, studentBucket(v.crawler_name)), 1)
  assert.equal(await pendingRows(db), 0)
})

// Mixed above the limit (Gemini P2-H review, finding M-2). How many failures the BURST counts depends on CPU speed:
// when the CPU is starved, bots near the limit wait (outside any transaction) for in-flight legitimate attempts, and a
// legitimate success that finishes after WAIT_MAX_MS refunds its reservation after those bots already answered "busy"
// (reproduced at one CPU: 112–116 counted, every "busy" after >= 3 s). "busy" is the designed, safe outcome: nothing
// recorded, nothing verified, no session. So the burst asserts exact accounting and proves any shortfall is "busy";
// the follow-up then saturates deterministically to exactly 120 and shows the next attempt is refused.
async function burstAccounting(t: T, db: Db, legit: Enrolled[], bots: Enrolled[], out: Outcome[], scrypt: { asyncCalls: number; syncCalls: number }) {
  const of = (s: string) => out.filter(o => o.r.status === s)
  const [matched, invalid, locked, busy] = ['matched', 'invalid', 'locked', 'busy'].map(of)
  okStatuses(out.map(o => o.r.status), ['matched', 'invalid', 'locked', 'busy'])
  const counted = await rows(db, NET)
  // Exact accounting: every "invalid" answer is exactly one counted network failure, never more than the limit.
  assert.equal(invalid.length, counted, 'invalid answers === counted network failures')
  assert.ok(counted <= NETWORK_LIMIT, `never over ${NETWORK_LIMIT}: ${counted}`)
  assert.equal(await pendingRows(db), 0, 'no leaked pending reservations')
  // Accounts: no legitimate student charged or shown "wrong PIN"; no account over its own limit.
  assert.deepEqual(invalid.filter(o => o.legit), [], 'no legitimate student shown "wrong PIN"')
  for (const x of legit) assert.equal(await rows(db, studentBucket(x.crawler_name)), 0, 'legitimate accounts never charged')
  const [{ n: perAccountMax }] = await db.query<{ n: number }>(`select coalesce(max(n), 0)::int as n from (select count(*) as n from login_attempts where bucket like 'student-name:%' group by bucket) c`)
  assert.ok(perAccountMax <= STUDENT_LOCK.max, `an account has ${perAccountMax} failures`)
  // Sessions: exactly one per legitimate "matched" answer; none for bots, "busy" or "locked".
  assert.deepEqual(matched.filter(o => !o.legit), [], 'no wrong PIN ever matched')
  for (const o of out) assert.equal(await sessionsFor(db, o.x.id), o.r.status === 'matched' ? 1 : 0, `sessions for a ${o.legit ? 'legitimate' : 'bot'} "${o.r.status}" answer`)
  // "busy" and "locked" verify nothing: one scrypt verification per matched/invalid answer (one candidate each), none
  // for the rest; and they carry no account.
  assert.equal(scrypt.asyncCalls + scrypt.syncCalls, matched.length + invalid.length, 'credentials verified only for matched/invalid answers')
  assert.equal(scrypt.syncCalls, 0)
  for (const o of [...busy, ...locked]) assert.equal(o.r.student, null, '"busy"/"locked" identifies no account')
  // Any shortfall is "busy": "locked" is decided from COMMITTED failures only and committed failures are never removed,
  // so below the limit no bot can be "locked" — every uncounted bot answered "busy".
  const shortfall = NETWORK_LIMIT - counted, busyBots = busy.filter(o => !o.legit).length
  const waited = busy.filter(o => o.ms >= WAIT_MAX_MS).length
  if (shortfall > 0) {
    assert.deepEqual(locked, [], 'below the limit nothing is "locked"')
    assert.equal(busyBots, bots.length - counted, 'every uncounted bot answered "busy"')
    assert.ok(busyBots >= shortfall)
  }
  t.diagnostic(`burst: ${JSON.stringify(tally(out.map(o => o.r.status)))}; counted ${counted}/${NETWORK_LIMIT} (shortfall ${shortfall}); legitimate ${JSON.stringify(tally(out.filter(o => o.legit).map(o => o.r.status)))}; "busy" after the ${WAIT_MAX_MS} ms wait: ${waited}/${busy.length}`)
  return counted
}

/** Deterministic: one attempt at a time, top the network up to exactly 120, then the next attempt is refused unverified. */
async function saturateThenRefuse(db: Db, wrong: Enrolled[], correct: Enrolled) {
  const counted = await rows(db, NET)
  for (let i = 0; i < NETWORK_LIMIT - counted; i++) assert.equal((await IMPL.signIn(db, [wrong[i % wrong.length]], WRONG, NET)).status, 'invalid', `top-up failure ${counted + i + 1}`)
  assert.equal(await rows(db, NET), NETWORK_LIMIT, 'exactly 120 counted')
  const sessions = await sessionsFor(db, correct.id), inst = instrumentScrypt()
  let next
  try { next = await IMPL.signIn(db, [correct], correct.pin, NET) } finally { inst.restore() }
  assert.equal(next.status, 'locked', 'the 121st attempt is refused, even with the correct PIN')
  assert.equal(inst.stats.asyncCalls + inst.stats.syncCalls, 0, 'and its PIN is never verified')
  assert.equal(await sessionsFor(db, correct.id), sessions, 'no session')
  assert.equal((await IMPL.signIn(db, [wrong[0]], WRONG, NET)).status, 'locked')
  assert.deepEqual([await rows(db, NET), await pendingRows(db)], [NETWORK_LIMIT, 0], 'still exactly 120; nothing pending')
  assert.equal(await rows(db, studentBucket(correct.crawler_name)), 0, 'the refused student is not charged')
}

type Outcome = { legit: boolean; x: Enrolled; r: Awaited<ReturnType<typeof IMPL.signIn>>; ms: number }
test('mixed above the limit: 30 legitimate + 200 malicious — exact accounting, never over 120, any shortfall is "busy"; then exactly 120 and the next attempt is refused', pgOnly(), async t => {
  const db = await dbFor(t, 25); const legit = await enroll(db, 30), bots = await enroll(db, 200, () => '246813')
  const order = [...legit.map(x => ({ legit: true, x, pin: x.pin })), ...bots.map(x => ({ legit: false, x, pin: WRONG }))].sort(() => Math.random() - 0.5)
  const inst = instrumentScrypt()
  let out: Outcome[]
  try { out = await Promise.all(order.map(async o => { const s = performance.now(); const r = await IMPL.signIn(db, [o.x], o.pin, NET); return { legit: o.legit, x: o.x, r, ms: performance.now() - s } })) }
  finally { inst.restore() }
  await burstAccounting(t, db, legit, bots, out, inst.stats)
  const idle = legit.find(x => !out.some(o => o.x.id === x.id && o.r.status === 'matched')) ?? legit[0]
  await saturateThenRefuse(db, bots, idle)
})

test('network saturation, one attempt at a time: exactly 120 counted; the 121st is refused unverified, even with the correct PIN', pgOnly(), async t => {
  const db = await dbFor(t, 5); const bots = await enroll(db, 120, () => '246813'), [student] = await enroll(db, 1)
  await saturateThenRefuse(db, bots, student)
  for (const b of bots) assert.equal(await rows(db, studentBucket(b.crawler_name)), 1, 'each wrong PIN charged its own account once; the refused attempt charged nothing')
  t.diagnostic('deterministic: 120 sequential wrong PINs → 120 counted; 121st locked')
})

test('burst at the edge: 115 prior failures, then 30 legitimate + 10 wrong — exactly 5 more counted; never over 120', pgOnly(), async t => {
  const db = await dbFor(t); const legit = await enroll(db, 30), bots = await enroll(db, 10, () => '246813')
  await db.query(`insert into login_attempts(bucket) select $1 from generate_series(1, 115)`, [NET])
  const out = await Promise.all([...legit.map(x => IMPL.signIn(db, [x], x.pin, NET)), ...bots.map(x => IMPL.signIn(db, [x], WRONG, NET))])
  assert.equal(await rows(db, NET), NETWORK_LIMIT)
  assert.equal(out.filter(r => r.status === 'invalid').length, 5)
  okStatuses(out.slice(0, 30).map(r => r.status), ['matched', 'locked', 'busy'])
  assert.equal(await pendingRows(db), 0)
  t.diagnostic(`legitimate: ${JSON.stringify(tally(out.slice(0, 30).map(r => r.status)))}; wrong: ${JSON.stringify(tally(out.slice(30).map(r => r.status)))}`)
})

test('P2-F: resource exhaustion — 2000 simultaneous wrong attempts from one network stay bounded', pgOnly(true), async t => {
  const db = await dbFor(t, 15); const bots = await enroll(db, 2000, () => '246813')
  const rss0 = process.memoryUsage().rss; let rssPeak = rss0
  const sampler = setInterval(() => { rssPeak = Math.max(rssPeak, process.memoryUsage().rss) }, 20)
  const stop = unrelatedReads(db, 25)
  const { result, ms } = await timed(() => Promise.all(bots.map(x => IMPL.signIn(db, [x], WRONG, NET))))
  clearInterval(sampler); const reads = await stop()
  const statuses = result.map(r => r.status)
  t.diagnostic(`${ms} ms; ${JSON.stringify(tally(statuses))}; RSS +${Math.round((rssPeak - rss0) / 1048576)} MB; unrelated reads p95 ${pct(reads, 0.95)} ms; waiters max ${IMPL.stats?.maxWaiting ?? 'n/a'}, admitted hashes max ${IMPL.stats?.maxAdmitted ?? 'n/a'}`)
  assert.equal(await rows(db, NET), NETWORK_LIMIT); assert.equal(await pendingRows(db), 0)
  okStatuses(statuses, ['invalid', 'locked', 'busy'])
  assert.ok(ms < 30000, `resolved in ${ms} ms`)
  assert.ok(rssPeak - rss0 < 256 * 1048576, 'memory bounded')
  assert.ok(pct(reads, 0.95) < 500, `unrelated reads p95 ${pct(reads, 0.95)} ms`)
})

// ═════════════════════════ 6. Races: resets, deactivation, recovery, lock ordering

test('P2-F: 100 timed PIN-reset races leave no old-PIN session', pgOnly(true), async t => {
  const db = await dbFor(t); const [s] = await enroll(db, 1); const admin = await actorOf(db, 'admin')
  let stale = 0
  for (let run = 0; run < 100; run++) {
    await db.query('update app_users set password_hash = $2 where id = $1', [s.id, s.password_hash])
    await db.query('delete from sessions where user_id = $1', [s.id]); await db.query('delete from login_attempts')
    await Promise.all([IMPL.signIn(db, [s], s.pin, NET).catch(() => null), (async () => { await new Promise(r => setTimeout(r, Math.random() * 60)); await IMPL.bulkReplace(db, admin, [s.id]) })()])
    if (await sessionsFor(db, s.id)) stale++
  }
  t.diagnostic(`old-PIN sessions surviving a concurrent reset: ${stale}/100`)
  assert.equal(stale, 0)
})

test('P2-F: 100 timed deactivation races leave no session row on a deactivated account', pgOnly(true), async t => {
  const db = await dbFor(t); const [s] = await enroll(db, 1); const admin = await actorOf(db, 'admin')
  let stale = 0
  for (let run = 0; run < 100; run++) {
    await db.query('update app_users set active = true where id = $1', [s.id])
    await db.query('delete from sessions where user_id = $1', [s.id]); await db.query('delete from login_attempts')
    await Promise.all([IMPL.signIn(db, [s], s.pin, NET).catch(() => null), (async () => { await new Promise(r => setTimeout(r, Math.random() * 60)); await db.tx(q => setStudentActive(q, admin.id, s.id, false)) })()])
    if (await sessionsFor(db, s.id)) stale++
  }
  t.diagnostic(`session rows on a deactivated account: ${stale}/100`)
  assert.equal(stale, 0)
})

test('P2-F: overlapping bulk resets in opposite order with simultaneous sign-ins never deadlock (5 runs)', pgOnly(true), async t => {
  const db = await dbFor(t, 20); const admin = await actorOf(db, 'admin')
  const s = await enroll(db, 40)
  const a = s.slice(0, 30).map(x => x.id), b = s.slice(10, 40).map(x => x.id).reverse()
  const failures: string[] = [], ms: number[] = []
  for (let run = 0; run < 5; run++) {
    const settled = await Promise.allSettled([timed(() => IMPL.bulkReplace(db, admin, a)), timed(() => IMPL.bulkReplace(db, admin, b)), ...s.slice(0, 20).map(x => IMPL.signIn(db, [x], x.pin, NET))])
    settled.forEach((r, i) => { if (r.status === 'rejected') failures.push(`${i < 2 ? 'bulk' : 'sign-in'}: ${(r.reason as { code?: string }).code ?? (r.reason as Error).message}`); else if (i < 2) ms.push((r.value as { ms: number }).ms) })
  }
  t.diagnostic(`bulk reset ms (including hashing): ${ms.join(', ')}; failures: ${failures.join('; ') || 'none'}`)
  assert.deepEqual(failures, [])
})

test('P2-F: a bulk reset racing old-PIN sign-ins of the same students leaves no old-PIN session (10 runs)', pgOnly(true), async t => {
  const db = await dbFor(t, 20); const admin = await actorOf(db, 'admin'); const s = await enroll(db, 20)
  let stale = 0
  for (let run = 0; run < 10; run++) {
    for (const x of s) await db.query('update app_users set password_hash = $2 where id = $1', [x.id, x.password_hash])
    await db.query('delete from sessions where user_id = any($1::uuid[])', [s.map(x => x.id)]); await db.query('delete from login_attempts')
    await Promise.all([...s.map(x => IMPL.signIn(db, [x], x.pin, NET).catch(() => null)), (async () => { await new Promise(r => setTimeout(r, 20)); await IMPL.bulkReplace(db, admin, s.map(x => x.id)) })()])
    for (const x of s) { const [u] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [x.id]); if (verifySecret(u.password_hash, x.pin) === false) stale += await sessionsFor(db, x.id) }
  }
  t.diagnostic(`old-PIN sessions after bulk reset: ${stale}`)
  assert.equal(stale, 0)
})

test('P2-F: simultaneous teacher recoveries and teacher sign-ins never deadlock and leave no pre-recovery session (20 runs)', pgOnly(true), async t => {
  const db = await dbFor(t); const admin = await actorOf(db, 'admin'), teacher = await actorOf(db, 'teacher')
  const known = hashSecret('fictional-teacher-pass')
  let stale = 0; const failures: string[] = []
  for (let run = 0; run < 20; run++) {
    await db.query('update app_users set password_hash = $2 where id = $1', [teacher.id, known]); await db.query('delete from sessions where user_id = $1', [teacher.id])
    const r = await Promise.allSettled([IMPL.recover(db, admin, teacher.id, 'Fictional identity check'), IMPL.recover(db, admin, teacher.id, 'Fictional identity check 2'), IMPL.staffSignIn(db, teacher.username, 'fictional-teacher-pass')])
    r.forEach(x => { if (x.status === 'rejected') failures.push(String((x.reason as Error).message)) })
    stale += await sessionsFor(db, teacher.id)
  }
  t.diagnostic(`sessions surviving recovery: ${stale}; failures: ${failures.join('; ') || 'none'}`)
  assert.deepEqual(failures, []); assert.equal(stale, 0)
})

test('concurrent lockout clearing, wrong PINs and a correct PIN never error and never exceed the account limit', pgOnly(), async t => {
  const db = await dbFor(t); const [s] = await enroll(db, 1); const admin = await actorOf(db, 'admin'); const b = studentBucket(s.crawler_name)
  await db.query(`insert into login_attempts(bucket) select $1 from generate_series(1, $2::int)`, [b, STUDENT_LOCK.max])
  const settled = await Promise.allSettled([db.tx(q => clearStudentLockout(q, admin, s.id, 'fictional concurrency test')), db.tx(q => clearStudentLockout(q, admin, s.id, 'fictional concurrency test')),
    ...Array.from({ length: 6 }, () => IMPL.signIn(db, [s], WRONG, NET)), IMPL.signIn(db, [s], s.pin, NET)])
  assert.deepEqual(settled.filter(r => r.status === 'rejected'), [])
  assert.ok(await rows(db, b) <= STUDENT_LOCK.max)
  await db.tx(q => clearStudentLockout(q, admin, s.id, 'fictional concurrency test'))
  assert.equal((await IMPL.signIn(db, [s], s.pin, NET)).status, 'matched')
})

test('an interrupted request (connection killed while holding sign-in locks) leaves no stuck lock; the next proceeds', pgOnly(), async t => {
  const db = await dbFor(t); const group = await enroll(db, 12)
  // Hold the network lock so the sign-in queues inside its transaction (holding its account locks), then kill it.
  const holding = gate(), release = gate()
  const blocker = db.tx(async q => { await q.query('select pg_advisory_xact_lock(hashtextextended($1::text,0))', [`student-login:${NET}`]); holding.open(); await release.wait() })
  await holding.wait()
  const attempt = IMPL.signIn(db, group, WRONG, NET).then(() => 'completed', (e: Error) => `rejected: ${e.message}`)
  let victim = 0
  for (let i = 0; i < 500 && !victim; i++) {
    const [w] = await db.query<{ pid: number }>(`select pid from pg_locks where locktype = 'advisory' and not granted and database = (select oid from pg_database where datname = current_database()) limit 1`)
    if (w) victim = w.pid; else await new Promise(r => setTimeout(r, 10))
  }
  assert.ok(victim, 'found the sign-in waiting inside its transaction')
  const [held] = await db.query<{ n: number }>(`select count(*)::int as n from pg_locks where locktype = 'advisory' and granted and pid = $1`, [victim])
  await db.query('select pg_terminate_backend($1)', [victim])
  release.open(); await blocker
  const outcome = await attempt
  assert.match(outcome, /^rejected/, 'the interrupted request fails; it does not sign anyone in')
  const next = await timed(() => IMPL.signIn(db, group, WRONG, NET))
  assert.equal(next.result.status, 'invalid'); assert.ok(next.ms < 5000, `next attempt took ${next.ms} ms`)
  assert.equal(await pendingRows(db), 0)
  t.diagnostic(`killed while holding ${held.n} account lock(s); rows recorded by the killed request: ${(await rows(db, NET)) - 1}; next attempt ${next.ms} ms`)
})

test('baseline: synchronous scrypt cost on this machine (N=16384)', t => {
  const h = hashSecret('482915'); const s = performance.now()
  for (let i = 0; i < 10; i++) verifySecret(h, '482915')
  t.diagnostic(`synchronous verifySecret: ${((performance.now() - s) / 10).toFixed(1)} ms per hash`)
})
