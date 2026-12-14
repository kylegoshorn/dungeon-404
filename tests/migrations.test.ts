// Sprint 13 · migration idempotency, staged upgrade and failure rollback (embedded Postgres).
// The full rehearsal on a real Postgres server is scripts/rehearse-migrations.ts (see docs/MIGRATION_REHEARSAL.md).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, copyFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { emptyDb } from './helpers.ts'
import { migrate } from '../src/lib/db.ts'
import { seedAll } from '../src/lib/seed.ts'

const ALL = readdirSync('db/migrations').filter(f => f.endsWith('.sql')).sort()
const dirWith = (files: string[], extra: Record<string, string> = {}) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'd404-mt-'))
  for (const f of files) copyFileSync(path.join('db/migrations', f), path.join(dir, f))
  for (const [f, t] of Object.entries(extra)) writeFileSync(path.join(dir, f), t)
  return dir
}

test('migrations: ids are unique, ordered and 060 is reserved for intake', () => {
  const ids = ALL.map(f => f.slice(0, 3))
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ALL.includes('060_crawler_intake.sql'))
  assert.deepEqual(ALL.slice(0, 4), ['001_dungeon_core.sql', '002_live_checkpoint.sql', '003_broadcast_room.sql', '004_weekly_xp_import.sql'])
})

test('migrations: upgrade from the hosted state (001–004) preserves records; repeat runs are no-ops; failures roll back', async () => {
  const db = await emptyDb()
  try {
    await migrate(db, dirWith(ALL.filter(f => f < '005')))
    await db.tx(q => seedAll(q))
    const snap = async () => (await db.query(`select (select count(*) from students)::int s, (select count(*) from xp_events)::int x, (select count(*) from inventory)::int i, (select coalesce(sum(lifetime_xp),0) from students)::int l`))[0]
    const before = await snap()
    const broken = await migrate(db, dirWith(ALL, { '069_test_broken.sql': 'create table half_done(id int); select 1/0;' })).then(() => 'ran', e => (e as Error).message)
    assert.match(broken, /division by zero/)
    const names = (await db.query<{ name: string }>('select name from schema_migrations')).map(r => r.name)
    assert.ok(!names.includes('005_season_automation.sql'), 'the failed batch must roll back entirely')
    assert.equal((await db.query(`select to_regclass('public.half_done') as t`))[0].t, null)
    const applied = await migrate(db, dirWith(ALL))
    assert.deepEqual(applied, ALL.filter(f => f >= '005'))
    assert.deepEqual(await snap(), before)
    assert.equal((await db.query<{ n: number }>(`select count(*)::int n from enrollment_history where reason='initial' and ended_at is null`))[0].n, before.s)
    assert.deepEqual(await migrate(db, dirWith(ALL)), [])
  } finally { await db.close() }
})
