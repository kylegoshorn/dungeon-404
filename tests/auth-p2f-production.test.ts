// P2-F production paths not covered by the shared harness (tests/auth-checks.ts). Fictional data only; any database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signInStudent } from '../src/lib/security/student-sign-in.ts'
import { createVerifiedSession } from '../src/lib/security/sessions.ts'
import { PENDING, PENDING_TTL_SECONDS } from '../src/lib/security/login-locks.ts'
import { clearStudentLockout, changeOwnPassword, prepareOwnPassword, prepareStudentCode, setStudentCode, studentBucket } from '../src/lib/security/accounts.ts'
import { verifySecretAsync } from '../src/lib/secrets.ts'
import { hashSecret } from '../src/lib/seed.ts'
import * as et from '../src/lib/east-time/core.ts'
import type { Db } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { actorOf, classDb, enroll, pendingRows, rows, sessionsFor } from './auth-harness.ts'

const NET = 'student:fictional-production-network'
let n = 0
const token = () => `fictional-production-token-${process.pid}-${++n}`
async function withDb(fn: (db: Db) => Promise<void>) { const db = await classDb(); try { await fn(db) } finally { await db.close() } }

test('P2-F: an attempt whose reservation expired before finalize cannot create a session; its rows stay failures', () => withDb(async db => {
  const [s] = await enroll(db, 1)
  const r = await signInStudent(db, [s], s.pin, NET, {
    tokenHash: token(),
    // The request stalls past the TTL (another request may already have counted its rows as failures).
    beforeFinalize: async () => { await db.query(`update login_attempts set attempted_at = now() - make_interval(secs => $1::int)`, [PENDING_TTL_SECONDS + 5]) },
  })
  assert.deepEqual([r.status, r.status === 'invalid' ? r.reason : undefined], ['invalid', 'expired'])
  assert.equal(await sessionsFor(db, s.id), 0)
  assert.deepEqual([await rows(db, NET), await rows(db, studentBucket(s.crawler_name)), await pendingRows(db)], [1, 1, 0], 'fail closed: one failure per bucket')
}))

test('P2-F: an expired reservation is never refunded, even by a successful later outcome', () => withDb(async db => {
  const [a, b] = await enroll(db, 2, () => '482915')                     // identical PINs: refunds the accounts
  await signInStudent(db, [a, b], '482915', NET, {
    tokenHash: token(),
    beforeFinalize: async () => { await db.query(`update login_attempts set attempted_at = now() - make_interval(secs => $1::int)`, [PENDING_TTL_SECONDS + 5]) },
  })
  assert.deepEqual([await rows(db, studentBucket(a.crawler_name)), await rows(db, studentBucket(b.crawler_name)), await pendingRows(db)], [1, 1, 0])
}))

test('P2-F: an individual PIN change (Student tools) during verification prevents the session', () => withDb(async db => {
  const [a, b] = await enroll(db, 2)
  const prepared = await prepareStudentCode('739164')
  const r = await signInStudent(db, [a, b], a.pin, NET, { tokenHash: token(), beforeFinalize: () => db.tx(q => setStudentCode(q, a.id, prepared)) })
  assert.notEqual(r.status, 'matched')
  assert.equal(await sessionsFor(db, a.id), 0)
  assert.equal(await pendingRows(db), 0)
}))

test('P2-F: an East Time-only student whose code is reset during verification gets no session', () => withDb(async db => {
  const owner = await actorOf(db, 'admin')
  const t = { id: await db.tx(q => et.createTeam(q, owner, 'Fictional P2-F team')) }
  const member = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, t.id, 'Fictional', 'Q', pin)))
  const [u] = await db.query<{ id: string; password_hash: string; username: string }>('select id, password_hash, username from app_users where id = $1', [member.userId])
  const candidate = { id: u.id, password_hash: u.password_hash, crawler_name: u.username }
  const code = await et.prepareMemberCode()
  const r = await signInStudent(db, [candidate], member.accessCode, NET, {
    fallbackName: u.username, tokenHash: token(),
    beforeFinalize: async () => { await db.tx(q => et.resetMemberCode(q, owner, t.id, u.id, code)) },
  })
  assert.notEqual(r.status, 'matched')
  assert.equal(await sessionsFor(db, u.id), 0)
  // The new code works normally.
  const [now] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [u.id])
  assert.equal((await signInStudent(db, [{ ...candidate, password_hash: now.password_hash }], code.code, NET, { fallbackName: u.username, tokenHash: token() })).status, 'matched')
}))

test('P2-F: a staff password verified before the account is disabled or reset cannot create a session', () => withDb(async db => {
  const owner = await actorOf(db, 'admin')
  await db.query("insert into east_time_mail(id, allowed_domain) values (true, 'school.example') on conflict (id) do update set allowed_domain = 'school.example'")
  const teacher = { id: await db.tx(q => et.saveTeacher(q, owner, { name: 'Fictional Core Teacher', email: 'fictional.core@school.example' })) }
  const acct = await et.prepareTeacherAccount().then(pw => db.tx(q => et.createTeacherAccount(q, owner, teacher.id, pw)))
  const [u] = await db.query<{ id: string; password_hash: string; role: string }>('select id, password_hash, role from app_users where username = $1', [acct.username])
  assert.equal(await verifySecretAsync(u.password_hash, acct.temporaryPassword), true)
  await db.tx(q => et.setTeacherAccountActive(q, owner, teacher.id, false))         // disabled after verification
  assert.equal(await createVerifiedSession(db, { userId: u.id, passwordHash: u.password_hash, roles: [u.role], tokenHash: token() }), false)
  await db.tx(q => et.setTeacherAccountActive(q, owner, teacher.id, true))
  const reset = await et.prepareTeacherReset()
  await db.tx(q => et.resetTeacherAccount(q, owner, teacher.id, reset))            // reset after verification
  assert.equal(await createVerifiedSession(db, { userId: u.id, passwordHash: u.password_hash, roles: [u.role], tokenHash: token() }), false)
  assert.equal(await sessionsFor(db, u.id), 0)
  const [fresh] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [u.id])
  assert.equal(await createVerifiedSession(db, { userId: u.id, passwordHash: fresh.password_hash, roles: [u.role], tokenHash: token() }), true)
}))

test('P2-F: clearing one lockout removes only that account’s counted failures, never in-flight reservations', () => withDb(async db => {
  const [s, other] = await enroll(db, 2)
  const teacher = await actorOf(db, 'admin') as SessionUser
  const A = studentBucket(s.crawler_name), B = studentBucket(other.crawler_name)
  await db.query(`insert into login_attempts(bucket) select unnest($1::text[])`, [[A, A, A, PENDING + A, B, NET]])
  const r = await db.tx(q => clearStudentLockout(q, teacher, s.id, 'Fictional: typed a classmate’s name'))
  assert.deepEqual(r, { cleared: 3 })
  assert.deepEqual([await rows(db, A), await rows(db, PENDING + A), await rows(db, B), await rows(db, NET)], [0, 1, 1, 1])
  // Two simultaneous clears of the same account are serialized and never error.
  await db.query(`insert into login_attempts(bucket) select $1 from generate_series(1, 8)`, [A])
  const both = await Promise.all([db.tx(q => clearStudentLockout(q, teacher, s.id, 'Fictional A')), db.tx(q => clearStudentLockout(q, teacher, s.id, 'Fictional B'))])
  assert.equal(both[0].cleared + both[1].cleared, 8)
}))

test('P2-F: an own-password change prepared before another change is refused, not applied over it', () => withDb(async db => {
  const t = await actorOf(db, 'teacher')
  await db.query('update app_users set password_hash = $2 where id = $1', [t.id, hashSecret('fictional-current-pass')])
  const stale = await prepareOwnPassword(db, t, 'fictional-current-pass', 'fictional-new-password-one')
  const winner = await prepareOwnPassword(db, t, 'fictional-current-pass', 'fictional-new-password-two')
  await db.tx(q => changeOwnPassword(q, t, winner))
  await assert.rejects(db.tx(q => changeOwnPassword(q, t, stale)), /changed elsewhere/)
  const [u] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [t.id])
  assert.equal(await verifySecretAsync(u.password_hash, 'fictional-new-password-two'), true)
}))
