import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDb, migrate, type Db } from '../src/lib/db.ts'
import { ensureSeeded, syncContent } from '../src/lib/seed.ts'
import {
  adminBinding, adminGate, adminSessionValid, demoModeEnabled, demoPassToken, isDeployed, safeEqual, passwordLoginAllowed,
} from '../src/lib/access-policy.ts'
import { emptyDb } from './helpers.ts'

async function counts(db: Db) {
  const [r] = await db.query<{ settings: number; users: number; students: number; content: number; xp: number; migrations: number }>(
    `select (select count(*)::int from settings) as settings, (select count(*)::int from app_users) as users,
            (select count(*)::int from students) as students, (select count(*)::int from content) as content,
            (select count(*)::int from xp_events) as xp, (select count(*)::int from schema_migrations) as migrations`)
  return r
}

// Regression: two serverless instances cold-starting together used to race through migrate + seed and
// either fail on "relation already exists" / duplicate keys or seed the demo twice.
test('concurrent first boots migrate and seed exactly once', async () => {
  const first = await emptyDb()
  // Real Postgres: separate connections, like separate Vercel instances. PGlite: one instance, overlapping calls.
  const dbs: Db[] = first.url ? [first, await openDb({ url: first.url }), await openDb({ url: first.url })] : [first, first, first]
  try {
    const boot = async (db: Db) => { await migrate(db); return ensureSeeded(db) }
    const seeded = await Promise.all(dbs.map(boot))
    assert.equal(seeded.filter(Boolean).length, 1, 'exactly one boot performs the seed')
    const c = await counts(first)
    assert.equal(c.settings, 1)
    assert.equal(c.students, 75)
    assert.ok(c.content > 300)
    assert.ok(c.migrations >= 1)
  } finally {
    for (const db of new Set(dbs)) await db.close()
  }
})

test('migrate, ensureSeeded and syncContent are safe to repeat', async () => {
  const db = await emptyDb()
  try {
    const applied = await migrate(db)
    assert.ok(applied.length >= 1)
    assert.equal(await ensureSeeded(db), true)
    const before = await counts(db)
    assert.deepEqual(await migrate(db), [], 'second migrate applies nothing')
    assert.equal(await ensureSeeded(db), false, 'second seed is skipped')
    await syncContent(db)
    await syncContent(db)
    assert.deepEqual(await counts(db), before, 'repeating changes no row counts')
  } finally { await db.close() }
})

test('a failed migration rolls back completely and can be retried', async () => {
  const db = await emptyDb()
  const { mkdtempSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const path = await import('node:path')
  const dir = mkdtempSync(path.join(tmpdir(), 'd404-mig-'))
  try {
    writeFileSync(path.join(dir, '001_ok.sql'), 'create table t_ok (id int primary key);')
    writeFileSync(path.join(dir, '002_bad.sql'), 'create table t_bad (id int); select * from no_such_table;')
    await assert.rejects(() => migrate(db, dir))
    const [r] = await db.query<{ n: number }>(`select count(*)::int as n from information_schema.tables where table_name in ('t_ok','t_bad')`)
    assert.equal(r.n, 0, 'nothing from the failed run is left behind')
    writeFileSync(path.join(dir, '002_bad.sql'), 'create table t_bad (id int);')
    assert.deepEqual(await migrate(db, dir), ['001_ok.sql', '002_bad.sql'])
  } finally { await db.close() }
})

const LOCAL = { NODE_ENV: 'development' }
const VERCEL = { VERCEL: '1', NODE_ENV: 'production', DATABASE_URL: 'postgres://x' }
const PASS = 'correct-horse-battery'

test('demo mode: on locally by default, must be opted into when deployed', () => {
  assert.equal(isDeployed(LOCAL), false)
  assert.equal(isDeployed(VERCEL), true)
  assert.equal(isDeployed({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x' }), true)
  assert.equal(demoModeEnabled(LOCAL), true)
  assert.equal(demoModeEnabled(VERCEL), false)
  assert.equal(demoModeEnabled({ ...VERCEL, DEMO_MODE: 'true' }), true)
  assert.equal(demoModeEnabled({ ...LOCAL, DEMO_MODE: 'false' }), false)
})

// Regression: the public deployment offered one-click "Enter as Admin" and published the admin password.
test('admin gate: deployed admin access needs a configured, matching ADMIN_PASSCODE', () => {
  assert.deepEqual(adminGate('', LOCAL), { ok: true })
  assert.deepEqual(adminGate('', VERCEL), { ok: false, reason: 'disabled' })
  assert.deepEqual(adminGate('short', { ...VERCEL, ADMIN_PASSCODE: 'short' }), { ok: false, reason: 'disabled' }, 'passcodes under 12 chars do not count')
  assert.deepEqual(adminGate('', { ...VERCEL, ADMIN_PASSCODE: PASS }), { ok: false, reason: 'passcode' })
  assert.deepEqual(adminGate('wrong-passcode-xx', { ...VERCEL, ADMIN_PASSCODE: PASS }), { ok: false, reason: 'passcode' })
  assert.deepEqual(adminGate(PASS, { ...VERCEL, ADMIN_PASSCODE: PASS }), { ok: true })
})

test('admin sessions end when ADMIN_PASSCODE is removed or changed', () => {
  const env = { ...VERCEL, ADMIN_PASSCODE: PASS }
  const binding = adminBinding('token-1', env)
  assert.equal(adminSessionValid('token-1', binding, env), true)
  assert.equal(adminSessionValid('token-2', binding, env), false, 'binding is per session')
  assert.equal(adminSessionValid('token-1', undefined, env), false)
  assert.equal(adminSessionValid('token-1', binding, { ...env, ADMIN_PASSCODE: 'another-long-passcode' }), false)
  assert.equal(adminSessionValid('token-1', binding, VERCEL), false)
  assert.equal(adminSessionValid('token-1', undefined, LOCAL), true)
})

test('secrets: constant-time compare and no raw passcode in cookies', () => {
  assert.equal(safeEqual('abc', 'abc'), true)
  assert.equal(safeEqual('abc', 'abd'), false)
  assert.equal(safeEqual('abc', 'abcd'), false)
  assert.notEqual(demoPassToken('letmein'), 'letmein')
  assert.equal(demoPassToken('letmein'), demoPassToken('letmein'))
})

test('policy: demo accounts (published passwords) cannot use password or code sign-in when deployed', () => {
  assert.equal(passwordLoginAllowed(true, VERCEL), false, 'deployed demo account: demo cards only')
  assert.equal(passwordLoginAllowed(false, VERCEL), true, 'real accounts keep password sign-in')
  assert.equal(passwordLoginAllowed(true, LOCAL), true, 'local development unchanged')
  assert.equal(passwordLoginAllowed(true, { NODE_ENV: 'production', DATABASE_URL: 'postgres://x' }), false, 'any production server with a database counts as deployed')
})
