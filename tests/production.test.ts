// Production database safety: empty-database initialization, demo-to-production conversion (Option A),
// and the guards that keep fictional seeding and demo resets away from a real database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyDb, freshDb } from './helpers.ts'
import { ensureSeeded, seedAll, wipeAll, syncContent } from '../src/lib/seed.ts'
import { verifySecret } from '../src/lib/secrets.ts'
import { initProduction, convertDemoToProduction, productionMark, productionReport, conversionPlan, projectRef, forbiddenDatabase, ProductionGuardError } from '../src/lib/production.ts'
import { readdirSync } from 'node:fs'

const MIGRATIONS = readdirSync('db/migrations').filter(f => f.endsWith('.sql')).length
const STAFF = { admin: { username: 'room404.admin', displayName: 'Room 404 Administrator' }, teacher: { username: 'room404.teacher', displayName: 'Room 404 Teacher' } }
const refused = (re: RegExp) => (e: unknown) => e instanceof ProductionGuardError && re.test(e.message)

test('production init: empty database gets every migration, settings, library, two staff accounts, no fictional records', async () => {
  const db = await emptyDb()
  try {
    const r = await initProduction(db, STAFF)
    assert.equal(r.migrations.length, MIGRATIONS)
    assert.equal(r.alreadyInitialized, false)
    const rep = r.report
    assert.equal(rep.marked, true)
    assert.equal(rep.migrations, MIGRATIONS)
    assert.equal(rep.settings, true)
    assert.equal(rep.demoAccounts, 0)
    assert.equal(rep.realAccounts, 2)
    assert.deepEqual(rep.staff, [{ role: 'admin', username: 'room404.admin', mustChange: true }, { role: 'teacher', username: 'room404.teacher', mustChange: true }])
    assert.equal(rep.students, 0)
    assert.equal(rep.classrooms, 0)
    assert.ok(rep.libraryContent > 100, 'content library seeded')
    assert.equal(rep.publishedBellAchievements, 0, 'Bell Work achievements stay unpublished')
    assert.deepEqual(rep.tablesWithoutRls, [], 'RLS on every public table, the migration ledger included')
    assert.equal(rep.dataApiGrants, 0)
    const bell = await db.query<{ status: string; xp: number; reward: unknown }>(`select status, (data->>'xp')::int as xp, data->'reward' as reward from content where data->'trigger'->>'type' = 'bell-work'`)
    assert.equal(bell.length, 6)
    assert.ok(bell.every(b => b.status !== 'published' && b.xp === 0 && b.reward === null))
    // Nothing fictional: no seasons, no demo rows of any kind, no XP or loot.
    for (const t of ['seasons', 'students', 'classrooms', 'xp_events', 'loot_boxes', 'inventory', 'objectives', 'sessions'])
      assert.equal((await db.query<{ n: number }>(`select count(*)::int as n from ${t}`))[0].n, 0, t)
    // Passwords are hashed (scrypt) and verify; the plaintext is not stored.
    for (const a of r.accounts) {
      const [u] = await db.query<{ password_hash: string; is_demo: boolean }>('select password_hash, is_demo from app_users where username = $1', [a.username])
      assert.match(u.password_hash, /^scrypt\$/)
      assert.ok(!u.password_hash.includes(a.temporaryPassword))
      assert.ok(verifySecret(u.password_hash, a.temporaryPassword))
      assert.equal(u.is_demo, false)
      assert.ok(a.temporaryPassword.length >= 16)
    }
    assert.ok(await productionMark(db))
    const [audit] = await db.query<{ n: number }>(`select count(*)::int as n from audit_log where action = 'deployment.initialized'`)
    assert.equal(audit.n, 1)

    // Re-running is safe: no new accounts, no duplicates, library only topped up.
    const again = await initProduction(db, STAFF)
    assert.equal(again.alreadyInitialized, true)
    assert.equal(again.accounts.length, 0)
    assert.equal(again.report.realAccounts, 2)
    assert.equal(again.report.libraryContent, rep.libraryContent)

    // The guards: demo seeding, demo wipe and the runtime first-use seed never touch it.
    await assert.rejects(db.tx(q => seedAll(q)), refused(/production database/))
    await assert.rejects(db.tx(q => wipeAll(q)), refused(/production database/))
    assert.equal(await ensureSeeded(db), false)
    await syncContent(db) // content sync is allowed and adds nothing fictional
    const after = await db.tx(productionReport)
    assert.equal(after.demoAccounts, 0)
    assert.equal(after.students, 0)
  } finally { await db.close() }
})

test('production init refuses a database that already holds records, and bad account input', async () => {
  const db = await freshDb()
  try {
    await assert.rejects(initProduction(db, STAFF), refused(/not empty/))
    assert.equal(await productionMark(db), null)
  } finally { await db.close() }
  const empty = await emptyDb()
  try {
    await assert.rejects(initProduction(empty, { ...STAFF, teacher: { username: 'demo.teacher', displayName: 'X' } }), refused(/must not start with "demo"/))
    await assert.rejects(initProduction(empty, { ...STAFF, teacher: STAFF.admin }), refused(/must differ/))
    await assert.rejects(initProduction(empty, { ...STAFF, admin: { username: 'x', displayName: 'A' } }), refused(/username/))
  } finally { await empty.close() }
})

test('Option A rehearsal: demonstration database converts to a clean production database', async () => {
  const db = await freshDb()
  try {
    const plan = await db.tx(conversionPlan)
    assert.ok(plan.demoAccounts > 70 && plan.realAccounts === 0)
    assert.ok(plan.records.students > 0 && plan.records.xp_events > 0)
    await assert.rejects(convertDemoToProduction(db, { ...STAFF, confirm: 'CONVERT something-else', label: 'abc' }), refused(/CONVERT abc/))
    assert.ok((await db.query<{ n: number }>('select count(*)::int n from students'))[0].n > 0, 'refusal changed nothing')
    const [before] = await db.query<{ value: string }>(`select value from app_secrets where name = 'weekly_xp_preview'`)
    const r = await convertDemoToProduction(db, { ...STAFF, confirm: 'CONVERT abc', label: 'abc' })
    const [after] = await db.query<{ value: string }>(`select value from app_secrets where name = 'weekly_xp_preview'`)
    assert.ok(after.value.length >= 64 && after.value !== before.value, 'server-side signing secret rotated, not deleted')
    assert.equal(r.report.marked, true)
    assert.equal(r.report.demoAccounts, 0)
    assert.equal(r.report.students, 0)
    assert.equal(r.report.classrooms, 0)
    assert.equal(r.report.realAccounts, 2)
    assert.equal(r.report.migrations, MIGRATIONS, 'migration ledger kept')
    assert.equal(r.report.publishedBellAchievements, 0)
    assert.ok(r.removed.students > 0)
    for (const t of ['xp_events', 'audit_log', 'sessions', 'login_attempts', 'seasons', 'bell_sessions', 'enrollment_history'])
      assert.equal((await db.query<{ n: number }>(`select count(*)::int as n from ${t} where ${t === 'audit_log' ? "action <> 'deployment.initialized'" : 'true'}`))[0].n, 0, t)
    // A second conversion is refused (already production).
    await assert.rejects(convertDemoToProduction(db, { ...STAFF, confirm: 'CONVERT abc', label: 'abc' }), refused(/already marked/))
  } finally { await db.close() }
})

test('a demonstration database holding a real account refuses demo reseeding, wiping and conversion', async () => {
  const db = await freshDb()
  try {
    await db.query(`insert into app_users(role, username, display_name, is_demo) values ('teacher','real.teacher','Real Teacher', false)`)
    await assert.rejects(db.tx(q => wipeAll(q)), refused(/real \(non-demo\)/))
    await assert.rejects(db.tx(q => seedAll(q)), refused(/real \(non-demo\)/))
    await assert.rejects(convertDemoToProduction(db, { ...STAFF, confirm: 'CONVERT x', label: 'x' }), refused(/real \(non-demo\)/))
  } finally { await db.close() }
})

test('conversion refuses while migrations are pending (schema changes go through the activation helper)', async () => {
  const db = await freshDb()
  try {
    await db.query(`delete from schema_migrations where name in ('011_curriculum_engine.sql', '012_mission_timer.sql')`)
    await assert.rejects(convertDemoToProduction(db, { ...STAFF, confirm: 'CONVERT x', label: 'x' }), refused(/2 migration\(s\) not yet applied \(011_curriculum_engine.sql, 012_mission_timer.sql\)/))
    assert.ok((await db.query<{ n: number }>('select count(*)::int n from students'))[0].n > 0, 'nothing removed')
    assert.equal((await db.query<{ n: number }>('select count(*)::int n from schema_migrations'))[0].n, MIGRATIONS - 2, 'nothing applied')
  } finally { await db.close() }
})

test('connection-string helpers: Supabase project ref and the OASIS refusal', () => {
  assert.equal(projectRef('postgresql://postgres:pw@db.abcdefghijklmnopqrst.supabase.co:5432/postgres'), 'abcdefghijklmnopqrst')
  assert.equal(projectRef('postgresql://postgres.abcdefghijklmnopqrst:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres'), 'abcdefghijklmnopqrst')
  assert.equal(projectRef('postgres://postgres@127.0.0.1:5499/d404'), null)
  assert.equal(forbiddenDatabase('postgresql://postgres.atizmtqwmhjtdhqqduya:x@h/postgres'), true)
  assert.equal(forbiddenDatabase('postgres://postgres@127.0.0.1/d404'), false)
})

test('preview/staging without a database shows "not connected" and never falls back to another database', async () => {
  const { databaseConfigured, demoModeEnabled } = await import('../src/lib/access-policy.ts')
  assert.equal(databaseConfigured({ VERCEL: '1' }), false, 'hosted with no DATABASE_URL: explicit not-connected page')
  assert.equal(databaseConfigured({ VERCEL: '1', DATABASE_URL: 'postgres://x' }), true)
  assert.equal(databaseConfigured({}), true, 'local development uses the embedded database')
  assert.equal(demoModeEnabled({ VERCEL: '1', DATABASE_URL: 'postgres://x', DEMO_MODE: 'false' }), false)
  assert.equal(demoModeEnabled({ VERCEL: '1', DATABASE_URL: 'postgres://x' }), false, 'deployed default is demo off')
})
