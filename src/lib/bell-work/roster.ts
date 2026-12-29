// Bell Work eligibility for students who join a class after its Bell Work was prepared.
// openBell copies the class into bell_roster once. A student approved, moved in or restored after that had no roster row,
// so nothing was shown to them. These helpers add the missing row for work that is still open. They never touch an
// existing row, a response, another classroom, or a session that has already closed (closed days stay with the teacher's
// late-enrollment review, so a student is never marked missing for a day before they joined).
import type { Queryable } from '../db.ts'
import { audit } from '../game/engine.ts'

/** Serializes "copy the class into a new session" with "a student joins this class": whichever is second sees the first. */
export const lockClassRoster = (q: Queryable, classroomId: string) => q.query("select pg_advisory_xact_lock(hashtextextended('bell-roster:' || $1, 0))", [classroomId])

/** The lock every schedule, calendar and pacing change of a class holds while it saves. Preparing Bell Work takes it first (before the
 *  display and the roster), so the school day it then reads is the saved one. Several classes: always in this one order. */
export async function lockClassSchedule(q: Queryable, classroomIds: string[]) {
  for (const id of [...new Set(classroomIds)].sort()) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [id])
}

/** Several classes at once, always in this one order (a roster import or a restore of students from more than one class). Taken before
 *  any student row, because joining a class updates the student first and copying a class into a session reads the students. */
export async function lockClassRosters(q: Queryable, classroomIds: string[]) {
  for (const id of [...new Set(classroomIds)].sort()) await lockClassRoster(q, id)
}

/** Add this active student to their own classroom's open or upcoming Bell Work. Safe to repeat. Returns sessions joined. */
export async function joinOpenBellWork(q: Queryable, studentId: string, actorId: string | null): Promise<string[]> {
  const [ready] = await q.query<{ ok: boolean }>("select to_regclass('public.bell_sessions') is not null as ok")
  if (!ready?.ok) return []
  const [student] = await q.query<{ classroom_id: string }>('select s.classroom_id from students s join app_users u on u.id = s.user_id and u.active where s.user_id = $1', [studentId])
  if (!student) return []
  await lockClassRoster(q, student.classroom_id)
  // The class deadline applies. Work of a day that became Off after it opened stays as history, but nobody new owes it. Work already completed the same day in a previous class is not asked for twice.
  const added = await q.query<{ session_id: string }>(
    `insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at, disposition, exception_note)
     select s.id, st.user_id, s.classroom_id, s.deadline, s.closes_at,
            case when s.snapshot->'body'->>'openingMode' = 'written-optional' or done.yes or off.yes then 'not required' else 'required' end,
            case when s.snapshot->'body'->>'openingMode' = 'written-optional' then 'Optional Bell Work'
                 when done.yes then 'Already completed Bell Work today in another class period'
                 when off.yes then 'Joined the class on a day without school'
                 when clock_timestamp() > s.deadline then 'Joined the class after the on-time cutoff' else '' end
       from students st join app_users u on u.id = st.user_id and u.active
       join bell_sessions s on s.classroom_id = st.classroom_id and s.closes_at >= clock_timestamp()
       cross join lateral (select exists (select 1 from bell_responses b join bell_sessions o on o.id = b.session_id
                                           where b.student_id = st.user_id and o.instructional_date = s.instructional_date and o.id <> s.id) as yes) done
       cross join lateral (select exists (select 1 from classroom_schedules cs where cs.classroom_id = s.classroom_id and (jsonb_typeof(cs.config->'overrides'->(s.instructional_date::text)) = 'null' or cs.config->'holidays' @> to_jsonb(s.instructional_date::text))) as yes) off
      where st.user_id = $1 and st.classroom_id = $2
     on conflict (session_id, student_id) do nothing returning session_id`, [studentId, student.classroom_id])
  for (const a of added) await audit(q, actorId, 'bell.joined', 'bell-session', a.session_id, { studentId })
  return added.map(a => a.session_id)
}
