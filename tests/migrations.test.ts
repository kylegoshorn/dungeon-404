// Sprint 13 · migration idempotency, staged upgrade and failure rollback (embedded Postgres).
// The full rehearsal on a real Postgres server is scripts/rehearse-migrations.ts (see docs/MIGRATION_REHEARSAL.md).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, copyFileSync, readdirSync, writeFileSync, readFileSync } from 'node:fs'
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

// ── Release candidate: final migration set, upgrades from representative older schemas, renamed-file refusal ─────
const PHASE1 = ['001_dungeon_core.sql', '002_live_checkpoint.sql', '003_broadcast_room.sql', '004_weekly_xp_import.sql',
  '005_season_automation.sql', '006_classroom_quiet.sql', '007_lesson_library.sql', '008_bell_work.sql', '009_bell_attendance.sql',
  '010_bell_grading.sql', '050_hall_of_legends.sql', '060_crawler_intake.sql', '070_account_security.sql']

// Exactly what the hosted demo database recorded at the authorized read-only check on 21 Dec 2026
// (docs/MIGRATION_AND_DEPLOYMENT_READINESS.md §3): Phase 1 plus 011–014 (Phase 2 and Phase 3 activations).
const HOSTED_2026_12_21 = [...PHASE1, '011_curriculum_engine.sql', '012_mission_timer.sql', '013_student_identity_minimization.sql', '014_east_time.sql'].sort()

// The approved production release ab6e745: the hosted 21 Dec state plus 015, 016, 080, 090 and 091 (22 files).
const RELEASE_AB6E745 = [...HOSTED_2026_12_21, '015_bell_guidance_history.sql', '016_non_bell_attendance.sql', '080_student_pin_policy.sql', '090_ascension_progression.sql', '091_ascension_row_security.sql'].sort()
// Classroom experience sprint (feature/classroom-experience-launch): additive migrations pending on production.
const CLASSROOM_EXPERIENCE = ['100_student_registration.sql', '101_academic_calendar.sql', '102_cookbook.sql', '103_school_day_scopes_and_school_years.sql', '104_pacing_calendar.sql', '105_day_closures_and_class_makeups.sql']

test('migrations RC: from the hosted 21 Dec state exactly 015, 016, 080, 090 and 091 were pending (plus the sprint files)', () => {
  assert.equal(HOSTED_2026_12_21.length, 17)
  assert.deepEqual(ALL.filter(f => !HOSTED_2026_12_21.includes(f)), ['015_bell_guidance_history.sql', '016_non_bell_attendance.sql', '080_student_pin_policy.sql', '090_ascension_progression.sql', '091_ascension_row_security.sql', ...CLASSROOM_EXPERIENCE])
})

test('migrations RC: the release ab6e745 set is the expected 22 files in this order; only the sprint files follow it', () => {
  assert.equal(RELEASE_AB6E745.length, 22)
  assert.deepEqual(ALL.slice(0, 22), RELEASE_AB6E745)
  assert.deepEqual(RELEASE_AB6E745.slice(-4), ['070_account_security.sql', '080_student_pin_policy.sql', '090_ascension_progression.sql', '091_ascension_row_security.sql'])
  assert.deepEqual(ALL.slice(22), CLASSROOM_EXPERIENCE)
  assert.ok(CLASSROOM_EXPERIENCE.every(f => f > '091'), 'sprint migrations sort after every released file')
  assert.ok(!ALL.some(f => /^08[01]_ascension_/.test(f)), 'no Ascension file keeps its colliding 080/081 name')
})

for (const [label, base] of [
  ['hosted 001–004', ALL.filter(f => f < '005')],
  ['hosted Phase 1 (13 files)', PHASE1],
  ['hosted 21 Dec 2026 (17 files)', HOSTED_2026_12_21],
  ['cockpit 001–016 + 050–070', ALL.filter(f => f < '080')],
  ['authentication 080 already applied', ALL.filter(f => f < '090')],
] as const) {
  test(`migrations RC: upgrade from ${label} preserves records and reaches the full set; a repeat run is a no-op`, async () => {
    const db = await emptyDb()
    try {
      await migrate(db, dirWith(base))
      await db.tx(q => seedAll(q))
      const snap = async () => (await db.query(`select (select count(*) from students)::int s, (select count(*) from xp_events)::int x, (select coalesce(sum(xp),0) from students)::int xp, (select count(*) from app_users)::int u, (select string_agg(password_hash, ',' order by id) from app_users) h`))[0]
      const before = await snap()
      const applied = await migrate(db, dirWith(ALL))
      assert.deepEqual(applied, ALL.filter(f => !base.includes(f)))
      assert.deepEqual(await snap(), before, 'students, XP, accounts and credentials unchanged')
      const t = (await db.query<{ p: string | null; e: string | null }>(`select to_regclass('public.ascension_progress')::text p, to_regclass('public.ascension_events')::text e`))[0]
      assert.ok(t.p && t.e, 'both Ascension tables exist')
      assert.equal((await db.query(`select 1 from information_schema.columns where table_name='app_users' and column_name='pin_six_digit_at'`)).length, 1)
      assert.deepEqual(await migrate(db, dirWith(ALL)), [])
    } finally { await db.close() }
  })
}

test('migrations RC: a database that recorded the old Ascension 080/081 names is refused before anything changes', async () => {
  const db = await emptyDb()
  try {
    const legacy = { '080_ascension_progression.sql': readFileSync(path.join('db/migrations', '090_ascension_progression.sql'), 'utf8'),
      '081_ascension_row_security.sql': readFileSync(path.join('db/migrations', '091_ascension_row_security.sql'), 'utf8') }
    await migrate(db, dirWith(ALL.filter(f => f < '080'), legacy))
    const names = async () => (await db.query<{ name: string }>('select name from schema_migrations order by name')).map(r => r.name)
    const before = await names()
    const err = await migrate(db, dirWith(ALL)).then(() => 'ran', e => (e as Error).message)
    assert.match(err, /pre-integration name/)
    assert.deepEqual(await names(), before, 'nothing recorded')
    assert.equal((await db.query(`select 1 from information_schema.columns where table_name='app_users' and column_name='pin_six_digit_at'`)).length, 0, '080_student_pin_policy was not applied either')
  } finally { await db.close() }
})
