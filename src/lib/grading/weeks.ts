// Which instructional weeks a grade has Bell Work for, and which one is "this week" on the classroom's date.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { staffClassrooms } from '../access.ts'
import { GameError } from '../game/engine.ts'

export type GradeWeek = { week: number; from: string; to: string; activities: number }
/** `today` is the authoritative school date (the rehearsal clock during a rehearsal). The current week is the week of the
 *  newest Bell Work on or before today; before the first one it is the first week prepared. */
export async function gradeWeeks(q: Queryable, user: SessionUser, seasonId: string, grade: string, today: string): Promise<{ weeks: GradeWeek[]; current: number | null }> {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required', 403)
  const ids = (await staffClassrooms(q, user)).filter(c => c.campaign_grade === grade).map(c => String(c.id))
  if (!ids.length) return { weeks: [], current: null }
  const weeks = await q.query<GradeWeek>(`select (snapshot->>'week')::int as week, min(instructional_date)::text as "from", max(instructional_date)::text as "to", count(*)::int as activities
    from bell_sessions where classroom_id = any($1::uuid[]) and season_id = $2 and (snapshot->>'week')::int between 1 and 9 group by 1 order by 1`, [ids, seasonId])
  const [now] = await q.query<{ week: number }>(`select (snapshot->>'week')::int as week from bell_sessions where classroom_id = any($1::uuid[]) and season_id = $2
    and (snapshot->>'week')::int between 1 and 9 and instructional_date <= $3::date order by instructional_date desc, opens_at desc limit 1`, [ids, seasonId, today])
  return { weeks, current: now?.week ?? weeks[0]?.week ?? null }
}
