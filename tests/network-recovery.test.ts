// P2-G: administrator network recovery. Real PostgreSQL (TEST_DATABASE_URL); fictional accounts and documentation-range
// addresses (RFC 5737) only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { signInStudent } from '../src/lib/security/student-sign-in.ts'
import { NETWORK_LIMIT, PENDING, PENDING_TTL_SECONDS, WINDOW_MINUTES } from '../src/lib/security/login-locks.ts'
import { clearNetworkLockout, clearStudentLockout, lockedNetworks, maskNetwork, NETWORK_WATCH, staffBucket, studentBucket } from '../src/lib/security/accounts.ts'
import type { Db, Queryable } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { actorOf, classDb, enroll, gate, NEEDS_PG, pendingRows, rows, sessionsFor, tally } from './auth-harness.ts'

const NET = 'student:198.51.100.23', OTHER = 'student:203.0.113.9', NET6 = 'student:2001:db8:85a3::8a2e:370:7334'
const REASON = 'Period 3 shares one school network; verified with the teacher'
let n = 0
const token = () => `fictional-network-recovery-${process.pid}-${++n}`
async function withDb(fn: (db: Db) => Promise<void>) { const db = await classDb(); try { await fn(db) } finally { await db.close() } }
/** k counted failures in a bucket, spread over the last few minutes (inside the window). Returns the newest row id. */
async function failures(db: Queryable, bucket: string, k: number, minutesAgo = 5) {
  const r = await db.query<{ id: string }>(`insert into login_attempts(bucket, attempted_at)
    select $1, now() - make_interval(secs => ($3::int * 60 * (g::float / $2::int))::int) from generate_series(1, $2::int) g returning id::text as id`, [bucket, k, minutesAgo])
  return r.map(x => x.id).sort((a, b) => Number(b) - Number(a))[0]
}
const refOf = async (db: Db, admin: SessionUser, masked: string) => {
  const row = (await lockedNetworks(db, admin)).find(r => r.network === masked)
  assert.ok(row, `network ${masked} listed`); return row!.ref
}
const studentUser = (id: string): SessionUser => ({ id, role: 'student', username: 'fictional', displayName: 'Fictional', isDemo: true } as SessionUser)
const auditRows = (db: Db) => db.query<{ actor_id: string; action: string; entity_type: string; entity_id: string; metadata: Record<string, unknown>; age: number }>(
  `select actor_id, action, entity_type, entity_id, metadata, extract(epoch from now() - created_at)::int as age from audit_log where action = 'security.network.clear' order by id`)

test('P2-G: masking never shows a full address', () => {
  assert.equal(maskNetwork(NET), '198.51.x.x')
  assert.equal(maskNetwork(NET6), '2001:db8:…')
  assert.equal(maskNetwork('student:local'), 'local')
  assert.equal(maskNetwork('student:some-proxy-name'), 'some…')
})

test('P2-G: an administrator clears one locked network; nothing else changes; audit is accurate', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  const [s, t] = await enroll(db, 2)
  await failures(db, NET, NETWORK_LIMIT)
  await failures(db, OTHER, NETWORK_LIMIT)                                         // another locked network
  await failures(db, studentBucket(s.crawler_name), 8)                             // an individual account lockout
  await failures(db, staffBucket('fictional.staff'), 5)                             // staff failures
  await failures(db, 'staff:198.51.100.23', 4)                                      // the staff bucket of the SAME address
  await db.query(`insert into login_attempts(bucket) values ($1), ($1)`, [PENDING + NET])   // in-flight attempts on it
  assert.equal((await signInStudent(db, [t], t.pin, NET, { tokenHash: token() })).status, 'locked', 'the network is locked')

  const list = await lockedNetworks(db, admin)
  const row = list.find(r => r.network === '198.51.x.x')!
  assert.deepEqual([row.failures, row.locked], [NETWORK_LIMIT, true])
  assert.ok(row.recoversInMinutes! >= 1 && row.recoversInMinutes! <= WINDOW_MINUTES, `estimated recovery ${row.recoversInMinutes} min`)
  assert.ok(!JSON.stringify(list).includes('198.51.100.23'), 'no full address leaves the server')

  const out = await db.tx(q => clearNetworkLockout(q, admin, { ref: row.ref, reason: `  ${REASON}  `, confirm: true, expected: row.failures }))
  assert.deepEqual(out, { network: '198.51.x.x', cleared: NETWORK_LIMIT, result: 'cleared' })
  assert.deepEqual(
    [await rows(db, NET), await rows(db, OTHER), await rows(db, studentBucket(s.crawler_name)), await rows(db, staffBucket('fictional.staff')), await rows(db, 'staff:198.51.100.23'), await rows(db, PENDING + NET)],
    [0, NETWORK_LIMIT, 8, 5, 4, 2], 'only that network\'s counted failures were removed')
  assert.equal((await signInStudent(db, [s], s.pin, OTHER, { tokenHash: token() })).status, 'locked', 'other network still locked')
  assert.equal((await signInStudent(db, [s], s.pin, NET, { tokenHash: token() })).status, 'locked', 'the individual account lockout still applies')
  assert.equal((await signInStudent(db, [t], t.pin, NET, { tokenHash: token() })).status, 'matched', 'successful sign-in after recovery')

  const [a] = await auditRows(db)
  assert.deepEqual([a.actor_id, a.entity_type, a.entity_id], [admin.id, 'network', '198.51.x.x'])
  assert.deepEqual(a.metadata, { network: '198.51.x.x', attempts: NETWORK_LIMIT, reason: REASON, result: 'cleared' })
  assert.ok(a.age >= 0 && a.age < 60, 'timestamped now')
  const text = JSON.stringify(await auditRows(db))
  for (const secret of ['198.51.100.23', s.pin, t.pin, 'token', 'password']) assert.ok(!text.includes(secret), `audit contains no ${secret}`)
}))

test('P2-G: teachers, East Time teachers and students cannot clear a network (library enforces administrator)', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin'), teacher = await actorOf(db, 'teacher')
  const [s] = await enroll(db, 1)
  await failures(db, NET, NETWORK_LIMIT)
  const ref = await refOf(db, admin, '198.51.x.x')
  for (const user of [teacher, { ...teacher, role: 'team_teacher' } as SessionUser, studentUser(s.id)]) {
    await assert.rejects(db.tx(q => clearNetworkLockout(q, user, { ref, reason: REASON, confirm: true, expected: NETWORK_LIMIT })), /Administrator authorization required/, `${user.role} refused`)
    await assert.rejects(lockedNetworks(db, user), /Administrator authorization required/, `${user.role} cannot list networks`)
  }
  assert.equal(await rows(db, NET), NETWORK_LIMIT)
  assert.equal((await auditRows(db)).length, 0)
  // Teachers keep individual student lockout recovery.
  await failures(db, studentBucket(s.crawler_name), 8)
  assert.deepEqual(await db.tx(q => clearStudentLockout(q, teacher, s.id, 'Forgot code, verified in class')), { cleared: 8 })
  assert.equal(await rows(db, NET), NETWORK_LIMIT, 'an individual clear never touches the network')
}))

test('P2-G: missing or invalid reason, missing confirmation and forged references are rejected', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  const [s] = await enroll(db, 1)
  await failures(db, NET, NETWORK_LIMIT)
  const ref = await refOf(db, admin, '198.51.x.x')
  const bad = async (input: Record<string, unknown>, re: RegExp) =>
    assert.rejects(db.tx(q => clearNetworkLockout(q, admin, { expected: NETWORK_LIMIT, ...input } as never)), re, JSON.stringify(input))
  for (const reason of [undefined, '', '    ', 'abc', 'x'.repeat(201), 'reason with\u0000control', 42]) await bad({ ref, reason, confirm: true }, /reason of 5 to 200/)
  for (const confirm of [undefined, false, 'true', 1]) await bad({ ref, reason: REASON, confirm }, /Confirm the network recovery/)
  // References must name a counted failure row of a student network: not a pending row, an account, staff, or anything else.
  const [pend] = await db.query<{ id: string }>(`insert into login_attempts(bucket) values ($1) returning id::text as id`, [PENDING + NET])
  const acct = await failures(db, studentBucket(s.crawler_name), 1)
  const staff = await failures(db, 'staff:198.51.100.23', 1)
  const sec = await failures(db, `security:${admin.id}`, 1)
  for (const forged of [pend.id, acct, staff, sec, '999999999999', '0', '-1', '1 or 1=1', 'student:198.51.100.23', '', '12345678901234567890']) await bad({ ref: forged, reason: REASON, confirm: true }, /Choose a network|no counted sign-in failures/)
  await bad({ ref: Number(ref), reason: REASON, confirm: true }, /Choose a network/)
  assert.deepEqual([await rows(db, NET), await rows(db, PENDING + NET), await rows(db, studentBucket(s.crawler_name)), await rows(db, 'staff:198.51.100.23')], [NETWORK_LIMIT, 1, 1, 1])
  assert.equal((await auditRows(db)).length, 0, 'rejected requests change and audit nothing')
}))

test('P2-G: an in-progress reservation survives recovery and completes normally', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  const [s] = await enroll(db, 1)
  await failures(db, NET, NETWORK_LIMIT - 1)                                       // one slot left: this attempt takes it
  const g = gate(), reached = gate()
  const attempt = signInStudent(db, [s], s.pin, NET, { tokenHash: token(), beforeFinalize: async () => { reached.open(); await g.wait() } })
  await reached.wait()
  assert.equal(await rows(db, PENDING + NET), 1)
  const out = await (async () => { const [{ ref, failures: expected }] = await lockedNetworks(db, admin); return db.tx(q => clearNetworkLockout(q, admin, { ref, reason: REASON, confirm: true, expected })) })()
  assert.equal(out.cleared, NETWORK_LIMIT - 1)
  assert.equal(await rows(db, PENDING + NET), 1, 'the pending reservation is untouched')
  g.open()
  assert.equal((await attempt).status, 'matched')
  assert.deepEqual([await sessionsFor(db, s.id), await rows(db, NET), await pendingRows(db)], [1, 0, 0])
}))

test('P2-G: an expired reservation still cannot create a session after recovery, and stays counted', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  const [s] = await enroll(db, 1)
  await failures(db, NET, 60)
  const g = gate(), reached = gate()
  const attempt = signInStudent(db, [s], s.pin, NET, { tokenHash: token(), beforeFinalize: async () => { reached.open(); await g.wait() } })
  await reached.wait()
  await db.query(`update login_attempts set attempted_at = now() - make_interval(secs => $1::int) where bucket like $2`, [PENDING_TTL_SECONDS + 5, `${PENDING}%`])
  await (async () => { const [{ ref, failures: expected }] = await lockedNetworks(db, admin); return db.tx(q => clearNetworkLockout(q, admin, { ref, reason: REASON, confirm: true, expected })) })()
  g.open()
  const r = await attempt
  assert.deepEqual([r.status, r.status === 'invalid' ? r.reason : undefined], ['invalid', 'expired'])
  assert.equal(await sessionsFor(db, s.id), 0)
  assert.deepEqual([await rows(db, NET), await rows(db, studentBucket(s.crawler_name)), await pendingRows(db)], [1, 1, 0], 'fail closed: the expired reservation became a failure')
}))

test('P2-G: after recovery wrong attempts count normally and the 120 limit applies again', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  const students = await enroll(db, NETWORK_LIMIT + 1)
  await failures(db, NET, NETWORK_LIMIT)
  await (async () => { const [{ ref, failures: expected }] = await lockedNetworks(db, admin); return db.tx(q => clearNetworkLockout(q, admin, { ref, reason: REASON, confirm: true, expected })) })()
  // One wrong attempt per account (so no account reaches 8): the network fills to exactly 120 again.
  const results = []
  for (let i = 0; i < NETWORK_LIMIT; i++) results.push((await signInStudent(db, [students[i]], '000000', NET, { tokenHash: token() })).status)
  assert.deepEqual(tally(results), { invalid: NETWORK_LIMIT })
  assert.equal(await rows(db, NET), NETWORK_LIMIT)
  const last = students[NETWORK_LIMIT]
  assert.equal((await signInStudent(db, [last], last.pin, NET, { tokenHash: token() })).status, 'locked', 'locked again at 120')
}))

test('P2-G: sign-ins racing a recovery stay within the limit and are counted exactly', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  const students = await enroll(db, 40)
  await failures(db, NET, NETWORK_LIMIT)
  const ref = (await lockedNetworks(db, admin))[0].ref
  const work = [
    ...students.slice(0, 25).map((s, i) => new Promise(r => setTimeout(r, i * 4)).then(() => signInStudent(db, [s], s.pin, NET, { tokenHash: token() })).then(r => `right:${r.status}`)),
    ...students.slice(25).map((s, i) => new Promise(r => setTimeout(r, i * 6)).then(() => signInStudent(db, [s], '000000', NET, { tokenHash: token() })).then(r => `wrong:${r.status}`)),
    new Promise(r => setTimeout(r, 30)).then(() => db.tx(q => clearNetworkLockout(q, admin, { ref, reason: REASON, confirm: true, expected: NETWORK_LIMIT }))).then(o => `clear:${o.cleared}`),
  ]
  const out = await Promise.all(work)
  const t = tally(out as string[])
  assert.equal(t[`clear:${NETWORK_LIMIT}`], 1, JSON.stringify(t))
  for (const k of Object.keys(t)) assert.match(k, /^(right:(matched|locked)|wrong:(invalid|locked)|clear:120)$/, `unexpected outcome ${k}`)
  // Locked attempts record nothing; matched attempts are refunded; every invalid attempt is exactly one network failure.
  assert.equal(await rows(db, NET), t['wrong:invalid'] ?? 0)
  assert.equal(await pendingRows(db), 0)
  for (const s of students.slice(0, 25)) assert.ok(await sessionsFor(db, s.id) <= 1)
}))

test('P2-G: simultaneous recovery requests for one network are consistent and each is audited', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  await failures(db, NET, NETWORK_LIMIT)
  const ref = (await lockedNetworks(db, admin))[0].ref
  const out = await Promise.all(Array.from({ length: 8 }, () => db.tx(q => clearNetworkLockout(q, admin, { ref, reason: REASON, confirm: true, expected: NETWORK_LIMIT }))
    .then(o => `${o.result}:${o.cleared}`, (e: Error) => /no counted sign-in failures/.test(e.message) ? 'gone' : e.message)))
  const t = tally(out)
  assert.equal(t[`cleared:${NETWORK_LIMIT}`], 1, JSON.stringify(t))
  for (const k of Object.keys(t)) assert.match(k, /^(cleared:120|already-clear:0|gone)$/, JSON.stringify(t))
  const audits = await auditRows(db)
  assert.equal(audits.length, out.filter(x => x !== 'gone').length, 'every completed request is audited')
  assert.equal(audits.reduce((sum, a) => sum + Number(a.metadata.attempts), 0), NETWORK_LIMIT, 'audited counts add up to what was cleared')
  assert.equal(await rows(db, NET), 0)
}))

test('P2-G: listing shows only networks near or over the limit, masked, with recovery estimates', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  await failures(db, NET, NETWORK_LIMIT + 5, 9)
  await failures(db, OTHER, NETWORK_WATCH)
  await failures(db, NET6, NETWORK_WATCH - 1)                                      // below the watch level: hidden
  await db.query(`insert into login_attempts(bucket, attempted_at) select $1, now() - interval '20 minutes' from generate_series(1, 200)`, ['student:192.0.2.1'])  // outside the window
  const list = await lockedNetworks(db, admin)
  assert.deepEqual(list.map(r => [r.network, r.failures, r.locked, r.recoversInMinutes === null]), [['198.51.x.x', NETWORK_LIMIT + 5, true, false], ['203.0.x.x', NETWORK_WATCH, false, true]])
  assert.ok(list[0].recoversInMinutes! >= 1 && list[0].recoversInMinutes! <= 2, `oldest failures leave the window in ~1-2 min (${list[0].recoversInMinutes})`)
}))

test('P2-G: the server action is administrator-only before any work, and the teacher path cannot reach it', () => {
  const src = readFileSync('src/app/actions/security.ts', 'utf8')
  const body = src.slice(src.indexOf('export async function networkRecoveryAction'))
  const fn = body.slice(0, body.indexOf('\n}\n'))
  assert.match(fn, /^export async function networkRecoveryAction\([^)]*\)[^{]*\{\n\s+try \{\n\s+const user = await assertRole\('admin'\), db = await getDb\(\)\n/, 'first statement: assertRole(admin) from the session cookie')
  assert.match(fn, /confirm: payload\?\.confirm === true/, 'confirmation must be literally true')
  const teacherPath = src.slice(src.indexOf('export async function securityAction'), src.indexOf('export async function networkRecoveryAction'))
  assert.ok(!teacherPath.includes('clearNetworkLockout('), 'the teacher-allowed securityAction cannot clear networks')
  assert.equal(src.match(/clearNetworkLockout\(/g)?.length, 1, 'exactly one call site')
  const lib = readFileSync('src/lib/security/accounts.ts', 'utf8')
  const clear = lib.slice(lib.indexOf('export async function clearNetworkLockout'))
  assert.match(clear, /^export async function clearNetworkLockout\([^)]*\) \{\n\s+admin\(user\)\n/, 'the library re-checks administrator first')
  assert.ok(!/delete from login_attempts where bucket like|delete from login_attempts where bucket ~|delete from login_attempts\s*$/m.test(lib), 'no clear-all statement')
})

// ── P2-H Part 6: stale references ────────────────────────────────────────────────────────────────

test('P2-H: a stale recovery reference is refused safely: nothing deleted, nothing audited', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  await failures(db, NET, 60)                                                      // near the limit: what the page shows
  const [seen] = await lockedNetworks(db, admin)
  assert.equal(seen.failures, 60)
  const clear = (input: Record<string, unknown>) => db.tx(q => clearNetworkLockout(q, admin, { ref: seen.ref, reason: REASON, confirm: true, ...input } as never))
  // 1. The request must carry the count the administrator saw.
  for (const expected of [undefined, null, '60', 0, -1, 1.5, Number.NaN, 1e9]) await assert.rejects(clear({ expected }), /Refresh the page and choose the network again/, String(expected))
  // 2. More failures arrived after the page loaded: the count (and the newest failure) changed.
  await failures(db, NET, 5, 1)
  await assert.rejects(clear({ expected: 60 }), (e: Error & { status?: number }) => /changed since the page loaded/.test(e.message))
  assert.equal(await rows(db, NET), 65)
  // 3. Same count but a different newest failure (one aged out, one arrived): still stale.
  const [fresh] = await lockedNetworks(db, admin)
  await db.query(`update login_attempts set attempted_at = now() - make_interval(mins => $2::int) where id = (select min(id) from login_attempts where bucket = $1)`, [NET, WINDOW_MINUTES + 1])
  await failures(db, NET, 1, 1)
  await assert.rejects(db.tx(q => clearNetworkLockout(q, admin, { ref: fresh.ref, reason: REASON, confirm: true, expected: 65 })), /changed since the page loaded/)
  // 4. A reference to a failure that is now outside the window (or deleted) names no current lockout.
  const old = (await db.query<{ id: string }>(`insert into login_attempts(bucket, attempted_at) values ($1, now() - interval '30 minutes') returning id::text as id`, [OTHER]))[0].id
  await assert.rejects(db.tx(q => clearNetworkLockout(q, admin, { ref: old, reason: REASON, confirm: true, expected: 1 })), /no counted sign-in failures now/)
  assert.equal(await rows(db, NET), 66); assert.equal(await rows(db, OTHER), 1)
  assert.equal((await auditRows(db)).length, 0, 'refused requests are not audited as clears')
  // 5. After a refresh the administrator reviews the current state and the clear succeeds.
  const [now] = await lockedNetworks(db, admin)
  const out = await db.tx(q => clearNetworkLockout(q, admin, { ref: now.ref, reason: REASON, confirm: true, expected: now.failures }))
  assert.deepEqual([out.result, out.cleared], ['cleared', now.failures], 'exactly the reviewed count')
  assert.equal(await rows(db, NET), 1, 'only the failure outside the window (no longer counted) remains, for housekeeping')
}))

test('P2-H: a stale reference racing a sign-in failure is decided under the network lock (never clears an unreviewed count)', { skip: NEEDS_PG }, () => withDb(async db => {
  const admin = await actorOf(db, 'admin')
  const [s] = await enroll(db, 1)
  await failures(db, NET, 60)
  const [seen] = await lockedNetworks(db, admin)
  // A wrong attempt and the clear race; whichever takes the network lock first decides. Either the clear runs on the
  // reviewed 60 (and the wrong attempt then counts 1), or the attempt lands first and the clear is refused as stale.
  const [attempt, clear] = await Promise.all([
    signInStudent(db, [s], '000000', NET, { tokenHash: token() }),
    db.tx(q => clearNetworkLockout(q, admin, { ref: seen.ref, reason: REASON, confirm: true, expected: 60 })).then(o => `cleared:${o.cleared}`, (e: Error) => /changed since/.test(e.message) ? 'stale' : e.message),
  ])
  assert.equal(attempt.status, 'invalid')
  assert.match(clear, /^(cleared:60|stale)$/)
  assert.equal(await rows(db, NET), clear === 'stale' ? 61 : 1)
  assert.equal(await pendingRows(db), 0)
}))

test('P2-H: the recovery action requires the reviewed count and the controls are at least 48 px for tablets', () => {
  const action = readFileSync(new URL('../src/app/actions/security.ts', import.meta.url), 'utf8')
  assert.match(action, /expected: typeof payload\?\.expected === 'number' \? payload\.expected : NaN/)
  const client = readFileSync(new URL('../src/app/teacher/security/client.tsx', import.meta.url), 'utf8')
  assert.match(client, /networkRecoveryAction\(\{ ref: n\.ref, reason, confirm: confirmed, expected: n\.failures \}\)/)
  const css = readFileSync(new URL('../src/app/teacher/security/security.css', import.meta.url), 'utf8')
  assert.match(css, /\.net-recovery \.btn, \.net-recovery-form \.btn \{ min-height: 48px; min-width: 48px;/)
  assert.match(css, /\.net-recovery-form label\.row \{ min-height: 48px;/)
})
