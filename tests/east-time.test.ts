import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { freshDb } from './helpers.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { verifySecret } from '../src/lib/secrets.ts'
import { hashSecret } from '../src/lib/seed.ts'
import * as et from '../src/lib/east-time/core.ts'

// Tuesday 12 January 2027 (EST, UTC-5). 13:00 local = 18:00Z; 16:00 local = 21:00Z.
const DAY = '2027-01-12'
const MIDDAY = new Date('2027-01-12T18:00:00Z'), AFTER = new Date('2027-01-12T21:00:00Z')
const ANSWERS = { subjects: ['Math', 'Science'], assignments: 'Fractions worksheet, lab notes', accomplishments: 'Finished 12 of 15 problems', progress: 'Made progress', neededAssistance: 'yes', assistance: 'Requested and received assistance', remaining: 'Problems 13–15\nLab conclusion' }

type Db = Awaited<ReturnType<typeof freshDb>>
const asUser = (id: string, role: SessionUser['role'], isDemo = true): SessionUser => ({ id, role, username: 'x', displayName: 'Mr. Goshorn', isDemo })

async function setup(db: Db, { demo = true } = {}) {
  let owner: SessionUser
  if (demo) {
    const [t] = await db.query<{ id: string }>("select id from app_users where role = 'teacher' and is_demo order by username limit 1")
    owner = asUser(t.id, 'teacher')
  } else {
    const [t] = await db.query<{ id: string }>("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher','goshorn','Mr. Goshorn',$1,false) returning id", [hashSecret('x'.repeat(16))])
    owner = asUser(t.id, 'teacher', false)
  }
  await db.query("insert into east_time_mail(id, allowed_domain) values (true, 'school.example') on conflict (id) do update set allowed_domain = 'school.example'")
  const team = await db.tx(q => et.createTeam(q, owner, 'Team Stanford'))
  const ids: string[] = []
  for (const [i, s] of et.CORE_SUBJECTS.entries()) {
    const id = await db.tx(q => et.saveTeacher(q, owner, { name: `Teacher ${i + 1}`, email: `t${i + 1}@school.example` }))
    await db.tx(q => et.assignTeacher(q, owner, team, s, id)); ids.push(id)
  }
  return { owner, team, teacherIds: ids }
}

test('East Time-only account: no classroom, no crawler, signs in by name and goes to the form', async () => {
  const db = await freshDb()
  const { owner, team } = await setup(db)
  const r = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'maría', 'l.', pin)))
  const [u] = await db.query<{ role: string; username: string; password_hash: string; display_name: string }>('select role, username, password_hash, display_name from app_users where id = $1', [r.userId])
  assert.equal(u.role, 'student'); assert.equal(u.display_name, 'María L.')
  assert.ok(verifySecret(u.password_hash, r.accessCode))
  assert.equal((await db.query('select 1 from students where user_id = $1', [r.userId])).length, 0, 'no crawler record')
  // The same lookup the student sign-in uses finds the East Time-only account by its sign-in name.
  const [login] = await db.query<{ id: string }>(`select u.id from app_users u left join students s on s.user_id = u.id
    where u.role = 'student' and u.active and (lower(s.crawler_name) = $1 or (s.user_id is null and lower(u.username) = $1)) order by (s.user_id is null) limit 1`, [r.signInName])
  assert.equal(login.id, r.userId)
  const today = await et.studentToday(db, r.userId, MIDDAY)
  assert.equal(today?.open, true); assert.equal(today?.team.first_name, 'María')
  await db.close()
})

test('dual enrollment, submission, review rules, one final report, no XP or game change', async () => {
  const db = await freshDb()
  const { owner, team } = await setup(db)
  const [s] = await db.query<{ user_id: string; xp: number; lifetime_xp: number; level: number; salvage: number }>('select user_id, xp, lifetime_xp, level, salvage from students order by crawler_name limit 1')
  await db.tx(q => et.addExistingMember(q, owner, team, s.user_id))
  const student = asUser(s.user_id, 'student')
  const xpLog = await db.query('select count(*)::int as n from audit_log')
  await assert.rejects(db.tx(q => et.submitReport(q, student, { ...ANSWERS, neededAssistance: 'no' }, MIDDAY)), /No assistance needed/)
  await assert.rejects(db.tx(q => et.submitReport(q, student, { ...ANSWERS, subjects: [] }, MIDDAY)), /at least one subject/)
  await assert.rejects(db.tx(q => et.submitReport(q, owner, ANSWERS, MIDDAY)), /Only students/)
  const r = await db.tx(q => et.submitReport(q, student, ANSWERS, MIDDAY))
  assert.ok(r.id)
  await assert.rejects(db.tx(q => et.submitReport(q, student, ANSWERS, MIDDAY)), /already submitted/)
  const [row] = await db.query<{ report_date: string; subjects: string[]; remaining: string }>('select report_date::text, subjects, remaining from east_time_reports where user_id = $1', [s.user_id])
  assert.equal(row.report_date, DAY); assert.deepEqual(row.subjects, ['Math', 'Science']); assert.equal(row.remaining, ANSWERS.remaining)
  const [after] = await db.query<typeof s>('select user_id, xp, lifetime_xp, level, salvage from students where user_id = $1', [s.user_id])
  assert.deepEqual(after, s, 'XP, level and game records unchanged')
  assert.equal((await db.query("select 1 from audit_log where action not like 'east_time.%' and created_at > now() - interval '1 minute' and action like '%xp%'")).length, 0)
  assert.ok(xpLog)
  await db.close()
})

test('deadline, weekends, holidays and cancelled days close the form', async () => {
  const db = await freshDb()
  const { owner, team } = await setup(db)
  const r = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ben', 'T', pin)))
  const student = asUser(r.userId, 'student')
  await assert.rejects(db.tx(q => et.submitReport(q, student, ANSWERS, AFTER)), /deadline/)
  await assert.rejects(db.tx(q => et.submitReport(q, student, ANSWERS, new Date('2027-01-16T18:00:00Z'))), /no East Time today/)
  await db.tx(q => et.updateTeam(q, owner, team, { weekdays: '1,2,3,4,5', holidays: `${DAY}, 2027-01-18`, deadline: '15:30', notifyTime: '15:45', active: true }))
  await assert.rejects(db.tx(q => et.submitReport(q, student, ANSWERS, MIDDAY)), /no East Time today/)
  await assert.rejects(db.tx(q => et.updateTeam(q, owner, team, { weekdays: '', holidays: '', deadline: '15:30', notifyTime: '15:45' })), /weekday/)
  await assert.rejects(db.tx(q => et.updateTeam(q, owner, team, { weekdays: '1', holidays: 'tomorrow', deadline: '15:30', notifyTime: '15:45' })), /Holidays/)
  await assert.rejects(db.tx(q => et.updateTeam(q, owner, team, { weekdays: '1', holidays: '', deadline: '15:30', notifyTime: '15:00' })), /after the report deadline/)
  await db.close()
})

test('core teacher accounts: individual, temporary password, read-only, team-scoped, disable and reset', async () => {
  const db = await freshDb()
  const { owner, team, teacherIds } = await setup(db)
  const other = await db.tx(q => et.createTeam(q, owner, 'Team Yale'))
  const acct = await et.prepareTeacherAccount().then(pw => db.tx(q => et.createTeacherAccount(q, owner, teacherIds[0], pw)))
  const [u] = await db.query<{ id: string; role: string; must_change_password: boolean; password_hash: string }>('select id, role, must_change_password, password_hash from app_users where username = $1', [acct.username])
  assert.equal(u.role, 'team_teacher'); assert.equal(u.must_change_password, true); assert.ok(verifySecret(u.password_hash, acct.temporaryPassword))
  await assert.rejects(et.prepareTeacherAccount().then(pw => db.tx(q => et.createTeacherAccount(q, owner, teacherIds[0], pw))), /already has an account/)
  const tt = asUser(u.id, 'team_teacher')
  assert.deepEqual((await et.viewableTeams(db, tt)).map(t => t.name), ['Team Stanford'])
  await et.teamDay(db, tt, team, DAY)
  await assert.rejects(et.teamDay(db, tt, other, DAY), /Team not found/, 'cross-team read refused')
  await assert.rejects(et.studentHistory(db, tt, other, owner.id), /Team not found/)
  // Read-only: every management call refuses a core teacher.
  await assert.rejects(db.tx(q => et.updateTeam(q, tt, team, { weekdays: '1', holidays: '', deadline: '15:30', notifyTime: '15:45' })), /Not authorized/)
  await assert.rejects(et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, tt, team, 'Eve', 'Z', pin))), /Not authorized/)
  await assert.rejects(db.tx(q => et.saveTeacher(q, tt, { name: 'Evil', email: 'x@school.example' })), /Not authorized/)
  await assert.rejects(db.tx(q => et.queueNotification(q, tt, team, DAY, 'https://x', true)), /Not authorized/)
  await assert.rejects(db.tx(q => et.rotateMailKey(q, tt)), /Not authorized/)
  // Another teacher cannot manage or see Mr. Goshorn's team.
  const [t2] = await db.query<{ id: string }>("insert into app_users(role, username, display_name) values ('teacher','otherteacher','Other') returning id")
  await assert.rejects(et.managedTeam(db, asUser(t2.id, 'teacher'), team), /Team not found/)
  assert.equal((await et.viewableTeams(db, asUser(t2.id, 'teacher'))).length, 0)
  // Students see nothing in the portal.
  assert.equal((await et.viewableTeams(db, asUser(owner.id, 'student'))).length, 0)
  // Disable signs out; reset issues a new temporary password.
  await db.query("insert into sessions(token_hash, user_id, expires_at) values ('h1', $1, now() + interval '1 hour')", [u.id])
  await db.tx(q => et.setTeacherAccountActive(q, owner, teacherIds[0], false))
  assert.equal((await db.query<{ active: boolean }>('select active from app_users where id = $1', [u.id]))[0].active, false)
  assert.equal((await db.query('select 1 from sessions where user_id = $1', [u.id])).length, 0)
  const resetPw = await et.prepareTeacherReset()   // P2-F: hashed before the transaction
  const reset = await db.tx(q => et.resetTeacherAccount(q, owner, teacherIds[0], resetPw))
  const [v] = await db.query<{ active: boolean; must_change_password: boolean; password_hash: string }>('select active, must_change_password, password_hash from app_users where id = $1', [u.id])
  assert.ok(v.active && v.must_change_password && verifySecret(v.password_hash, reset.temporaryPassword))
  // Only approved-domain school addresses.
  await assert.rejects(db.tx(q => et.saveTeacher(q, owner, { name: 'Gmail Person', email: 'someone@gmail.com' })), /school addresses/)
  await db.close()
})

test('portal day view, history, missing list and removal', async () => {
  const db = await freshDb()
  const { owner, team } = await setup(db)
  const a = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ana', 'R', pin)))
  const b = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ben', 'T', pin)))
  await db.query("update east_time_members set added_at = '2027-01-01' where team_id = $1", [team])
  await db.tx(q => et.submitReport(q, asUser(a.userId, 'student'), ANSWERS, MIDDAY))
  const day = await et.teamDay(db, owner, team, DAY)
  assert.equal(day.enrolled, 2); assert.equal(day.submitted, 1)
  assert.deepEqual(day.missing.map(m => m.first_name), ['Ben'])
  assert.equal(day.reports[0].accomplishments, ANSWERS.accomplishments)
  assert.equal((await et.studentHistory(db, owner, team, a.userId)).length, 1)
  assert.equal((await et.teamDay(db, owner, team, '2027-01-11')).submitted, 0, 'historical date')
  await db.tx(q => et.removeMember(q, owner, team, b.userId))
  assert.equal((await db.query<{ active: boolean }>('select active from app_users where id = $1', [b.userId]))[0].active, false, 'East Time-only account deactivated')
  assert.equal((await et.teamDay(db, owner, team, DAY)).enrolled, 1)
  await db.close()
})

test('secure email link: only internal portal destinations are accepted after sign-in', () => {
  const id = '0b5e3c1e-1111-4222-8333-444455556666'
  assert.equal(et.safeNext(`/east-time/portal?team=${id}&date=${DAY}`), `/east-time/portal?team=${id}&date=${DAY}`)
  assert.equal(et.safeNext('/east-time/portal'), '/east-time/portal')
  for (const bad of ['https://evil.example/east-time/portal', '//evil.example', '/teacher', `/east-time/portal?team=${id}&date=2027-02-30`, '/east-time/portal?team=x', `/east-time/portal?team=${id}&next=//evil`, '/east-time/portal/../teacher'])
    assert.equal(et.safeNext(bad), null, bad)
  const m = et.notificationText({ id, name: 'Team Stanford' }, DAY, { enrolled: 25, submitted: 22 }, 'https://d404.example', 'Mr. Goshorn')
  assert.equal(m.subject, 'Team Stanford — East Time Daily Report — Tuesday, January 12, 2027')
  assert.match(m.body, /Students enrolled: 25\nReports submitted: 22\nNo report submitted: 3/)
  assert.ok(m.body.includes(`https://d404.example/east-time/portal?team=${id}&date=${DAY}`))
  assert.match(m.body, /Thank you,\nMr. Goshorn\n\nAutomatically generated through Dungeon 404\.$/)
})

test('simulated notification: counts only, no student information, nothing sent', async () => {
  const db = await freshDb()
  const { owner, team } = await setup(db)
  const a = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Zelda', 'Q', pin)))
  await db.tx(q => et.submitReport(q, asUser(a.userId, 'student'), { ...ANSWERS, accomplishments: 'SECRET-ANSWER' }, MIDDAY))
  const m = await db.tx(q => et.queueNotification(q, owner, team, DAY, 'https://d404.example', true))
  assert.deepEqual(m.recipients, ['t1@school.example', 't2@school.example', 't3@school.example', 't4@school.example'])
  assert.ok(!/Zelda|SECRET-ANSWER|Fractions/.test(m.subject + m.body + m.htmlBody))
  const [n] = await db.query<{ status: string }>('select status from east_time_notifications where team_id = $1', [team])
  assert.equal(n.status, 'simulated')
  // Demo account cannot turn on live sending; claims return nothing while sending is off.
  await assert.rejects(db.tx(q => et.saveMailSettings(q, owner, { domain: 'school.example', approved: true, note: '', enabled: true })), /demonstration/)
  assert.deepEqual(await db.tx(q => et.claimNotifications(q, 'https://d404.example', AFTER)), { enabled: false, messages: [] })
  await assert.rejects(db.tx(q => et.queueNotification(q, owner, team, '2027-01-16', 'https://x', true)), /not an East Time instructional day/)
  await db.close()
})

test('signed Apps Script connection: HMAC, expiry, replay; one email per team per day; failures, retries, uncertain', async () => {
  const db = await freshDb()
  const { owner, team } = await setup(db, { demo: false })
  await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ana', 'R', pin)))
  const key = await db.tx(q => et.rotateMailKey(q, owner))
  const signed = (body: string, ts = String(Date.now()), nonce = crypto.randomUUID().replace(/-/g, '')) => ({ ts, nonce, sig: et.sign(key, ts, nonce, body) })
  const h = signed('{"action":"claim"}')
  await db.tx(q => et.verifySigned(q, h, '{"action":"claim"}'))
  await assert.rejects(db.tx(q => et.verifySigned(q, h, '{"action":"claim"}')), /Replayed/)
  await assert.rejects(db.tx(q => et.verifySigned(q, { ...signed('{}'), sig: '0'.repeat(64) }, '{}')), /Not authorized/)
  await assert.rejects(db.tx(q => et.verifySigned(q, signed('{"action":"claim"}'), '{"action":"report"}')), /Not authorized/, 'body tampering')
  await assert.rejects(db.tx(q => et.verifySigned(q, signed('{}', String(Date.now() - 10 * 60_000)), '{}')), /expired/)
  await assert.rejects(db.tx(q => et.verifySigned(q, { ts: null, nonce: null, sig: null }, '{}')), /Not authorized/)

  // Sending is off until approval + domain + enabled; the team's own switch must be on too.
  assert.equal((await db.tx(q => et.claimNotifications(q, 'https://d404.example', AFTER))).enabled, false)
  await db.tx(q => et.saveMailSettings(q, owner, { domain: 'school.example', approved: true, note: 'IT ticket 42', enabled: true }))
  assert.equal((await db.tx(q => et.claimNotifications(q, 'https://d404.example', AFTER))).messages.length, 0, 'team email switch off')
  await db.tx(q => et.updateTeam(q, owner, team, { weekdays: '1,2,3,4,5', holidays: '2027-01-18', deadline: '15:30', notifyTime: '15:45', emailEnabled: true, copyOwner: true, active: true }))
  assert.equal((await db.tx(q => et.claimNotifications(q, 'https://d404.example', MIDDAY))).messages.length, 0, 'before the send time')
  assert.equal((await db.tx(q => et.claimNotifications(q, 'https://d404.example', new Date('2027-01-18T21:00:00Z')))).messages.length, 0, 'holiday skipped')
  assert.equal((await db.tx(q => et.claimNotifications(q, 'https://d404.example', new Date('2027-01-16T21:00:00Z')))).messages.length, 0, 'weekend skipped')
  const c1 = await db.tx(q => et.claimNotifications(q, 'https://d404.example', AFTER))
  assert.equal(c1.messages.length, 1)
  assert.equal(c1.messages[0].to.length, 4); assert.equal(c1.messages[0].copyToSender, true)
  assert.ok(!c1.messages[0].body.includes('Ana'))
  assert.ok(!c1.messages[0].htmlBody.includes('Ana'))
  assert.match(c1.messages[0].htmlBody, /View East Time reports/)
  assert.equal((await db.tx(q => et.claimNotifications(q, 'https://d404.example', AFTER))).messages.length, 0, 'no duplicate send')
  await assert.rejects(db.tx(q => et.queueNotification(q, owner, team, DAY, 'https://x', false)), /already exists/)
  // MailApp failure → confirmed failure → teacher retry → claimed again → sent.
  assert.equal(await db.tx(q => et.reportResults(q, [{ id: c1.messages[0].id, ok: false, error: 'Quota exceeded' }], 0)), 1)
  const id = c1.messages[0].id
  await db.tx(q => et.resolveNotification(q, owner, id, 'retry'))
  await assert.rejects(db.tx(q => et.resolveNotification(q, owner, id, 'retry')), /Only a confirmed failure/)
  const c2 = await db.tx(q => et.claimNotifications(q, 'https://d404.example', AFTER))
  assert.equal(c2.messages[0].id, id)
  await db.tx(q => et.reportResults(q, [{ id, ok: true }], 95))
  const [sent] = await db.query<{ status: string; attempts: number; quota_remaining: number }>('select status, attempts, quota_remaining from east_time_notifications where id = $1', [id])
  assert.deepEqual(sent, { status: 'sent', attempts: 2, quota_remaining: 95 })
  assert.equal(await db.tx(q => et.reportResults(q, [{ id, ok: false }], 1)), 0, 'a late or replayed result cannot change a finished send')
  // A claim with no reported result becomes uncertain and is never resent automatically.
  const wed = new Date('2027-01-13T21:00:00Z')
  const c3 = await db.tx(q => et.claimNotifications(q, 'https://d404.example', wed))
  await db.query("update east_time_notifications set claimed_at = now() - interval '31 minutes' where id = $1", [c3.messages[0].id])
  assert.equal((await db.tx(q => et.claimNotifications(q, 'https://d404.example', wed))).messages.length, 0)
  const [unc] = await db.query<{ status: string }>('select status from east_time_notifications where id = $1', [c3.messages[0].id])
  assert.equal(unc.status, 'uncertain')
  await assert.rejects(db.tx(q => et.resolveNotification(q, owner, c3.messages[0].id, 'retry')), /Only a confirmed failure/)
  await db.tx(q => et.resolveNotification(q, owner, c3.messages[0].id, 'confirm-not-sent'))
  await db.tx(q => et.resolveNotification(q, owner, c3.messages[0].id, 'retry'))
  // Recipients that are not on the approved domain are never handed to MailApp.
  await db.query("update east_time_mail set allowed_domain = 'other.example'")
  const c4 = await db.tx(q => et.claimNotifications(q, 'https://d404.example', wed))
  assert.equal(c4.messages.length, 0)
  assert.equal((await db.query<{ status: string }>('select status from east_time_notifications where id = $1', [c3.messages[0].id]))[0].status, 'failed')
  await db.close()
})

test('East Time code has no PDFs, XP, grades or game calls; the migration is additive', () => {
  const root = path.join(import.meta.dirname, '..')
  const files = ['src/lib/east-time/core.ts', 'src/app/actions/east-time.ts', 'src/app/api/east-time/mail/route.ts']
  const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
  for (const f of [...files.map(f => path.join(root, f)), ...walk(path.join(root, 'src/app/east-time')), ...walk(path.join(root, 'src/app/teacher/east-time'))]) {
    const src = readFileSync(f, 'utf8')
    assert.ok(!/writePdf|pdf-write|awardXp|lifetime_xp|bell_responses|grades?_|bell_attendance|achievement/i.test(src), f)
  }
  const sql = readFileSync(path.join(root, 'db/migrations/014_east_time.sql'), 'utf8').toLowerCase().replace(/--.*$/gm, '')
  assert.ok(!/drop table|drop column|delete from|truncate|update /.test(sql), 'no destructive statements')
  assert.ok(!/email.*student|surname|school_id|canvas/.test(sql.replace(/--.*$/gm, '')), 'no student identifiers')
})

test('retention: East Time-only and dual-enrolled students are fully deleted by internal ID; others untouched', async () => {
  const { previewStudentDeletion, deleteStudentRecords, ledgerMatches, tombstoneHash } = await import('../src/lib/retention.ts')
  const db = await freshDb()
  const { owner, team } = await setup(db)
  const [adm] = await db.query<{ id: string }>("select id from app_users where role = 'admin' limit 1")
  const admin = asUser(adm.id, 'admin')
  const only = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ana', 'R', pin)))
  const keep = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ben', 'T', pin)))
  const [cs] = await db.query<{ user_id: string }>('select user_id from students order by crawler_name limit 1')
  await db.tx(q => et.addExistingMember(q, owner, team, cs.user_id))
  for (const id of [only.userId, keep.userId, cs.user_id]) await db.tx(q => et.submitReport(q, asUser(id, 'student'), ANSWERS, MIDDAY))
  await db.query("insert into sessions(token_hash, user_id, expires_at) values ('etdel', $1, now() + interval '1 hour')", [only.userId])
  const codes = [only.userId, cs.user_id.toUpperCase()]
  const p = await db.tx(q => previewStudentDeletion(q, admin, codes))
  assert.deepEqual(p.notFound, [])
  assert.equal(p.targets.find(t => t.classroom === 'East Time only')?.name, 'Ana R.')
  assert.equal(p.deleteCounts.east_time_reports, 2); assert.equal(p.deleteCounts.east_time_members, 2)
  assert.equal(p.deleteCounts.app_users, 2); assert.equal(p.deleteCounts.students, 1); assert.equal(p.deleteCounts.sessions, 1)
  assert.equal((await db.query('select 1 from east_time_reports')).length, 3, 'preview changes nothing')
  const proof = { sha256: 'a'.repeat(64), verifiedAt: new Date(Date.now() - 3_600_000).toISOString(), target: 'local-test' }
  const receipt = await db.tx(q => deleteStudentRecords(q, admin, { codes, confirm: p.confirmation, backup: proof, target: 'local-test' }))
  assert.equal(receipt.students, 2)
  for (const id of [only.userId, cs.user_id]) {
    for (const [t, c] of [['app_users', 'id'], ['students', 'user_id'], ['east_time_members', 'user_id'], ['east_time_reports', 'user_id'], ['sessions', 'user_id']])
      assert.equal((await db.query(`select 1 from ${t} where ${c} = $1`, [id])).length, 0, `${t} for ${id}`)
  }
  assert.ok(receipt.codeHashes.includes(tombstoneHash(only.userId)), 'East Time-only tombstone uses the internal ID')
  assert.equal((await db.query('select 1 from east_time_reports where user_id = $1', [keep.userId])).length, 1, 'other students keep their reports')
  assert.equal((await ledgerMatches(db, [receipt])).length, 0)
  assert.ok(!JSON.stringify(receipt).includes('Ana'), 'receipt has no names')
  await db.close()
})

test('teacher workspace: history filters, East Time-only access code reset, read-only and cross-team refusals', async () => {
  const db = await freshDb()
  const { owner, team, teacherIds } = await setup(db)
  const a = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ana', 'R', pin)))
  const b = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ben', 'T', pin)))
  await db.tx(q => et.submitReport(q, asUser(a.userId, 'student'), ANSWERS, MIDDAY))
  await db.tx(q => et.submitReport(q, asUser(b.userId, 'student'), { ...ANSWERS, progress: 'Completed my work', neededAssistance: 'no', assistance: 'No assistance needed' }, MIDDAY))
  assert.equal((await et.teamHistory(db, owner, team, '2027-01-01', DAY)).length, 2)
  assert.deepEqual((await et.teamHistory(db, owner, team, DAY, '2027-01-01', { student: a.userId })).map(r => r.first_name), ['Ana'])
  assert.deepEqual((await et.teamHistory(db, owner, team, '2027-01-01', DAY, { progress: 'Completed my work' })).map(r => r.first_name), ['Ben'])
  assert.equal((await et.teamHistory(db, owner, team, '2027-01-01', DAY, { progress: 'not a real answer' })).length, 2, 'unknown filter values are ignored')
  assert.equal((await et.teamHistory(db, owner, team, '2026-01-01', '2026-01-31')).length, 0)
  // A core teacher reads history (read-only) but cannot reset codes; another teacher cannot see the team.
  const acct = await et.prepareTeacherAccount().then(pw => db.tx(q => et.createTeacherAccount(q, owner, teacherIds[0], pw)))
  const [tt] = await db.query<{ id: string }>('select id from app_users where username = $1', [acct.username])
  assert.equal((await et.teamHistory(db, asUser(tt.id, 'team_teacher'), team, '2027-01-01', DAY)).length, 2)
  const memberCode = await et.prepareMemberCode()   // P2-F: hashed before the transaction
  await assert.rejects(db.tx(q => et.resetMemberCode(q, asUser(tt.id, 'team_teacher'), team, a.userId, memberCode)))
  const [other] = await db.query<{ id: string }>("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher','other','Other',$1,true) returning id", [hashSecret('x'.repeat(16))])
  await assert.rejects(et.teamHistory(db, asUser(other.id, 'teacher'), team, '2027-01-01', DAY))
  // New access code: old one stops working, sessions are cleared; CS students are refused (they use Student Accounts).
  await db.query("insert into sessions(token_hash, user_id, expires_at) values ('h1', $1, now() + interval '1 day')", [a.userId])
  const r = await db.tx(q => et.resetMemberCode(q, owner, team, a.userId, memberCode))
  const [u] = await db.query<{ password_hash: string }>('select password_hash from app_users where id = $1', [a.userId])
  assert.ok(verifySecret(u.password_hash, r.accessCode)); assert.ok(!verifySecret(u.password_hash, a.accessCode) || r.accessCode === a.accessCode)
  assert.equal(r.signInName, a.signInName)
  assert.equal((await db.query('select 1 from sessions where user_id = $1', [a.userId])).length, 0)
  const [cs] = await db.query<{ user_id: string }>('select user_id from students order by crawler_name limit 1')
  await db.tx(q => et.addExistingMember(q, owner, team, cs.user_id))
  await assert.rejects(db.tx(q => et.resetMemberCode(q, owner, team, cs.user_id, memberCode)), /East Time-only/)
  await db.close()
})

test('history: search by name and filter by subject', async () => {
  const db = await freshDb()
  const { owner, team } = await setup(db)
  const a = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ana', 'R', pin)))
  const b = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ben', 'T', pin)))
  await db.tx(q => et.submitReport(q, asUser(a.userId, 'student'), ANSWERS, MIDDAY))
  await db.tx(q => et.submitReport(q, asUser(b.userId, 'student'), { ...ANSWERS, subjects: ['Social Studies'] }, MIDDAY))
  assert.deepEqual((await et.teamHistory(db, owner, team, DAY, DAY, { q: 'ana' })).map(r => r.first_name), ['Ana'])
  assert.deepEqual((await et.teamHistory(db, owner, team, DAY, DAY, { subject: 'Social Studies' })).map(r => r.first_name), ['Ben'])
  assert.equal((await et.teamHistory(db, owner, team, DAY, DAY, { subject: 'Not a subject' })).length, 2)
  await db.close()
})
