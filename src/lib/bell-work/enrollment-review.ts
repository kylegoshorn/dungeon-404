// Reviewed late-enrollment handling for Bell Work sessions that were prepared before a roster change.
// Nothing here runs automatically: the teacher sees who joined or left the classroom since preparation
// and decides, per student, what applies. Existing evidence (responses, revisions, attendance) is never
// rewritten; a departed student's row is only marked "not required" when they never responded.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { z } from 'zod'
import { sessionStaff } from './attendance.ts'
import { audit } from '../game/engine.ts'
import { lockClassRoster } from './roster.ts'

export type ReviewRow = { student_id: string; name: string; reason: string }

export async function enrollmentReview(q: Queryable, user: SessionUser, sessionId: string) {
  const s = await sessionStaff(q, user, sessionId)
  // Active students currently in the classroom who were not on the roster when it was prepared.
  const joined = await q.query<ReviewRow>(
    `select st.user_id as student_id, st.real_name as name, 'joined after preparation' as reason
       from students st join app_users u on u.id = st.user_id and u.active
      where st.classroom_id = $1
        and not exists (select 1 from bell_roster r where r.session_id = $2 and r.student_id = st.user_id)
      order by st.real_name`, [s.classroom_id, s.id])
  // Roster students who have since left this classroom or been deactivated, still marked required, with no response.
  const departed = await q.query<ReviewRow>(
    `select r.student_id, st.real_name as name,
            case when not u.active then 'deactivated' else 'moved to another classroom' end as reason
       from bell_roster r join students st on st.user_id = r.student_id join app_users u on u.id = st.user_id
      where r.session_id = $1 and r.disposition = 'required'
        and (st.classroom_id <> r.classroom_id or not u.active)
        and not exists (select 1 from bell_responses b where b.session_id = r.session_id and b.student_id = r.student_id)
      order by st.real_name`, [s.id])
  return { session: { id: s.id, date: String(s.instructional_date).slice(0, 10), deadline: s.deadline, closesAt: s.closes_at }, joined, departed }
}

const decision = z.object({
  sessionId: z.uuid(),
  add: z.array(z.object({ id: z.uuid(), disposition: z.enum(['required', 'not required']) })).max(200).default([]),
  release: z.array(z.uuid()).max(200).default([]),
  note: z.string().trim().max(300).default(''),
})

/** Apply the teacher's reviewed decisions. Each id is re-validated against the live review, so a stale or
 *  forged list cannot add a student from another classroom or release a student who already responded. */
export async function applyEnrollmentReview(q: Queryable, user: SessionUser, raw: unknown) {
  const p = decision.parse(raw)
  // Same lock as a school-day change, so an added student gets the class times that are in force, not ones just replaced.
  await lockClassRoster(q, (await sessionStaff(q, user, p.sessionId)).classroom_id)
  const review = await enrollmentReview(q, user, p.sessionId)
  const joined = new Set(review.joined.map(r => r.student_id)), departed = new Set(review.departed.map(r => r.student_id))
  const [s] = await q.query('select * from bell_sessions where id = $1', [p.sessionId])
  let added = 0, released = 0
  for (const a of p.add) {
    if (!joined.has(a.id)) throw new Error('A selected student is no longer eligible to be added. Reload the review.')
    const note = (p.note || 'Late enrollment, teacher reviewed').slice(0, 300)
    await q.query(
      `insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at, disposition, exception_note)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [s.id, a.id, s.classroom_id, s.deadline, s.closes_at, a.disposition, note])
    await audit(q, user.id, 'bell.late-enrollment', 'bell-session', s.id, { studentId: a.id, disposition: a.disposition })
    added++
  }
  for (const id of p.release) {
    if (!departed.has(id)) throw new Error('A selected student can no longer be released (they may have responded). Reload the review.')
    const [before] = await q.query('select disposition, exception_note from bell_roster where session_id = $1 and student_id = $2 for update', [s.id, id])
    await q.query(`update bell_roster set disposition = 'not required', exception_note = $3 where session_id = $1 and student_id = $2`,
      [s.id, id, (p.note || 'Left the classroom after preparation, teacher reviewed').slice(0, 300)])
    await audit(q, user.id, 'bell.departure', 'bell-session', s.id, { studentId: id, before })
    released++
  }
  return { added, released }
}
