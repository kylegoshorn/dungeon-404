// Convergence H: account security: access codes, lockouts, teacher recovery, Content Studio ownership (fictional data only).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { hashSecret } from '../src/lib/seed.ts'
import { newAccessCode, weakCode, verifySecret, NEW_CODE } from '../src/lib/secrets.ts'
import { noteStudentCode, classSecurity, clearStudentLockout, replaceStudentCodes, recoverTeacher, changeOwnPassword, mustChangePassword, prepareStudentCodes, prepareTeacherRecovery, prepareOwnPassword, securityReady, studentBucket, STUDENT_LOCK } from '../src/lib/security/accounts.ts'
import { assertTransition, assertEditable } from '../src/lib/studio/permissions.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('new access codes are random 6-digit, never a simple pattern', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 500; i++) { const c = newAccessCode(); assert.match(c, /^\d{6}$/); assert.ok(!weakCode(c)); seen.add(c) }
  assert.ok(seen.size > 490)
  for (const w of ['111111', '123456', '654321', '012345', '890123']) assert.ok(weakCode(w), w)
  assert.ok(!NEW_CODE.test('1234')); assert.ok(!NEW_CODE.test('12345')); assert.ok(NEW_CODE.test('482915'))
})

test('legacy short codes keep working until a teacher replaces them; replacement is audited without the code', async () => {
  const db = await freshDb()
  try {
    assert.equal(await securityReady(db), true)
    const [cls] = await db.query("select id, teacher_id from classrooms where campaign_grade='8th' and period='1'")
    const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
    const [s] = await db.query('select s.user_id as id, s.crawler_name from students s where s.classroom_id=$1 order by s.real_name limit 1', [cls.id])
    await db.query('update app_users set password_hash=$2 where id=$1', [s.id, hashSecret('4821')])
    await db.query("insert into sessions(token_hash,user_id,expires_at) values ('fictional-token',$1,now()+interval '1 hour')", [s.id])
    // Signing in with a 4-digit code is still allowed and only recorded.
    const [u0] = await db.query('select password_hash from app_users where id=$1', [s.id])
    assert.ok(verifySecret(u0.password_hash, '4821'))
    await noteStudentCode(db, s.id, '4821', u0.password_hash)
    assert.equal((await classSecurity(db, teacher, cls.id)).find(r => r.id === s.id)!.shortCode, true)
    await noteStudentCode(db, s.id, '482193', u0.password_hash) // a long code never clears or sets the marker by itself
    assert.equal((await classSecurity(db, teacher, cls.id)).find(r => r.id === s.id)!.shortCode, true)

    const codes = await prepareStudentCodes([s.id])   // P2-F: hashed before the transaction
    const [out] = await db.tx(q => replaceStudentCodes(q, teacher, [s.id], codes))
    assert.match(out.code, /^\d{6}$/)
    const [u1] = await db.query('select password_hash, short_code_seen_at from app_users where id=$1', [s.id])
    assert.ok(verifySecret(u1.password_hash, out.code)); assert.ok(!verifySecret(u1.password_hash, '4821'))
    assert.equal(u1.short_code_seen_at, null)
    assert.equal((await db.query('select 1 from sessions where user_id=$1', [s.id])).length, 0)
    const [log] = await db.query("select metadata from audit_log where action='security.code.replace' order by id desc limit 1")
    assert.ok(!JSON.stringify(log.metadata).includes(out.code))
    // Other students' accounts are untouched.
    assert.ok((await db.query("select count(*)::int as n from app_users where role='student' and credential_changed_at is not null"))[0].n === 1)
  } finally { await db.close() }
})

test('lockouts are visible to the class teacher and cleared only with an audited reason', async () => {
  const db = await freshDb()
  try {
    const [cls] = await db.query("select id, teacher_id from classrooms where campaign_grade='8th' and period='1'")
    const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
    const [s] = await db.query('select user_id as id, crawler_name from students where classroom_id=$1 limit 1', [cls.id])
    for (let i = 0; i < STUDENT_LOCK.max; i++) await db.query('insert into login_attempts(bucket) values ($1)', [studentBucket(s.crawler_name.toUpperCase())])
    const row = (await classSecurity(db, teacher, cls.id)).find(r => r.id === s.id)!
    assert.equal(row.locked, true)
    await assert.rejects(() => db.tx(q => clearStudentLockout(q, teacher, s.id, '  ')))
    const [other] = await db.query("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher','fictional_sec_stranger','Other','x',true) returning id")
    const stranger = { id: other.id, role: 'teacher' } as SessionUser
    await assert.rejects(() => db.tx(q => clearStudentLockout(q, stranger, s.id, 'not mine')))
    await assert.rejects(() => classSecurity(db, stranger, cls.id))
    const codes = await prepareStudentCodes([s.id])
    await assert.rejects(() => db.tx(q => replaceStudentCodes(q, stranger, [s.id], codes)))
    await assert.rejects(() => db.tx(q => replaceStudentCodes(q, { id: s.id, role: 'student' } as SessionUser, [s.id], codes)))
    assert.deepEqual(await db.tx(q => clearStudentLockout(q, teacher, s.id, 'Fictional: classmate typed the wrong name')), { cleared: STUDENT_LOCK.max })
    assert.equal((await classSecurity(db, teacher, cls.id)).find(r => r.id === s.id)!.locked, false)
    const [log] = await db.query("select actor_id, metadata from audit_log where action='security.lockout.clear'")
    assert.equal(log.actor_id, teacher.id); assert.match(log.metadata.reason, /classmate/)
  } finally { await db.close() }
})

test('teacher recovery: administrator only, one-time temporary password, forced change, sessions revoked', async () => {
  const db = await freshDb()
  try {
    const [adm] = await db.query("select id from app_users where role='admin' limit 1")
    const [t] = await db.query("select id, username from app_users where role='teacher' limit 1")
    const admin = { id: adm.id, role: 'admin' } as SessionUser, teacher = { id: t.id, role: 'teacher' } as SessionUser
    await db.query("insert into sessions(token_hash,user_id,expires_at) values ('old-teacher-session',$1,now()+interval '1 hour')", [t.id])
    const rec = await prepareTeacherRecovery()   // P2-F: hashed before the transaction
    await assert.rejects(() => db.tx(q => recoverTeacher(q, teacher, t.id, 'self', rec)))
    await assert.rejects(() => db.tx(q => recoverTeacher(q, admin, t.id, '', rec)))
    await assert.rejects(() => db.tx(q => recoverTeacher(q, admin, adm.id, 'own account', rec)))
    const r = await db.tx(q => recoverTeacher(q, admin, t.id, 'Fictional: confirmed in person', rec))
    assert.equal(r.username, t.username); assert.ok(r.temporaryPassword.length >= 16)
    assert.equal(await mustChangePassword(db, t.id), true)
    assert.equal((await db.query('select 1 from sessions where user_id=$1', [t.id])).length, 0)
    const [log] = await db.query("select metadata from audit_log where action='security.teacher.recover'")
    assert.ok(!JSON.stringify(log.metadata).includes(r.temporaryPassword))

    await db.query("insert into sessions(token_hash,user_id,expires_at) values ('keep-me',$1,now()+interval '1 hour'),('other-device',$1,now()+interval '1 hour')", [t.id])
    await assert.rejects(() => prepareOwnPassword(db, teacher, 'wrong', 'a-much-longer-password'))
    await assert.rejects(() => prepareOwnPassword(db, teacher, r.temporaryPassword, 'short'))
    const next = await prepareOwnPassword(db, teacher, r.temporaryPassword, 'fictional-new-password-42')   // P2-F: verified and hashed before the transaction
    await db.tx(q => changeOwnPassword(q, teacher, next, 'keep-me'))
    assert.equal(await mustChangePassword(db, t.id), false)
    assert.deepEqual((await db.query('select token_hash from sessions where user_id=$1', [t.id])).map(x => x.token_hash), ['keep-me'])
  } finally { await db.close() }
})

test('Content Studio: teachers own their drafts; administrators approve, publish and retire', () => {
  const teacher = { id: 't1', role: 'teacher' } as SessionUser, other = { id: 't2', role: 'teacher' } as SessionUser, admin = { id: 'a', role: 'admin' } as SessionUser
  const mine = { status: 'draft', created_by: 't1', origin: 'teacher' }
  assert.doesNotThrow(() => assertTransition(teacher, mine, 'review'))
  assert.doesNotThrow(() => assertTransition(teacher, { ...mine, status: 'review' }, 'draft'))
  for (const s of ['approved', 'published', 'retired']) assert.throws(() => assertTransition(teacher, { ...mine, status: 'review' }, s))
  assert.throws(() => assertTransition(teacher, { ...mine, status: 'published' }, 'retired'))
  assert.throws(() => assertTransition(other, mine, 'review'))
  assert.throws(() => assertTransition(teacher, { status: 'draft', created_by: null, origin: 'library' }, 'review'))
  assert.doesNotThrow(() => assertTransition(admin, { ...mine, status: 'approved' }, 'published'))
  assert.doesNotThrow(() => assertEditable(teacher, mine))
  assert.throws(() => assertEditable(other, mine))
  assert.throws(() => assertEditable(teacher, { ...mine, status: 'published' }))
  assert.throws(() => assertEditable({ id: 's', role: 'student' } as SessionUser, mine))
  assert.doesNotThrow(() => assertEditable(admin, { ...mine, status: 'published' }))
})
