import { getDb } from '@/lib/db'
import { databaseConfigured } from '@/lib/access-policy'

export const dynamic = 'force-dynamic'

/** Liveness + database readiness. Reports counts only: no connection details, no secrets. */
export async function GET() {
  if (!databaseConfigured()) return Response.json({ ok: false, database: 'not configured (by design on this deployment)' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  try {
    const db = await getDb()
    const [r] = await db.query<{ migrations: string[]; seeded: boolean }>(
      `select coalesce((select json_agg(name order by name) from schema_migrations), '[]'::json) as migrations,
              exists(select 1 from settings) as seeded`)
    return Response.json({ ok: r.seeded, database: 'connected', migrations: r.migrations, seeded: r.seeded }, { status: r.seeded ? 200 : 503, headers: { 'cache-control': 'no-store' } })
  } catch {
    return Response.json({ ok: false, database: 'unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
}
