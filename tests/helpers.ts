import { copyFileSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { openDb, migrate, type Db } from '../src/lib/db.ts'
import { seedAll } from '../src/lib/seed.ts'

/**
 * Fresh database with migrations + the full fictional demo seed.
 * Default: in-memory Postgres (PGlite). With TEST_DATABASE_URL set (a throwaway local server, never a
 * real project), each call creates its own database there so the postgres.js driver path is tested too.
 */
export async function freshDb(): Promise<Db> {
  const db = await emptyDb()
  await migrate(db, process.env.D404_TEST_WITHOUT_ASCENSION === '1' ? withoutAscensionDir() : undefined)
  await db.tx(q => seedAll(q))
  return db
}

/** A brand-new database with nothing in it. With TEST_DATABASE_URL, returns its URL too so tests can open more connections. */
export async function emptyDb(): Promise<Db & { url?: string }> {
  const admin = process.env.TEST_DATABASE_URL
  if (!admin) return openDb({ memory: true })
  const { default: postgres } = await import('postgres')
  const name = `d404_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
  const sql = postgres(admin, { max: 1, onnotice: () => {} })
  await sql.unsafe(`create database ${name}`)
  await sql.end()
  const url = new URL(admin)
  url.pathname = `/${name}`
  return Object.assign(await openDb({ url: url.toString() }), { url: url.toString() })
}

export async function studentAt(db: Db, xp: number, offset = 0) {
  const rows = await db.query<{ user_id: string; classroom_id: string; xp: number }>('select user_id, classroom_id, xp from students where xp = $1 order by crawler_name offset $2 limit 1', [xp, offset])
  return rows[0]
}

export const uuid = () => crypto.randomUUID()

let n = 0
/** A brand-new level-1 fictional student in the first demo class, isolated from other tests. */
export async function newStudent(db: Db) {
  const tag = `TestCrawler${++n}${Math.floor(Math.random() * 900 + 100)}`
  const [c] = await db.query<{ id: string }>('select id from classrooms order by name limit 1')
  const [u] = await db.query<{ id: string }>(`insert into app_users(role, username, display_name) values ('student',$1,$1) returning id`, [tag])
  await db.query('insert into students(user_id, classroom_id, real_name, crawler_name) values ($1,$2,$3,$4)', [u.id, c.id, 'Test Student', tag])
  return { user_id: u.id, classroom_id: c.id, xp: 0 }
}

/**
 * Opt this test database out of student-identity minimization (migration 013) to exercise the LEGACY
 * school-ID / Canvas-contact workflows. Production never has this row: conversion truncates the table.
 */
export async function legacyIdentity(db: { query: (sql: string, params?: unknown[]) => Promise<unknown> }) {
  await db.query('insert into identity_policy(id, legacy_identity) values (true, true) on conflict (id) do update set legacy_identity = true')
}

/**
 * Acceptance scenario 5 (Ascension rollout before migration): D404_TEST_WITHOUT_ASCENSION=1 makes freshDb() apply every
 * migration EXCEPT the Ascension ones, so existing feature suites (Bell Work, CFU, weekly import, awards, XP engine,
 * season) can run against a deployment whose Ascension tables do not exist yet. Test-only; off by default.
 */
let noAscension: string | null = null
function withoutAscensionDir() {
  if (noAscension) return noAscension
  const dir = mkdtempSync(path.join(tmpdir(), 'd404-no-ascension-'))
  for (const f of readdirSync('db/migrations').filter(f => f.endsWith('.sql') && !/^\d{3}_ascension_/.test(f))) copyFileSync(path.join('db/migrations', f), path.join(dir, f))
  return (noAscension = dir)
}
