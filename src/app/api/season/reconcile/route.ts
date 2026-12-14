import { schedulerAuthorized } from '@/lib/season/scheduler-auth'
import { getDb } from '@/lib/db'
import { calendarReady, reconcile } from '@/lib/season/server'
export const maxDuration=60
export const dynamic = 'force-dynamic'
export async function POST(req: Request) {
  const secret = process.env.SEASON_SCHEDULER_SECRET
  if (!schedulerAuthorized(secret, req.headers.get('authorization')))
    return Response.json({ error: 'Not authorized' }, { status: 401 })
  const db = await getDb()
  if (!(await calendarReady(db)))
    return Response.json(
      { error: 'Migration 005_season_automation.sql is required.' },
      { status: 503 },
    )
  const calendars = await db.query<{ season_id: string; grade: string }>(
    "select c.season_id,c.grade from season_calendars c join seasons s on s.id=c.season_id where s.status='active'",
  )
  for (const c of calendars)
    await db.tx((q) => reconcile(q, c.season_id, c.grade))
  return Response.json({ processed: calendars.length })
}
