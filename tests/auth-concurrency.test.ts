// P2-F authentication concurrency and performance harness. Fictional data only.
//
// • Scenarios marked NEEDS_PG need true parallelism and run only with TEST_DATABASE_URL set to a THROWAWAY local
//   PostgreSQL (scripts/throwaway-postgres.sh). Without it they are reported as skipped.
// • Scenarios marked P2F_PENDING state required P2-F behavior with full-strength assertions. They are expected to
//   fail against f627162 and are reported as "todo" so the suite stays green; remove the marker when P2-F lands.
// • Everything else documents behavior that must hold before and after P2-F.
// Baselines from these diagnostics are recorded in docs/AUTH_CONCURRENCY_TESTS.md.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attemptStudentPin } from '../src/lib/security/student-sign-in.ts'
import { studentBucket, STUDENT_LOCK, clearStudentLockout, replaceStudentCodes } from '../src/lib/security/accounts.ts'
import { setStudentActive } from '../src/lib/intake/enrollment.ts'
import { hashSecret } from '../src/lib/seed.ts'
import * as secrets from '../src/lib/secrets.ts'
import type { Db } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { NEEDS_PG, P2F_PENDING, REAL_PG, attemptsTable, eventLoopStall, fictional, finishSession, pct, poolDb, rows, signIn, tally, timed, unrelatedReads, type Candidate } from './auth-harness.ts'

const NET = 'student:fictional-school-network'
const NETWORK_LIMIT = 120

async function unseeded(t: { after: (fn: () => Promise<void>) => void }, max = 15) {
  const db = await poolDb({ max }); await attemptsTable(db); t.after(() => db.close()); return db
}
async function seeded(t: { after: (fn: () => Promise<void>) => void }, max = 15) {
  const db = await poolDb({ max, seeded: true }); t.after(() => db.close()); return db
}
const admin = async (db: Db) => { const [a] = await db.query<{ id: string }>("select id from app_users where role='admin' order by id limit 1"); return { id: a.id, role: 'admin' } as SessionUser }
/** Real seeded students with a known fictional PIN each, as sign-in candidates. */
async function realStudents(db: Db, n: number, pinFor: (i: number) => string = i => String(610000 + i)) {
  const list = await db.query<{ id: string; crawler_name: string; is_demo: boolean }>(
    `select u.id, s.crawler_name, u.is_demo from students s join app_users u on u.id = s.user_id where u.active order by s.crawler_name limit $1`, [n])
  assert.equal(list.length, n, 'seed has enough fictional students')
  const out: (Candidate & { pin: string })[] = []
  for (const [i, s] of list.entries()) {
    const pin = pinFor(i), password_hash = hashSecret(pin)
    await db.query('update app_users set password_hash=$2 where id=$1', [s.id, password_hash])
    out.push({ ...s, pin, password_hash })
  }
  return out
}
const sessionsFor = async (db: Db, id: string) => (await db.query<{ n: number }>('select count(*)::int as n from sessions where user_id=$1', [id]))[0].n

// ───────────────────────────────────────────── classroom-scale success

test('30 simultaneous correct sign-ins from one school network all succeed and leave no failure rows', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t)
  const students = fictional(30, 'Burst')
  const { result, ms } = await timed(() => Promise.all(students.map(s => signIn(db, [s], s.pin, NET))))
  assert.deepEqual(tally(result.map(r => r.status)), { matched: 30 })
  assert.equal(await rows(db), 0)
  t.diagnostic(`baseline: 30 one-candidate sign-ins finished in ${ms} ms`)
})

test('P2-F: 30 simultaneous two-candidate sign-ins finish within 1.0 s while unrelated reads stay under 150 ms', { skip: NEEDS_PG, todo: P2F_PENDING }, async t => {
  const db = await unseeded(t)
  const students = fictional(60, 'Pair')                          // students 2k and 2k+1 share a first name and initial
  const pairOf = (i: number) => [students[i - (i % 2)], students[i - (i % 2) + 1]]
  const stop = unrelatedReads(db)
  const latencies = await Promise.all(students.slice(0, 30).map(async (s, i) => (await timed(() => signIn(db, pairOf(i), s.pin, NET))).ms))
  const reads = await stop()
  t.diagnostic(`sign-in p50 ${pct(latencies, 0.5)} ms, max ${Math.max(...latencies)} ms; unrelated read p95 ${pct(reads, 0.95)} ms, max ${Math.round(Math.max(...reads))} ms`)
  assert.ok(Math.max(...latencies) < 1000, `slowest sign-in ${Math.max(...latencies)} ms`)
  assert.ok(Math.max(...reads) < 150, `slowest unrelated read ${Math.round(Math.max(...reads))} ms`)
})

test('150 successful sign-ins from one shared network are never refused and record nothing', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t)
  const students = fictional(150, 'School')
  const { result, ms } = await timed(() => Promise.all(students.map(s => signIn(db, [s], s.pin, NET))))
  assert.deepEqual(tally(result.map(r => r.status)), { matched: 150 })
  assert.equal(await rows(db, NET), 0)
  t.diagnostic(`baseline: 150 simultaneous sign-ins finished in ${ms} ms`)
})

// ───────────────────────────────────────────── limits under concurrency (must hold before and after P2-F)

test('12 simultaneous wrong PINs against one account: exactly 8 counted, 4 refused as locked', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t)
  const [victim] = fictional(1, 'Target')
  const out = await Promise.all(Array.from({ length: 12 }, () => signIn(db, [victim], '000111', NET)))
  assert.deepEqual(tally(out.map(r => r.status)), { invalid: STUDENT_LOCK.max, locked: 12 - STUDENT_LOCK.max })
  assert.equal(await rows(db, studentBucket(victim.crawler_name)), STUDENT_LOCK.max)
  // The correct PIN is refused while locked.
  assert.equal((await signIn(db, [victim], victim.pin, NET)).status, 'locked')
})

test('400 simultaneous wrong PINs from one network across 400 accounts: exactly 120 counted', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t, 55)
  const accounts = fictional(400, 'Spray', () => '246813')
  const { result, ms } = await timed(() => Promise.all(accounts.map(a => signIn(db, [a], '000111', NET))))
  assert.deepEqual(tally(result.map(r => r.status)), { invalid: NETWORK_LIMIT, locked: 400 - NETWORK_LIMIT })
  assert.equal(await rows(db, NET), NETWORK_LIMIT)
  t.diagnostic(`baseline: 400 wrong attempts resolved in ${ms} ms`)
})

test('mixed traffic: correct sign-ins record nothing; each wrong PIN is counted once for its account and the network', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t)
  const students = fictional(30, 'Mixed')
  const out = await Promise.all(students.flatMap(s => [signIn(db, [s], s.pin, NET), signIn(db, [s], '000111', NET)]))
  assert.deepEqual(tally(out.map(r => r.status)), { matched: 30, invalid: 30 })
  assert.equal(await rows(db, NET), 30)
  for (const s of students) assert.equal(await rows(db, studentBucket(s.crawler_name)), 1)
})

// ───────────────────────────────────────────── same-name students and identical PINs

test('same-name students signing in simultaneously each reach their own account; nothing is recorded', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t)
  const students = fictional(20, 'Twin')
  const pairOf = (i: number) => [students[i - (i % 2)], students[i - (i % 2) + 1]]
  const out = await Promise.all(students.flatMap((s, i) => [0, 1, 2].map(async () => ({ want: s.id, got: await signIn(db, pairOf(i), s.pin, NET) }))))
  for (const { want, got } of out) { assert.equal(got.status, 'matched'); assert.equal((got.student as Candidate).id, want) }
  assert.equal(await rows(db), 0)
})

test('identical PINs among same-name students never sign in; only the network is charged, even under concurrency', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t)
  const pair = fictional(2, 'Same', () => '482915')
  const out = await Promise.all(Array.from({ length: 10 }, () => signIn(db, pair, '482915', NET)))
  assert.deepEqual(tally(out.map(r => r.status)), { invalid: 10 })
  assert.equal(await rows(db, NET), 10)
  for (const p of pair) assert.equal(await rows(db, studentBucket(p.crawler_name)), 0)
})

// ───────────────────────────────────────────── credential changes during sign-in (deterministic: any database)

test('P2-F: a PIN replacement committed after verification prevents the old-PIN session', { todo: P2F_PENDING }, async t => {
  const db = await seeded(t)
  const [s] = await realStudents(db, 1)
  const attempt = await attemptStudentPin(db, [s], s.pin, NET, s.crawler_name)
  assert.equal(attempt.status, 'matched')
  const actor = await admin(db)
  await db.tx(q => replaceStudentCodes(q, actor, [s.id]))                     // teacher replaces the code now
  const created = await finishSession(db, attempt as typeof attempt & { status: 'matched' }, `stale-${Math.random()}`)
  assert.equal(created, false, 'no session may be created from a credential that was replaced')
  assert.equal(await sessionsFor(db, s.id), 0)
})

test('P2-F: deactivation committed after verification prevents the session row', { todo: P2F_PENDING }, async t => {
  const db = await seeded(t)
  const [s] = await realStudents(db, 1)
  const actor = await admin(db)
  const attempt = await attemptStudentPin(db, [s], s.pin, NET, s.crawler_name)
  assert.equal(attempt.status, 'matched')
  await db.tx(q => setStudentActive(q, actor.id, s.id, false))
  assert.equal(await finishSession(db, attempt as typeof attempt & { status: 'matched' }, `inactive-${Math.random()}`), false)
  assert.equal(await sessionsFor(db, s.id), 0)
})

test('P2-F: 100 timed races between an old-PIN sign-in and a PIN replacement leave no old-PIN session', { skip: NEEDS_PG, todo: P2F_PENDING }, async t => {
  const db = await seeded(t)
  const [s] = await realStudents(db, 1)
  const actor = await admin(db)
  let stale = 0
  for (let run = 0; run < 100; run++) {
    await db.query('update app_users set password_hash=$2 where id=$1', [s.id, s.password_hash])
    await db.query('delete from sessions where user_id=$1', [s.id])
    await db.query('delete from login_attempts')
    await Promise.all([
      signIn(db, [s], s.pin, NET, { session: true, fallbackName: s.crawler_name }),
      (async () => { await new Promise(r => setTimeout(r, Math.random() * 60)); await db.tx(q => replaceStudentCodes(q, actor, [s.id])) })(),
    ])
    if (await sessionsFor(db, s.id)) stale++
  }
  t.diagnostic(`old-PIN sessions surviving a concurrent replacement: ${stale}/100`)
  assert.equal(stale, 0)
})

// ───────────────────────────────────────────── teacher recovery and bulk resets under concurrency

test('concurrent lockout clearing, wrong PINs and a correct PIN never error and never exceed the account limit', { skip: NEEDS_PG }, async t => {
  const db = await seeded(t)
  const [s] = await realStudents(db, 1)
  const actor = await admin(db)
  const bucket = studentBucket(s.crawler_name)
  for (let i = 0; i < STUDENT_LOCK.max; i++) await db.query('insert into login_attempts(bucket) values ($1)', [bucket])
  const jobs = [
    db.tx(q => clearStudentLockout(q, actor, s.id, 'fictional concurrency test')),
    db.tx(q => clearStudentLockout(q, actor, s.id, 'fictional concurrency test')),
    ...Array.from({ length: 6 }, () => signIn(db, [s], '000111', NET, { fallbackName: s.crawler_name })),
    signIn(db, [s], s.pin, NET, { fallbackName: s.crawler_name }),
  ]
  const settled = await Promise.allSettled(jobs)
  assert.deepEqual(settled.filter(r => r.status === 'rejected'), [])
  assert.ok(await rows(db, bucket) <= STUDENT_LOCK.max)
  await db.tx(q => clearStudentLockout(q, actor, s.id, 'fictional concurrency test'))
  assert.equal((await signIn(db, [s], s.pin, NET, { fallbackName: s.crawler_name })).status, 'matched')
})

test('P2-F: two overlapping bulk PIN replacements in opposite order never deadlock, while students sign in', { skip: NEEDS_PG, todo: P2F_PENDING }, async t => {
  const db = await seeded(t, 20)
  const actor = await admin(db)
  const students = await realStudents(db, 40)
  const a = students.slice(0, 30).map(s => s.id), b = students.slice(10, 40).map(s => s.id).reverse()
  const failures: string[] = [], durations: number[] = []
  for (let run = 0; run < 5; run++) {
    const settled = await Promise.allSettled([
      timed(() => db.tx(q => replaceStudentCodes(q, actor, a))),
      timed(() => db.tx(q => replaceStudentCodes(q, actor, b))),
      ...students.slice(0, 20).map(s => signIn(db, [s], s.pin, NET, { fallbackName: s.crawler_name })),
    ])
    for (const [i, r] of settled.entries()) {
      if (r.status === 'rejected') failures.push(`${i < 2 ? 'bulk' : 'sign-in'}: ${(r.reason as { code?: string }).code ?? (r.reason as Error).message}`)
      else if (i < 2) durations.push((r.value as { ms: number }).ms)
    }
  }
  t.diagnostic(`bulk replacement transaction ms: ${durations.join(', ')}; failures: ${failures.join('; ') || 'none'}`)
  assert.deepEqual(failures, [])
})

// ───────────────────────────────────────────── interrupted requests, reservations and refunds

test('a sign-in whose database connection is killed mid-transaction releases its locks; the next attempt proceeds', { skip: NEEDS_PG }, async t => {
  const db = await unseeded(t)
  const group = fictional(12, 'Killed')                                 // 12 candidates = the longest locked section today
  let killed = false
  const watcher = (async () => {
    for (let i = 0; i < 400 && !killed; i++) {
      const [pid] = await db.query<{ pid: number }>(`select pid from pg_locks where locktype='advisory' and granted and pid <> pg_backend_pid() limit 1`)
      if (pid) { await db.query('select pg_terminate_backend($1)', [pid.pid]); killed = true; break }
      await new Promise(r => setTimeout(r, 2))
    }
  })()
  const outcome = await Promise.allSettled([signIn(db, group, '000111', NET)])
  await watcher
  assert.ok(killed, 'the harness found and terminated the locked sign-in')
  assert.equal(outcome[0].status, 'rejected', 'the interrupted sign-in fails rather than succeeding')
  const next = await timed(() => signIn(db, group, '000111', NET))
  assert.equal(next.result.status, 'invalid')
  assert.ok(next.ms < 5000, 'no lock was left behind')
  t.diagnostic(`rows recorded for the interrupted attempt (f627162 records none: fail-open): ${(await rows(db, NET)) - 1}`)
})

test('P2-F: a crash during PIN verification still counts one failure per bucket (fails closed)', { todo: P2F_PENDING }, async t => {
  const db = await unseeded(t)
  const [ok] = fictional(1, 'Crash')
  const broken: Candidate = { id: 'broken', crawler_name: 'CrashBroken', password_hash: 'scrypt$x$AAAA$AAAA' }   // verifySecret throws
  await assert.rejects(attemptStudentPin(db, [ok, broken], '000111', NET))
  assert.equal(await rows(db, NET), 1)
  assert.equal(await rows(db, studentBucket(ok.crawler_name)), 1)
  assert.equal(await rows(db, studentBucket(broken.crawler_name)), 1)
})

test('P2-F: a session-creation failure after a match refunds the reservation and creates no session', { todo: P2F_PENDING }, async t => {
  const db = await seeded(t)
  const [s] = await realStudents(db, 1)
  const attempt = await attemptStudentPin(db, [s], s.pin, NET, s.crawler_name)
  assert.equal(attempt.status, 'matched')
  await db.query("insert into sessions(token_hash,user_id,expires_at) values ('fictional-duplicate-token',$1,now())", [s.id])
  const before = await sessionsFor(db, s.id)
  await assert.rejects(finishSession(db, attempt as typeof attempt & { status: 'matched' }, 'fictional-duplicate-token'))
  assert.equal(await sessionsFor(db, s.id), before)
  assert.ok(await rows(db, studentBucket(s.crawler_name)) <= 1)
  assert.equal(typeof (await import('../src/lib/security/student-sign-in.ts') as Record<string, unknown>).finalizeStudentSignIn, 'function', 'finalizeStudentSignIn exists')
})

// ───────────────────────────────────────────── pool pressure, hashing cost and event-loop health

test('P2-F: with a 15-connection pool, unrelated reads stay under 250 ms (p95) during 150 simultaneous sign-ins', { skip: NEEDS_PG, todo: P2F_PENDING }, async t => {
  const db = await unseeded(t, 15)
  const students = fictional(150, 'Pool')
  const stop = unrelatedReads(db)
  const { ms } = await timed(() => Promise.all(students.map(s => signIn(db, [s], s.pin, NET))))
  const reads = await stop()
  t.diagnostic(`150 sign-ins in ${ms} ms; unrelated reads p50 ${pct(reads, 0.5)} ms, p95 ${pct(reads, 0.95)} ms, max ${Math.round(Math.max(...reads))} ms (n=${reads.length})`)
  assert.ok(pct(reads, 0.95) < 250, `unrelated read p95 ${pct(reads, 0.95)} ms`)
})

test('P2-F: PIN verification does not block the server during 30 simultaneous same-name sign-ins', { skip: NEEDS_PG, todo: P2F_PENDING }, async t => {
  const db = await unseeded(t)
  const students = fictional(60, 'Stall')
  const pairOf = (i: number) => [students[i - (i % 2)], students[i - (i % 2) + 1]]
  const { stallMs, blockedMs } = await eventLoopStall(() => Promise.all(students.slice(0, 30).map((s, i) => signIn(db, pairOf(i), s.pin, NET))))
  t.diagnostic(`event loop during 30 two-candidate sign-ins: largest stall ${stallMs} ms, total blocked ${blockedMs} ms`)
  assert.ok(stallMs < 50, `event loop stalled ${stallMs} ms at once`)
  assert.ok(blockedMs < 150, `event loop blocked ${blockedMs} ms in total`)
})

test('P2-F: verifySecretAsync exists and agrees with verifySecret', { todo: P2F_PENDING }, async () => {
  const verifyAsync = (secrets as Record<string, unknown>).verifySecretAsync as ((h: string, c: string) => Promise<boolean>) | undefined
  assert.equal(typeof verifyAsync, 'function')
  const h = hashSecret('482915')
  assert.equal(await verifyAsync!(h, '482915'), true)
  assert.equal(await verifyAsync!(h, '482916'), false)
  assert.equal(await verifyAsync!(null as unknown as string, '482915'), false)
})

test('actual scrypt cost on this machine (baseline measurement)', async t => {
  const h = hashSecret('482915')
  const { ms } = await timed(async () => { for (let i = 0; i < 10; i++) secrets.verifySecret(h, '482915') })
  t.diagnostic(`synchronous verifySecret: ${(ms / 10).toFixed(1)} ms per hash (scrypt N=16384); real PostgreSQL: ${REAL_PG}`)
  assert.ok(ms / 10 < 1000)
})
