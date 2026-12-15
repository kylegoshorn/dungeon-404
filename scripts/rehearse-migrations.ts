// Migration rehearsal (Sprint 13, extended for the Convergence: 010 grading, 070 account security). Runs against a THROWAWAY local Postgres server only — never a hosted project.
// Usage: REHEARSAL_DATABASE_URL=postgres://postgres@127.0.0.1:5499/postgres node --experimental-strip-types scripts/rehearse-migrations.ts
// Each scenario creates its own database (d404_rehearse_*), simulates Supabase's anon/authenticated roles, and drops
// the database afterwards. Prints a report; exits non-zero on any failure.
import { mkdtempSync, copyFileSync, readdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import postgres from 'postgres'
import { openDb, migrate, type Db } from '../src/lib/db.ts'
import { seedAll } from '../src/lib/seed.ts'
import { saveLesson, saveDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { publishWithBell, submitBell } from '../src/lib/bell-work/server.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { approveDaily, weeklyLedger } from '../src/lib/grading/ledger.ts'
import type { SessionUser } from '../src/lib/auth.ts'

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

// 2–4. Upgrade path that mirrors hosted (001–004), with fictional records, then 005/006, 007–009, 010, 050, 060, 070; then repeat.
await withDb('upgrade', async db => {
  const steps: string[] = []
  await migrate(db, dirWith(upTo('004')))
  await db.tx(q => seedAll(q))
  const before = { students: await count(db, 'students'), xp: await count(db, 'xp_events'), inv: await count(db, 'inventory'), ach: await count(db, 'achievements_earned'),
    lifetime: (await db.query<{ s: number }>('select coalesce(sum(lifetime_xp),0)::int s from students'))[0].s, codes: await count(db, 'students where student_code is not null') }
  steps.push(`001–004 + seed: ${before.students} students, ${before.xp} XP events`)
  for (const stage of ['006', '009', '010', '050', '060', '070']) {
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

// 7. Bell Work history across the grading/intake/security upgrade, plus backup and rollback by restore.
const BIN = '/usr/lib/postgresql/16/bin'
const bellChecksum = async (db: Db) => (await db.query<{ h: string }>(`select md5(coalesce(string_agg(concat_ws('|', session_id, student_id, original_response, response, submitted_at, revision, status, deadline), ',' order by session_id, student_id), '')) as h from bell_responses`))[0].h
await withDb('bell_history', async db => {
  await migrate(db, dirWith(upTo('009')))
  await db.tx(q => seedAll(q))
  const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
  const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
  let version = 0
  const sessions: string[] = []
  for (const [i, day] of ['2026-12-14', '2026-12-15'].entries()) {
    const l = lessonInput.parse({ grade: '8th', course: 'Computing Foundations', week: 5, lessonNumber: 20 + i, instructionalDay: i + 1, title: `Rehearsal lesson ${i + 1}`, body: { bellWork: `Rehearsal question ${i + 1}` } })
    const t = await saveLesson(db, teacher, l)
    const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, version))
    sessions.push((await db.tx(q => publishWithBell(q, teacher, cls.id, d.version, day))).sessionId)
    version = (await db.query('select version as v from classroom_lessons where classroom_id=$1', [cls.id]))[0].v
  }
  const roster = (await db.query('select student_id from bell_roster where session_id=$1 order by student_id', [sessions[0]])).map(r => r.student_id as string)
  for (const s of sessions) {
    await db.query("update bell_sessions set opens_at=now()-interval '2 hours',deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where id=$1", [s])
    await db.query("update bell_roster set deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where session_id=$1", [s])
  }
  for (const id of roster.slice(0, 5)) await db.tx(q => submitBell(q, { id, role: 'student' } as SessionUser, sessions[0], `Fictional rehearsal answer ${id.slice(0, 4)}`, 0))
  await db.tx(q => submitBell(q, { id: roster[0], role: 'student' } as SessionUser, sessions[0], 'Fictional revised answer', 1))
  await db.tx(q => attendanceAction(q, teacher, { sessionId: sessions[1], ids: [roster[6]], kind: 'attendance', value: 'absent' }))
  // Move one student and deactivate another before the upgrade (history must survive both).
  const [other] = await db.query("select id from classrooms where id <> $1 order by campaign_grade desc limit 1", [cls.id])
  await db.query('update students set classroom_id=$2 where user_id=$1', [roster[1], other.id])
  await db.query('update app_users set active=false where id=$1', [roster[2]])
  const before = { h: await bellChecksum(db), roster: await count(db, 'bell_roster'), resp: await count(db, 'bell_responses'), rev: await count(db, 'bell_response_revisions'), att: await count(db, 'bell_attendance') }
  // Backup (pg_dump custom format) taken before the upgrade.
  const dbUrl = (await db.query<{ d: string }>('select current_database() as d'))[0].d
  const dump = path.join(mkdtempSync(path.join(tmpdir(), 'd404-dump-')), 'pre-upgrade.dump')
  const conn = new URL(admin!)
  const pgArgs = ['-h', conn.hostname, '-p', conn.port || '5432', '-U', conn.username || 'postgres']
  execFileSync(`${BIN}/pg_dump`, [...pgArgs, '-Fc', '-f', dump, dbUrl])
  const got = await migrate(db, dirWith(ALL))
  assert(['010_bell_grading.sql', '070_account_security.sql'].every(f => got.includes(f)), `upgrade applied ${got.join(', ')}`)
  const after = { h: await bellChecksum(db), roster: await count(db, 'bell_roster'), resp: await count(db, 'bell_responses'), rev: await count(db, 'bell_response_revisions'), att: await count(db, 'bell_attendance') }
  assert(JSON.stringify(before) === JSON.stringify(after), `Bell Work changed: ${JSON.stringify(before)} → ${JSON.stringify(after)}`)
  // Grading works on the upgraded history, including the moved and deactivated students (via the original class).
  const p = await savePolicy(db, teacher, { name: 'Rehearsal policy', config: { dailyPoints: 2, weeklyMax: null, late: { mode: 'full credit', value: 0 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Rehearsal rubric', levels: [] } })
  await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: roster[1], policyId: p.id, points: 2 }))
  const ledger = await weeklyLedger(db, teacher, { classroomIds: [cls.id], week: 5 })
  assert(ledger.some(g => g.studentId === roster[1]) && ledger.some(g => g.studentId === roster[2]), 'moved/deactivated history missing from the original class ledger')
  const again = await migrate(db, dirWith(ALL)); assert(again.length === 0, 'repeat run applied something')
  const sec = await security(db)
  // Rollback = restore the pre-upgrade backup into a new database and confirm it is the 009-era state.
  const restoreName = `${dbUrl}_restored`
  await sql.unsafe(`create database ${restoreName}`)
  try {
    execFileSync(`${BIN}/pg_restore`, [...pgArgs, '--no-owner', '-d', restoreName, dump])
    const ru = new URL(admin!); ru.pathname = `/${restoreName}`
    const rdb = await openDb({ url: ru.toString() })
    try {
      const names = await applied(rdb)
      assert(!names.includes('010_bell_grading.sql') && names.includes('009_bell_attendance.sql'), 'restored database is not the pre-upgrade state')
      assert(await bellChecksum(rdb) === before.h, 'restored Bell Work differs from the backup')
      assert(!(await rdb.query(`select to_regclass('public.bell_evaluations') as t`))[0].t, 'restored database has 010 tables')
    } finally { await rdb.close() }
  } finally { await sql.unsafe(`drop database ${restoreName} with (force)`) }
  return `at 009: ${before.resp} responses (${before.rev} revisions), ${before.roster} roster rows, ${before.att} attendance, 1 moved + 1 deactivated student → applied ${got.join(', ')}; Bell Work checksum unchanged; grading works on history; repeat 0; ${sec}; pg_dump backup restored to pre-upgrade state (009, identical checksum)`
})

// 8. Sprint 18 curriculum activation: from the Sprint 17 target state (every migration except 011/012) with Bell Work
// history, apply ONLY 011_curriculum_engine + 012_mission_timer. Existing records and Bell Work must be unchanged.
await withDb('curriculum_activation', async db => {
  const sprint17 = ALL.filter(f => !['011_curriculum_engine.sql', '012_mission_timer.sql'].includes(f))
  await migrate(db, dirWith(sprint17))
  await db.tx(q => seedAll(q))
  const [cls] = await db.query("select * from classrooms where campaign_grade='7th' and period='3'")
  const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
  const l = lessonInput.parse({ grade: '7th', course: 'Computer Science', week: 6, lessonNumber: 27, instructionalDay: 27, title: 'Rehearsal podcast day', body: { bellWork: 'Rehearsal question' } })
  const t = await saveLesson(db, teacher, l)
  const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, 0))
  const sid = (await db.tx(q => publishWithBell(q, teacher, cls.id, d.version, '2026-12-15'))).sessionId
  await db.query("update bell_sessions set opens_at=now()-interval '1 hour',deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where id=$1", [sid])
  await db.query("update bell_roster set deadline=now()+interval '1 hour',closes_at=now()+interval '2 hours' where session_id=$1", [sid])
  const [st] = await db.query('select student_id from bell_roster where session_id=$1 limit 1', [sid])
  await db.tx(q => submitBell(q, { id: st.student_id, role: 'student' } as SessionUser, sid, 'Fictional rehearsal answer', 0))
  const snap = async () => JSON.stringify({ h: await bellChecksum(db), s: await count(db, 'students'), x: await count(db, 'xp_events'), b: await count(db, 'bell_sessions'),
    lt: await count(db, 'lesson_templates'), cl: (await db.query('select md5(published::text) m from classroom_lessons where classroom_id=$1', [cls.id]))[0].m })
  const before = await snap()
  const got = await migrate(db, dirWith(ALL))
  assert(JSON.stringify(got) === JSON.stringify(['011_curriculum_engine.sql', '012_mission_timer.sql']), `applied ${got.join(', ')}`)
  assert(await snap() === before, 'existing records or Bell Work changed')
  for (const tbl of ['curriculum_imports', 'curriculum_items', 'pacing_plans', 'pacing_entries', 'curriculum_links', 'mission_timers'])
    assert(await count(db, tbl) === 0, `${tbl} not empty after activation`)
  const again = await migrate(db, dirWith(ALL)); assert(again.length === 0, 'repeat run applied something')
  return `Sprint 17 state (${sprint17.length} migrations) + 1 published lesson and answered Bell Work → applied ${got.join(', ')}; records, Bell Work checksum and published snapshot unchanged; new tables empty; repeat 0; ${await security(db)}`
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
