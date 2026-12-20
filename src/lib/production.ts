// Production database safety: a marker that survives settings edits, guards that keep fictional demo
// seeding and demo resets away from a real database, empty-database initialization, and the
// demo-to-production conversion (Option A). No Next.js imports, so scripts and tests use it directly.
//
// The marker is a COMMENT on the settings table (schema metadata, no migration needed). It is not part
// of settings.config (which the settings page rewrites), it survives TRUNCATE, and pg_dump carries it,
// so a restored copy of production stays protected too.
import type { Db, Queryable } from './db.ts'
import { j, LOCKS, migrate, migrationsDir } from './db.ts'
import { readdirSync } from 'node:fs'
import { DEFAULT_CONFIG } from './game/config.ts'
import { tempPassword } from './secrets.ts'

export const PRODUCTION_MARK = 'dungeon404:production'

/** Projects that must never be touched by Dungeon 404 tooling (original OASIS production). */
const FORBIDDEN_REFS = ['atizmtqwmhjtdhqqduya']

export function forbiddenDatabase(url: string | undefined) {
  return !!url && FORBIDDEN_REFS.some(ref => url.includes(ref))
}

/** The Supabase project ref in a connection string (direct `db.<ref>.supabase.co` or pooler user `postgres.<ref>`), else null. */
export function projectRef(url: string | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(u.hostname)?.[1] ?? /^postgres\.([a-z0-9]{20})$/.exec(decodeURIComponent(u.username))?.[1] ?? null
  } catch { return null }
}

/** Stable, password-free name for a database: the Supabase project ref, else host:port/database. */
export function targetId(url: string | undefined): string | null {
  if (!url) return null
  const ref = projectRef(url)
  if (ref) return `supabase:${ref}`
  try { const u = new URL(url); return `${u.hostname || 'socket'}:${u.port || '5432'}/${decodeURIComponent(u.pathname.slice(1))}` } catch { return null }
}

export class ProductionGuardError extends Error {
  constructor(message: string) { super(message); this.name = 'ProductionGuardError' }
}

/** The production marker, or null. */
export async function productionMark(q: Queryable): Promise<{ initializedAt: string | null } | null> {
  const [r] = await q.query<{ c: string | null }>(`select obj_description(to_regclass('public.settings'), 'pg_class') as c`)
  if (!r?.c || !r.c.startsWith(PRODUCTION_MARK)) return null
  return { initializedAt: r.c.slice(PRODUCTION_MARK.length).replace(/^\s*@?\s*/, '') || null }
}

/**
 * Refuse fictional seeding, demo resets and wipes on a real database: the production marker is present,
 * or any non-demonstration account exists. Called by seedAll, wipeAll and the demo reset.
 */
export async function assertDemoDatabase(q: Queryable, action: string) {
  if (await productionMark(q)) throw new ProductionGuardError(`Refused: ${action} is not allowed on a production database (marked ${PRODUCTION_MARK}).`)
  const [{ n }] = await q.query<{ n: number }>('select count(*)::int as n from app_users where not is_demo')
  if (n > 0) throw new ProductionGuardError(`Refused: ${action} is not allowed on a database that contains ${n} real (non-demo) account(s).`)
}

export type StaffInput = { username: string; displayName: string }
export type InitOptions = { admin: StaffInput; teacher: StaffInput; now?: Date }
export type CreatedAccount = { role: 'admin' | 'teacher'; username: string; displayName: string; temporaryPassword: string }
export type InitResult = { migrations: string[]; accounts: CreatedAccount[]; alreadyInitialized: boolean; report: ProductionReport }

const USERNAME = /^[A-Za-z0-9_.-]{3,32}$/

function checkStaff(s: StaffInput, role: string) {
  if (!USERNAME.test(s.username)) throw new ProductionGuardError(`${role} username must be 3–32 letters, digits, dot, dash or underscore.`)
  if (/^demo[._-]/i.test(s.username)) throw new ProductionGuardError(`${role} username must not start with "demo".`)
  const name = s.displayName.trim()
  if (name.length < 1 || name.length > 80) throw new ProductionGuardError(`${role} display name must be 1–80 characters.`)
}

/** Kept by conversion: the migration ledger and server-side secrets created by migrations (rotated, never wiped). */
const INFRA_TABLES = ['schema_migrations', 'app_secrets']

/** Replace every server-side secret a migration created with a fresh random value (production gets its own). */
async function rotateAppSecrets(q: Queryable) {
  const exists = await q.query(`select 1 from pg_tables where schemaname = 'public' and tablename = 'app_secrets'`)
  if (!exists.length) return 0
  const rows = await q.query(`update app_secrets set value = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') where name not like 'tombstone:%' returning name`)
  return rows.length
}

/** Every application table (public schema) except the migration ledger and secrets: what a fictional database holds. */
async function appTables(q: Queryable) {
  const rows = await q.query<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' and tablename <> all($1::text[]) order by 1`, [INFRA_TABLES])
  return rows.map(r => r.t)
}

/** Tables filled only by the content library and curriculum import (no people, no classroom records). */
const LIBRARY_TABLES = new Set(['content', 'settings', 'cfu_lessons', 'cfu_questions', 'cfu_question_revisions'])

/** Rows in tables that hold people or classroom records (anything other than the content library and settings). */
async function recordCounts(q: Queryable) {
  const out: Record<string, number> = {}
  for (const t of await appTables(q)) {
    if (LIBRARY_TABLES.has(t)) continue
    const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from ${quoteIdent(t)}`)
    if (n > 0) out[t] = n
  }
  return out
}

const quoteIdent = (s: string) => `"${s.replace(/"/g, '""')}"`

export type ProductionReport = {
  marked: boolean; initializedAt: string | null; migrations: number; settings: boolean
  demoAccounts: number; realAccounts: number; staff: { role: string; username: string; mustChange: boolean }[]
  students: number; classrooms: number; libraryContent: number; publishedBellAchievements: number
  /** Public tables without row level security, and table privileges held by the Data API roles (both must be 0). */
  tablesWithoutRls: string[]; dataApiGrants: number
}

/**
 * Data API lockdown for a database this tool prepares: every public table has RLS on (no policies = no
 * access through PostgREST) and the anon/authenticated roles hold no table privileges. Migration 001 already
 * revokes grants; the migration ledger is created by the runner before 001, so it gets RLS here. Idempotent.
 */
async function hardenDataApi(q: Queryable) {
  const tables = await q.query<{ t: string }>(`select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)
  for (const { t } of tables) await q.query(`alter table ${quoteIdent(t)} enable row level security`)
  const roles = await q.query<{ r: string }>(`select rolname as r from pg_roles where rolname in ('anon','authenticated')`)
  if (roles.length) await q.query(`revoke all on all tables in schema public from ${roles.map(r => quoteIdent(r.r)).join(', ')}`)
}

/** Read-only state report (used by `check`, after init, and by the tests). */
export async function productionReport(q: Queryable): Promise<ProductionReport> {
  const mark = await productionMark(q)
  const one = async (sql: string) => (await q.query<{ n: number }>(sql))[0]?.n ?? 0
  const hasMustChange = (await q.query(`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'app_users' and column_name = 'must_change_password'`)).length > 0
  const staff = await q.query<{ role: string; username: string; must: boolean }>(
    `select role, username, ${hasMustChange ? 'must_change_password' : 'false'} as must from app_users where role in ('admin','teacher') and not is_demo and active order by role, username`)
  return {
    marked: !!mark, initializedAt: mark?.initializedAt ?? null,
    migrations: await one('select count(*)::int as n from schema_migrations'),
    settings: (await one('select count(*)::int as n from settings')) > 0,
    demoAccounts: await one('select count(*)::int as n from app_users where is_demo'),
    realAccounts: await one('select count(*)::int as n from app_users where not is_demo'),
    staff: staff.map(s => ({ role: s.role, username: s.username, mustChange: s.must })),
    students: await one('select count(*)::int as n from students'),
    classrooms: await one('select count(*)::int as n from classrooms'),
    libraryContent: await one(`select count(*)::int as n from content where origin = 'library'`),
    publishedBellAchievements: await one(`select count(*)::int as n from content where kind = 'achievement' and data->'trigger'->>'type' = 'bell-work' and status = 'published'`),
    tablesWithoutRls: (await q.query<{ t: string }>(`select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity order by 1`)).map(r => r.t),
    dataApiGrants: await one(`select count(*)::int as n from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated')`),
  }
}

async function createStaff(q: Queryable, role: 'admin' | 'teacher', s: StaffInput): Promise<CreatedAccount> {
  // One-time CLI initialization of an empty database (no sign-in traffic exists yet); hashed asynchronously.
  const { hashSecretAsync } = await import('./secrets.ts')
  const temporaryPassword = tempPassword()
  const hash = await hashSecretAsync(temporaryPassword)
  const [taken] = await q.query('select 1 from app_users where lower(username) = lower($1)', [s.username])
  if (taken) throw new ProductionGuardError(`Username "${s.username}" is already in use.`)
  await q.query(`insert into app_users(role, username, display_name, password_hash, is_demo, must_change_password, credential_changed_at)
    values ($1,$2,$3,$4,false,true,now())`, [role, s.username, s.displayName.trim(), hash])
  return { role, username: s.username, displayName: s.displayName.trim(), temporaryPassword }
}

/**
 * Initialize an EMPTY database for real classroom use: all migrations, the settings row, the content
 * library and curriculum, one administrator and one teacher (temporary passwords, change required at
 * first sign-in), and the production marker. No students, classrooms, seasons or fictional records.
 * Refuses a database that already holds records. Re-running on an initialized database only adds missing
 * library entries (never overwrites) and creates no accounts.
 */
export async function initProduction(db: Db, opts: InitOptions): Promise<InitResult> {
  checkStaff(opts.admin, 'Administrator'); checkStaff(opts.teacher, 'Teacher')
  if (opts.admin.username.toLowerCase() === opts.teacher.username.toLowerCase()) throw new ProductionGuardError('Administrator and teacher usernames must differ.')
  const migrations = await migrate(db)
  const { seedContent } = await import('./seed.ts')
  const { seedCurriculum } = await import('./cfu/curriculum.ts')
  return db.tx(async q => {
    await q.query('select pg_advisory_xact_lock($1)', [LOCKS.seed])
    const mark = await productionMark(q)
    if (mark) {
      await hardenDataApi(q)
      await seedContent(q); await seedCurriculum(q)
      return { migrations, accounts: [], alreadyInitialized: true, report: await productionReport(q) }
    }
    const records = await recordCounts(q)
    const [{ n: users }] = await q.query<{ n: number }>('select count(*)::int as n from app_users')
    const [{ n: settings }] = await q.query<{ n: number }>('select count(*)::int as n from settings')
    if (users > 0 || settings > 0 || Object.keys(records).length) {
      throw new ProductionGuardError(`Refused: the database is not empty (${Object.entries(records).map(([t, n]) => `${t}=${n}`).join(', ') || `settings=${settings}`}). `
        + 'Use the conversion procedure (backup first) instead.')
    }
    await q.query('insert into settings(id, config) values (1, $1::jsonb)', [j(DEFAULT_CONFIG)])
    await rotateAppSecrets(q)
    await hardenDataApi(q)
    await seedContent(q)
    await seedCurriculum(q)
    const accounts = [await createStaff(q, 'admin', opts.admin), await createStaff(q, 'teacher', opts.teacher)]
    const at = (opts.now ?? new Date()).toISOString()
    await q.query(`comment on table settings is '${PRODUCTION_MARK} @ ${at}'`)
    await q.query(`insert into audit_log(actor_id, action, entity_type, entity_id, metadata) values (null,'deployment.initialized','settings','1',$1::jsonb)`,
      [j({ at, admin: opts.admin.username, teacher: opts.teacher.username })])
    const report = await productionReport(q)
    if (report.tablesWithoutRls.length || report.dataApiGrants) throw new ProductionGuardError(`Data API lockdown incomplete (${report.tablesWithoutRls.join(', ')}; grants ${report.dataApiGrants}); nothing was changed.`)
    return { migrations, accounts, alreadyInitialized: false, report }
  })
}

export type ConversionPlan = { database: string; tables: string[]; records: Record<string, number>; demoAccounts: number; realAccounts: number }

/** Read-only: what a conversion would remove. */
export async function conversionPlan(q: Queryable): Promise<ConversionPlan> {
  const [{ d }] = await q.query<{ d: string }>('select current_database() as d')
  const tables = await appTables(q)
  const counts: Record<string, number> = {}
  for (const t of tables) {
    const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from ${quoteIdent(t)}`)
    if (n > 0) counts[t] = n
  }
  const [{ demo, real }] = await q.query<{ demo: number; real: number }>('select count(*) filter (where is_demo)::int as demo, count(*) filter (where not is_demo)::int as real from app_users')
  return { database: d, tables, records: counts, demoAccounts: demo, realAccounts: real }
}

/**
 * Option A: remove every fictional record from the demonstration database (all application tables,
 * library content included, schema and migration ledger kept), then initialize it for production.
 * Refuses unless `confirm` is exactly `CONVERT <label>` (the Supabase project ref, or the database name), the database is not already production,
 * and it contains no real (non-demo) accounts. The caller must have taken and verified a backup first.
 */
export async function convertDemoToProduction(db: Db, opts: InitOptions & { confirm: string; label?: string; migrationsDir?: string }): Promise<InitResult & { removed: Record<string, number> }> {
  const plan = await db.tx(conversionPlan)
  const label = opts.label ?? plan.database
  if (opts.confirm !== `CONVERT ${label}`) throw new ProductionGuardError(`Refused: type exactly "CONVERT ${label}" to confirm.`)
  await db.tx(async q => {
    await q.query('select pg_advisory_xact_lock($1)', [LOCKS.seed])
    if (await productionMark(q)) throw new ProductionGuardError('Refused: this database is already marked as production.')
    // Schema changes to an existing hosted database go through the activation helper (its own verified
    // backup and checks), never as a side effect of the conversion.
    const done = new Set((await q.query<{ name: string }>('select name from schema_migrations')).map(r => r.name))
    const pending = readdirSync(opts.migrationsDir ?? migrationsDir()).filter(f => f.endsWith('.sql') && !done.has(f)).sort()
    if (pending.length) throw new ProductionGuardError(`Refused: ${pending.length} migration(s) not yet applied (${pending.join(', ')}). Apply them with the activation helper first.`)
    const [{ n }] = await q.query<{ n: number }>('select count(*)::int as n from app_users where not is_demo')
    if (n > 0) throw new ProductionGuardError(`Refused: ${n} real (non-demo) account(s) exist. Conversion only removes fictional data.`)
    const tables = await appTables(q)
    if (tables.length) await q.query(`truncate table ${tables.map(quoteIdent).join(', ')} restart identity cascade`)
  })
  const result = await initProduction(db, opts)
  return { ...result, removed: plan.records }
}
