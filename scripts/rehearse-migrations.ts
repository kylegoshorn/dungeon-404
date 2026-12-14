// Migration rehearsal (Sprint 13). Runs against a THROWAWAY local Postgres server only — never a hosted project.
// Usage: REHEARSAL_DATABASE_URL=postgres://postgres@127.0.0.1:5499/postgres node --experimental-strip-types scripts/rehearse-migrations.ts
// Each scenario creates its own database (d404_rehearse_*), simulates Supabase's anon/authenticated roles, and drops
// the database afterwards. Prints a report; exits non-zero on any failure.
import { mkdtempSync, copyFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import postgres from 'postgres'
import { openDb, migrate, type Db } from '../src/lib/db.ts'
import { seedAll } from '../src/lib/seed.ts'

const admin = process.env.REHEARSAL_DATABASE_URL
if (!admin) { console.error('Set REHEARSAL_DATABASE_URL to a throwaway local server.'); process.exit(2) }
const host = new URL(admin).hostname
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) { console.error('Refusing: the rehearsal only runs against a local server.'); process.exit(2) }

const ALL = readdirSync('db/migrations').filter(f => f.endsWith('.sql')).sort()
const results: { scenario: string; ok: boolean; detail: string }[] = []
const sql = postgres(admin, { max: 1, onnotice: () => {} })
await sql.unsafe(`do $$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$`)

function dirWith(files: string[], extra: Record<string, string> = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'd404-mig-'))
  for (const f of files) copyFileSync(path.join('db/migrations', f), path.join(dir, f))
  for (const [f, text] of Object.entries(extra)) writeFileSync(path.join(dir, f), text)
  return dir
}
const upTo = (prefix: string) => ALL.filter(f => f.slice(0, 3) <= prefix)

async function withDb(name: string, fn: (db: Db) => Promise<string>) {
  const dbName = `d404_rehearse_${name}_${Date.now() % 1e6}`
  await sql.unsafe(`create database ${dbName}`)
  const url = new URL(admin!); url.pathname = `/${dbName}`
  // Supabase grants the Data API roles default privileges on new tables; simulate that before any migration runs.
  const setup = postgres(url.toString(), { max: 1, onnotice: () => {} })
  await setup.unsafe(`alter default privileges in schema public grant all on tables to anon, authenticated; grant usage on schema public to anon, authenticated`)
  await setup.end()
  const db = await openDb({ url: url.toString() })
  try { results.push({ scenario: name, ok: true, detail: await fn(db) }) }
  catch (e) { results.push({ scenario: name, ok: false, detail: (e as Error).message }) }
  finally { await db.close(); await sql.unsafe(`drop database ${dbName} with (force)`) }
}
const count = async (db: Db, table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${table}`))[0].n
const applied = async (db: Db) => (await db.query<{ name: string }>('select name from schema_migrations order by name')).map(r => r.name)
const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg) }

async function security(db: Db) {
  const noRls = await db.query<{ relname: string }>(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'schema_migrations' and not c.relrowsecurity`)
  const granted = await db.query<{ table_name: string; grantee: string }>(`select distinct table_name, grantee from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon','authenticated')`)
  const policies = await count(db, 'pg_policies')
  assert(!noRls.length, `RLS off on: ${noRls.map(r => r.relname).join(', ')}`)
  assert(!granted.length, `Data API grants remain on: ${granted.map(g => `${g.table_name}→${g.grantee}`).join(', ')}`)
  return `RLS on every table, 0 anon/authenticated grants, ${policies} policies`
}

// 1. Fresh install of every migration, then seed.
await withDb('fresh', async db => {
  const done = await migrate(db, dirWith(ALL))
  await db.tx(q => seedAll(q))
  assert(done.length === ALL.length, 'not every migration applied')
  const enroll = await count(db, 'enrollment_history')
  return `${done.length} migrations; seeded ${await count(db, 'students')} fictional students; enrollment rows ${enroll} (seed after 060 → filled lazily); ${await security(db)}`
})

// 2–4. Upgrade path that mirrors hosted (001–004), with fictional records, then 005/006, 007–009, 050, 060; then repeat.
await withDb('upgrade', async db => {
  const steps: string[] = []
  await migrate(db, dirWith(upTo('004')))
  await db.tx(q => seedAll(q))
  const before = { students: await count(db, 'students'), xp: await count(db, 'xp_events'), inv: await count(db, 'inventory'), ach: await count(db, 'achievements_earned'),
    lifetime: (await db.query<{ s: number }>('select coalesce(sum(lifetime_xp),0)::int s from students'))[0].s, codes: await count(db, 'students where student_code is not null') }
  steps.push(`001–004 + seed: ${before.students} students, ${before.xp} XP events`)
  for (const stage of ['006', '009', '050', '060']) {
    const got = await migrate(db, dirWith(upTo(stage)))
    steps.push(`→${stage}: applied ${got.join(', ') || 'nothing'}`)
  }
  const after = { students: await count(db, 'students'), xp: await count(db, 'xp_events'), inv: await count(db, 'inventory'), ach: await count(db, 'achievements_earned'),
    lifetime: (await db.query<{ s: number }>('select coalesce(sum(lifetime_xp),0)::int s from students'))[0].s, codes: await count(db, 'students where student_code is not null') }
  assert(JSON.stringify(before) === JSON.stringify(after), `records changed: ${JSON.stringify(before)} → ${JSON.stringify(after)}`)
  const enroll = await count(db, 'enrollment_history where reason = \'initial\' and ended_at is null')
  assert(enroll === after.students, `backfill ${enroll} ≠ ${after.students} students`)
  const again = await migrate(db, dirWith(ALL))
  assert(again.length === 0, 'repeat run applied something')
  steps.push(`records preserved; ${enroll} enrollments backfilled; repeat run applied 0`)
  steps.push(await security(db))
  return steps.join(' · ')
})

// 5. Failed migration: a later file errors midway. The whole pending batch must roll back.
await withDb('failure', async db => {
  await migrate(db, dirWith(upTo('050')))
  const broken = `create table rehearsal_half_done(id int); select 1/0;`
  let failed = ''
  try { await migrate(db, dirWith(ALL, { '069_rehearsal_broken.sql': broken })) } catch (e) { failed = (e as Error).message }
  assert(failed, 'broken migration did not fail')
  const names = await applied(db)
  assert(!names.includes('060_crawler_intake.sql') && !names.includes('069_rehearsal_broken.sql'), 'partial batch recorded')
  assert(!(await db.query(`select to_regclass('public.rehearsal_half_done') as t`))[0].t, 'half-applied table left behind')
  assert(!(await db.query(`select to_regclass('public.roster_imports') as t`))[0].t, '060 tables left behind from the failed batch')
  const recovered = await migrate(db, dirWith(ALL))
  assert(recovered.includes('060_crawler_intake.sql'), 'recovery did not apply 060')
  return `error “${failed.slice(0, 40)}” rolled back the whole batch (060 + broken file); fixed run applied ${recovered.join(', ')}`
})

// 6. Concurrent runs: the advisory lock serializes them; each file is applied once.
await withDb('concurrent', async db => {
  const dir = dirWith(ALL)
  const url = (db as Db & { url?: string }).url
  void url
  const [a, b] = await Promise.all([migrate(db, dir), migrate(db, dir)])
  assert(a.length + b.length === ALL.length, `applied ${a.length}+${b.length}`)
  return `two concurrent runs applied ${a.length} + ${b.length} = ${ALL.length}`
})

await sql.end()
const width = Math.max(...results.map(r => r.scenario.length))
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.scenario.padEnd(width)}  ${r.detail}`)
process.exit(results.every(r => r.ok) ? 0 : 1)
