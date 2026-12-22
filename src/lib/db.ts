// Database adapter. Production: Postgres (the dedicated Dungeon 404 Supabase project) via DATABASE_URL.
// Local development with no DATABASE_URL: embedded PGlite (real Postgres compiled to WASM) persisted in ./.data.
// Both speak the same SQL with $1-style parameters, so every query and test runs identically.
import { readdirSync, readFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>
export interface Queryable {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>
  /** Run a multi-statement SQL script (no parameters). Inside `tx` it joins the transaction. */
  exec?(sqlText: string): Promise<void>
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>
  exec(sqlText: string): Promise<void>
  close(): Promise<void>
  kind: 'postgres' | 'pglite'
}

/** Serialize a JS array/object for a `$n::jsonb` parameter. Avoids driver-specific array handling. */
export const j = (value: unknown) => JSON.stringify(value)

async function createPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import('postgres')
  const sql = postgres(url, {
    prepare: false, max: Number(process.env.DB_POOL_MAX ?? 5), idle_timeout: 20, connect_timeout: 15,
    // Parameters for json/jsonb are already JSON text (see `j()`). postgres.js would JSON.stringify them
    // a second time and store a JSON *string* instead of an object, so pass text through unchanged.
    types: { json: { to: 114, from: [114, 3802], serialize: (x: unknown) => (typeof x === 'string' ? x : JSON.stringify(x)), parse: (x: string) => JSON.parse(x) } },
  })
  const wrap = (s: typeof sql): Queryable => ({
    async query<T>(text: string, params: unknown[] = []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rows = await s.unsafe(text, params as any[])
      return [...rows] as unknown as T[]
    },
    // No parameters = simple query protocol, so multi-statement scripts run as-is on this connection.
    async exec(text: string) { await s.unsafe(text) },
  })
  const base = wrap(sql)
  return {
    kind: 'postgres',
    query: base.query,
    async tx(fn) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (await sql.begin(async (t: any) => fn(wrap(t)))) as any
    },
    async exec(text) { await sql.unsafe(text) },
    async close() { await sql.end({ timeout: 5 }) },
  }
}

async function createPglite(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite')
  if (dataDir) mkdirSync(dataDir, { recursive: true })
  const pg = dataDir ? new PGlite(dataDir) : new PGlite()
  await pg.waitReady
  return {
    kind: 'pglite',
    async query<T>(text: string, params: unknown[] = []) {
      const r = await pg.query(text, params)
      return r.rows as T[]
    },
    async tx(fn) {
      return pg.transaction(async tx => fn({
        async query<T>(text: string, params: unknown[] = []) {
          const r = await tx.query(text, params)
          return r.rows as T[]
        },
        async exec(text: string) { await tx.exec(text) },
      }))
    },
    async exec(text) { await pg.exec(text) },
    async close() { await pg.close() },
  }
}

export function migrationsDir() {
  return path.join(process.cwd(), 'db', 'migrations')
}

/**
 * Advisory-lock keys. Every migrate/seed/reset runs inside ONE transaction that first takes
 * pg_advisory_xact_lock(key): concurrent serverless instances (or a CLI run during a deploy) queue
 * behind it instead of racing, and a failure rolls back completely. Transaction-scoped locks also
 * work through Supabase's transaction-mode pooler, where session-level locks would not.
 */
export const LOCKS = { migrate: 404_001, seed: 404_002 } as const

/** Apply pending db/migrations/*.sql files. Safe to run repeatedly and concurrently. */
/**
 * Migration files renamed during integration (old name → current name). The Ascension files were numbered 080/081
 * on their feature branch and collided with authentication's 080; the release candidate numbers them 090/091. A
 * database that recorded an OLD name already holds that schema, and applying the renamed file would fail or repeat
 * it, so the runner refuses before changing anything and a person decides (docs/MIGRATION_AND_DEPLOYMENT_READINESS.md).
 */
export const RENAMED_MIGRATIONS: Record<string, string> = {
  '080_ascension_progression.sql': '090_ascension_progression.sql',
  '081_ascension_row_security.sql': '091_ascension_row_security.sql',
}

export async function migrate(db: Db, dir = migrationsDir()) {
  const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
  const scripts = files.map(file => ({ file, text: readFileSync(path.join(dir, file), 'utf8') }))
  return db.tx(async q => {
    await q.query('select pg_advisory_xact_lock($1)', [LOCKS.migrate])
    await q.exec!(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`)
    const done = new Set((await q.query<{ name: string }>('select name from schema_migrations')).map(r => r.name))
    const retired = Object.keys(RENAMED_MIGRATIONS).filter(n => done.has(n))
    if (retired.length) throw new Error(`Migration history records ${retired.join(', ')} under a pre-integration name (now ${retired.map(n => RENAMED_MIGRATIONS[n]).join(', ')}). Nothing was changed. Stop and follow docs/MIGRATION_AND_DEPLOYMENT_READINESS.md.`)
    const applied: string[] = []
    for (const { file, text } of scripts) {
      if (done.has(file)) continue
      await q.exec!(text)
      await q.query('insert into schema_migrations(name) values ($1)', [file])
      applied.push(file)
    }
    return applied
  })
}

export async function openDb(options: { url?: string; dataDir?: string; memory?: boolean } = {}) {
  if (options.url) return createPostgres(options.url)
  // LOCAL_PGLITE_DIR lets the local rehearsal sandbox keep its fictional data apart from ./.data. It only applies to
  // the embedded local database; a hosted DATABASE_URL never reaches this line.
  return createPglite(options.memory ? undefined : options.dataDir ?? (process.env.LOCAL_PGLITE_DIR ? path.resolve(process.env.LOCAL_PGLITE_DIR) : path.join(process.cwd(), '.data', 'pglite')))
}

type Holder = { promise?: Promise<Db> }
const holder: Holder = ((globalThis as Record<string, unknown>).__dungeon404Db ??= {}) as Holder

/** Shared application database. Local embedded databases are migrated and seeded automatically on first use. */
export function getDb(): Promise<Db> {
  holder.promise ??= (async () => {
    const url = process.env.DATABASE_URL || undefined
    if (!url && process.env.VERCEL) {
      throw new Error('DATABASE_URL is required in deployed environments. Connect the Dungeon 404 Supabase database.')
    }
    const db = await openDb({ url })
    if (!url || process.env.AUTO_MIGRATE === 'true') {
      await migrate(db)
      const { ensureSeeded } = await import('./seed.ts')
      await ensureSeeded(db)
    }
    return db
  })().catch(error => { holder.promise = undefined; throw error })
  return holder.promise
}
