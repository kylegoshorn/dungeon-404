// Production conversion and initialization with migrations 013 (structured names) and 014 (East Time):
// the result must be minimized, hold no East Time records or mail settings, and keep both schemas.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyDb, freshDb, legacyIdentity } from './helpers.ts'
import { initProduction, convertDemoToProduction, ProductionGuardError } from '../src/lib/production.ts'
import { identityMinimized } from '../src/lib/identity.ts'
import { parseRoster } from '../src/lib/intake/roster.ts'
import * as et from '../src/lib/east-time/core.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const STAFF = { admin: { username: 'room404.admin', displayName: 'Room 404 Administrator' }, teacher: { username: 'room404.teacher', displayName: 'Room 404 Teacher' } }
const ET_TABLES = ['east_time_teams', 'east_time_teachers', 'east_time_team_teachers', 'east_time_members', 'east_time_reports', 'east_time_notifications', 'east_time_mail', 'east_time_nonces']
const count = async (db: { query: <T>(s: string) => Promise<T[]> }, t: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${t}`))[0].n

async function assertProductionShape(db: Awaited<ReturnType<typeof freshDb>>) {
  assert.equal(await identityMinimized(db), true, 'minimized')
  assert.equal(await count(db, 'identity_policy'), 0, 'no legacy opt-out row')
  for (const t of ET_TABLES) assert.equal(await count(db, t), 0, `${t} empty`)
  // Both schemas survive: structured-name columns and the team_teacher role.
  const cols = await db.query<{ c: string }>("select column_name as c from information_schema.columns where table_name = 'students' and column_name in ('first_name','last_initial')")
  assert.equal(cols.length, 2)
  await db.query("insert into app_users(role, username, display_name, is_demo) values ('team_teacher', 'probe.tt', 'Probe', false)")
  await db.query("delete from app_users where username = 'probe.tt'")
  // The minimized roster rules are in force: prohibited identity columns are refused.
  assert.throws(() => parseRoster(Buffer.from('first_name,last_name,grade,period\nAna,Rivera,7th,2\n'), true), /first name and last initial/)
  const [n] = await db.query<{ n: number }>("select count(*)::int as n from students where real_name !~ '^.+ .\\.$'")
  assert.equal(n.n, 0)
}

test('conversion with 013 + 014: minimized, no East Time data, mail off, connection key rotated', async () => {
  const db = await freshDb()
  try {
    await legacyIdentity(db)
    const [t] = await db.query<{ id: string }>("select id from app_users where role = 'teacher' and is_demo limit 1")
    const owner = { id: t.id, role: 'teacher', username: 'x', displayName: 'Demo', isDemo: true } as SessionUser
    await db.query("insert into east_time_mail(id, allowed_domain, district_approved, enabled) values (true, 'school.example', true, true)")
    const team = await db.tx(q => et.createTeam(q, owner, 'Team Stanford'))
    const tid = await db.tx(q => et.saveTeacher(q, owner, { name: 'Ms. Math', email: 'math@school.example' }))
    await db.tx(q => et.assignTeacher(q, owner, team, 'Math', tid))
    await et.prepareTeacherAccount().then(pw => db.tx(q => et.createTeacherAccount(q, owner, tid, pw)))
    const s = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, owner, team, 'Ana', 'R', pin)))
    await db.tx(q => et.submitReport(q, { id: s.userId, role: 'student', username: 'a', displayName: 'Ana R.', isDemo: true }, { subjects: ['Math'], assignments: 'a', accomplishments: 'b', progress: 'Made progress', neededAssistance: 'no', assistance: 'No assistance needed', remaining: 'c' }, new Date('2027-01-12T18:00:00Z')))
    await db.tx(q => et.queueNotification(q, owner, team, '2027-01-12', 'https://x', true))
    const key = await db.tx(q => et.rotateMailKey(q, owner))
    assert.equal(await identityMinimized(db), false)

    // 014 pending → conversion refuses and names it.
    await db.query("delete from schema_migrations where name = '014_east_time.sql'")
    await assert.rejects(convertDemoToProduction(db, { ...STAFF, confirm: 'CONVERT abc', label: 'abc' }), (e: unknown) => e instanceof ProductionGuardError && /014_east_time\.sql/.test(e.message))
    await db.query("insert into schema_migrations(name) values ('014_east_time.sql')")

    const r = await convertDemoToProduction(db, { ...STAFF, confirm: 'CONVERT abc', label: 'abc' })
    assert.equal(r.report.students, 0); assert.equal(r.report.realAccounts, 2)
    assert.ok(r.removed.east_time_reports === 1 && r.removed.identity_policy === 1)
    const [k] = await db.query<{ value: string }>("select value from app_secrets where name = 'east_time_mail_hmac'")
    assert.ok(k.value !== key, 'the demonstration connection key no longer works')
    assert.equal((await et.mailConfig(db)).enabled, false, 'live sending off after conversion')
    await assertProductionShape(db)
    assert.equal(await count(db, "app_users where role = 'team_teacher'"), 0)
  } finally { await db.close() }
})

test('empty-database production init includes 013 + 014 and is minimized', async () => {
  const db = await emptyDb()
  try {
    const r = await initProduction(db, STAFF)
    assert.ok(r.migrations.includes('013_student_identity_minimization.sql') && r.migrations.includes('014_east_time.sql'))
    assert.deepEqual(r.report.tablesWithoutRls, []); assert.equal(r.report.dataApiGrants, 0)
    await assertProductionShape(db as Awaited<ReturnType<typeof freshDb>>)
  } finally { await db.close() }
})
