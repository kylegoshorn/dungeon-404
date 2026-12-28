// Bell Work comes first. This file answers one question, always with the database's own clock: can anybody hand in Bell Work now?
//
// submitBell accepts an answer or a revision from the session's opening until the STUDENT'S OWN closing time, so this looks at the
// whole window, never at the on-time deadline:
//   • every class window, from the opening to the closing time;
//   • every individual window that ends today: approved extra time, makeup sessions, longer closing times;
//   • planned Bell Work of today that nobody has opened yet, for the whole period.
// An individual window that goes on past today would otherwise stop everybody's badges for days. Then only that student is left
// alone, as long as the window lasts.
import type { Queryable } from '../db.ts'
import { SCHOOL_ZONE } from '../season/calendar.ts'

const MINUTE = 60_000
/** Kept free before an opening and after a closing. Much longer than one evaluation may take, so none ever runs into an opening. */
export const BELL_LEAD_MS = 2 * MINUTE, BELL_TAIL_MS = 2 * MINUTE

/** `ahead` moves the database clock for a test. It is 0 in the application. */
export type Clock = { ahead: number }
export type Planned = { from: number; to: number }[]
export type BellState = { now: Date; /** nobody may be evaluated */ open: boolean; /** the given student may hand something in */ mine: boolean }

export async function bellWork(q: Queryable, clock: Clock, planned: Planned, studentId: string | null = null): Promise<BellState> {
  const [r] = await q.query<{ now: string; open: boolean; mine: boolean }>(`with t as materialized (select clock_timestamp() + $1::float8 * interval '1 millisecond' as now),
      own as (select r.student_id, r.closes_at, t.now from t join bell_sessions s on s.opens_at <= t.now + interval '${BELL_LEAD_MS} milliseconds' join bell_roster r on r.session_id = s.id and r.closes_at >= t.now - interval '${BELL_TAIL_MS} milliseconds')
    select t.now, exists (select 1 from bell_sessions s where s.opens_at <= t.now + interval '${BELL_LEAD_MS} milliseconds' and s.closes_at >= t.now - interval '${BELL_TAIL_MS} milliseconds')
        or exists (select 1 from own where own.closes_at < (((own.now at time zone '${SCHOOL_ZONE}')::date + 1)::timestamp at time zone '${SCHOOL_ZONE}')) as open,
      exists (select 1 from own where own.student_id = $2::uuid) as mine from t`, [clock.ahead, studentId])
  const now = new Date(r.now), t = now.getTime()
  return { now, open: r.open || planned.some(p => t >= p.from && t <= p.to), mine: r.mine }
}
