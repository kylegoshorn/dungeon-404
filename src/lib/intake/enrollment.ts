// Enrollment history: one open row per student (060). Every classroom move, deactivation and return is recorded,
// so a transfer or a new quarter never erases where a student has been. Callers authorize first (assertStudents /
// assertClassroom); these helpers only write. When migration 060 is absent they fall back to the pre-060 behavior.
import type { Queryable, Row } from '../db.ts'
import { audit } from '../game/engine.ts'
import { lockGroupsOf } from '../security/name-group.ts'
import { joinOpenBellWork, lockClassRosters } from '../bell-work/roster.ts'

export type EnrollReason = 'initial' | 'import' | 'returning' | 'transfer' | 'manual' | 'deactivated' | 'registration'
export type EndReason = 'transfer' | 'deactivated' | 'import'

export async function hasEnrollment(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.enrollment_history') is not null as ok`)
  return !!r?.ok
}

async function seasonId(q: Queryable) {
  const [s] = await q.query<{ id: string }>(`select id from seasons where status = 'active' limit 1`)
  return s?.id ?? null
}

/** Students created before 060 or by the demo seed have no history yet: record their current class as 'initial'. */
export async function ensureEnrollment(q: Queryable, studentId: string) {
  if (!(await hasEnrollment(q))) return
  await q.query(`insert into enrollment_history(student_id, classroom_id, season_id, started_at, reason)
    select s.user_id, s.classroom_id, (select id from seasons where status = 'active' limit 1), s.created_at, 'initial' from students s
    where s.user_id = $1 and not exists (select 1 from enrollment_history e where e.student_id = $1)`, [studentId])
}

export async function closeEnrollment(q: Queryable, studentId: string, endReason: EndReason) {
  if (!(await hasEnrollment(q))) return
  await ensureEnrollment(q, studentId)
  await q.query('update enrollment_history set ended_at = now(), end_reason = $2 where student_id = $1 and ended_at is null', [studentId, endReason])
}

export async function openEnrollment(q: Queryable, studentId: string, classroomId: string, reason: EnrollReason, actorId: string | null, importId: string | null = null) {
  // Every way into a class passes here (approval, manual add, import, move, return), so the class's Bell Work follows.
  await joinOpenBellWork(q, studentId, actorId)
  if (!(await hasEnrollment(q))) return
  await q.query('update enrollment_history set ended_at = now(), end_reason = $2 where student_id = $1 and ended_at is null', [studentId, reason === 'import' ? 'import' : 'transfer'])
  await q.query('insert into enrollment_history(student_id, classroom_id, season_id, reason, actor_id, import_id) values ($1,$2,$3,$4,$5,$6)',
    [studentId, classroomId, await seasonId(q), reason, actorId, importId])
}

/** Moves a student to another classroom: frees their seat, records history, audits. Gameplay data is untouched. */
export async function transferStudent(q: Queryable, actorId: string, studentId: string, classroomId: string, opts: { reason?: EnrollReason; importId?: string | null } = {}) {
  const [s] = await q.query<{ classroom_id: string }>('select classroom_id from students where user_id = $1', [studentId])
  if (!s || s.classroom_id === classroomId) return false
  await lockClassRosters(q, [classroomId]) // before the student row (roster.ts)
  await ensureEnrollment(q, studentId)
  await q.query('update students set classroom_id = $2 where user_id = $1', [studentId, classroomId])
  await q.query(`update seating_charts set cells = (select jsonb_agg(case when e #>> '{}' = $1 then 'null'::jsonb else e end order by o) from jsonb_array_elements(cells) with ordinality as t(e, o)), version = version + 1
    where cells @> jsonb_build_array($1::text)`, [studentId])
  await openEnrollment(q, studentId, classroomId, opts.reason ?? 'transfer', actorId, opts.importId ?? null)
  await audit(q, actorId, 'student.move', 'student', studentId, { from: s.classroom_id, classroomId, importId: opts.importId ?? undefined })
  return true
}

/** Deactivate (sign-in off, sessions ended, history kept) or restore. Never deletes anything. */
export async function setStudentActive(q: Queryable, actorId: string, studentId: string, active: boolean, opts: { importId?: string | null } = {}) {
  // P2-H: restoring a student adds them back to their same-name group, so that group's lock comes first (level 0);
  // callers that restore several students lock every group up front (setStudentsActive, commitRoster).
  if (active) {
    await lockGroupsOf(q, [studentId])
    const [now] = await q.query<{ classroom_id: string }>('select classroom_id from students where user_id = $1', [studentId])
    if (now) await lockClassRosters(q, [now.classroom_id]) // their class's Bell Work next, still before the student's own rows (roster.ts)
  }
  // P2-F: the account row is locked first (FOR UPDATE), so a sign-in finalizing right now either commits its session
  // before this (and the delete below removes it) or waits and then sees the account inactive.
  const [u] = await q.query<{ active: boolean; classroom_id: string }>('select u.active, s.classroom_id from app_users u join students s on s.user_id = u.id where u.id = $1 for update of u', [studentId])
  if (!u || u.active === active) return false
  await q.query('update app_users set active = $2 where id = $1', [studentId, active])
  if (!active) {
    await q.query('delete from sessions where user_id = $1', [studentId])
    await closeEnrollment(q, studentId, 'deactivated')
  } else {
    await openEnrollment(q, studentId, u.classroom_id, 'returning', actorId, opts.importId ?? null)
  }
  await audit(q, actorId, active ? 'student.activate' : 'student.deactivate', 'student', studentId, { importId: opts.importId ?? undefined })
  return true
}

/** Enrollment history for one student (caller authorizes). Newest first. */
export async function enrollmentHistory(q: Queryable, studentId: string) {
  if (!(await hasEnrollment(q))) return []
  return q.query<Row>(`select e.started_at, e.ended_at, e.reason, e.end_reason, c.name as classroom, c.grade, c.period, se.name as season
    from enrollment_history e join classrooms c on c.id = e.classroom_id left join seasons se on se.id = e.season_id
    where e.student_id = $1 order by e.started_at desc, e.id desc limit 50`, [studentId])
}
