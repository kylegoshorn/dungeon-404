// Teacher student management: a scoped directory with search and filters. Staff only see students in classes they
// manage (admins see all). Deactivation turns sign-in off and keeps every record; there is no delete in the app.
import type { Queryable, Row } from '../db.ts'

import type { SessionUser } from '../auth.ts'
import { GameError } from '../game/engine.ts'
import { assertStudents, assertClassroom } from '../access.ts'
import { transferStudent, setStudentActive } from './enrollment.ts'
import { lockGroupsOf } from '../security/name-group.ts'
import { lockClassRosters } from '../bell-work/roster.ts'

export type DirectoryFilter = { search?: string; classroomId?: string; status?: 'active' | 'inactive' | 'all'; onboarding?: 'pending' | 'any' }

export async function studentDirectory(q: Queryable, user: SessionUser, f: DirectoryFilter = {}) {
  if (user.role !== 'admin' && user.role !== 'teacher') throw new GameError('Staff only', 403)
  const search = (f.search ?? '').trim().toLowerCase().slice(0, 60)
  const classroom = f.classroomId && /^[0-9a-f-]{36}$/i.test(f.classroomId) ? f.classroomId : null
  const status = f.status ?? 'active'
  return q.query<Row>(`select s.user_id, s.student_code, s.real_name, s.crawler_name, s.xp, s.level, s.lifetime_xp, s.created_at,
      coalesce(s.prefs->>'onboarding', 'done') as onboarding, u.active, c.id as classroom_id, c.name as classroom, c.grade, c.period,
      (select max(created_at) from sessions se where se.user_id = s.user_id) as last_session
    from students s join app_users u on u.id = s.user_id join classrooms c on c.id = s.classroom_id
    where ($1 = 'admin' or c.teacher_id = $2)
      and ($3::uuid is null or c.id = $3)
      and ($4 = 'all' or ($4 = 'active') = u.active)
      and ($5 = '' or lower(s.real_name) like '%' || $5 || '%' or lower(s.crawler_name) like '%' || $5 || '%' or lower(coalesce(s.student_code,'')) like '%' || $5 || '%')
      and ($6 = 'any' or coalesce(s.prefs->>'onboarding','done') = 'pending')
    order by c.grade, c.period, s.real_name limit 500`, [user.role, user.id, classroom, status, search, f.onboarding ?? 'any'])
}

export async function transferStudents(q: Queryable, user: SessionUser, studentIds: string[], classroomId: string) {
  const ids = await assertStudents(q, user, studentIds)
  await assertClassroom(q, user, classroomId)
  let moved = 0
  for (const id of [...ids].sort()) if (await transferStudent(q, user.id, id, classroomId, { reason: 'transfer' })) moved++
  return { moved }
}

/** Bulk deactivate/restore. Deactivating more than one student requires the typed phrase "DEACTIVATE <count>". */
export async function setStudentsActive(q: Queryable, user: SessionUser, studentIds: string[], active: boolean, confirm = '') {
  const ids = await assertStudents(q, user, studentIds)
  if (!active && ids.length > 1 && confirm.trim().toUpperCase() !== `DEACTIVATE ${ids.length}`) throw new GameError(`Type DEACTIVATE ${ids.length} to confirm.`)
  let changed = 0
  if (active) {
    await lockGroupsOf(q, ids)                                    // P2-H level 0: every group, sorted, first
    await lockClassRosters(q, (await q.query<{ id: string }>('select distinct classroom_id::text as id from students where user_id = any($1::uuid[])', [ids])).map(r => r.id))   // then every class
  }
  for (const id of [...ids].sort()) if (await setStudentActive(q, user.id, id, active)) changed++   // rows locked in id order
  return { changed }
}

export async function studentHistory(q: Queryable, user: SessionUser, studentId: string) {
  await assertStudents(q, user, [studentId])
  const [s] = await q.query<{ n: number }>(`select count(*)::int as n from xp_events where student_id = $1`, [studentId])
  const { enrollmentHistory } = await import('./enrollment.ts')
  return { enrollments: await enrollmentHistory(q, studentId), xpEvents: s?.n ?? 0 }
}

