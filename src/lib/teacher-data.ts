import 'server-only'
// Staff scoping. Teachers can only see and change their own classrooms; admins see every classroom.
// Every teacher server action calls one of the assert* helpers with ids from the request before acting.
import type { Queryable, Row } from './db'
import { j } from './db'
import type { SessionUser } from './auth'
import { GameError } from './game/engine'

export const SEAT_LAYOUT = { rows: 4, cols: 8, seats: [...Array(24).keys(), 26, 27] } // OASIS room: 26 seats, 6 floor cells

export async function staffClassrooms(q: Queryable, user: SessionUser) {
  return q.query<Row>(`select c.*, (select count(*)::int from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = c.id) as student_count
    from classrooms c where c.active and ($1 = 'admin' or c.teacher_id = $2) order by c.campaign_grade desc, c.period`, [user.role, user.id])
}

export async function assertClassroom(q: Queryable, user: SessionUser, classroomId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(classroomId)) throw new GameError('Invalid class')
  const [c] = await q.query<Row>('select * from classrooms where id = $1 and ($2 = \'admin\' or teacher_id = $3)', [classroomId, user.role, user.id])
  if (!c) throw new GameError('You do not have access to that class', 403)
  return c
}

/** Verifies every id is a student in a classroom this staff member manages. Returns the valid ids. */
export async function assertStudents(q: Queryable, user: SessionUser, studentIds: string[]) {
  const ids = [...new Set(studentIds)].filter(id => /^[0-9a-f-]{36}$/i.test(id))
  if (!ids.length || ids.length !== new Set(studentIds).size) throw new GameError('Invalid student selection')
  if (ids.length > 200) throw new GameError('Too many students at once')
  const rows = await q.query<{ user_id: string }>(`select s.user_id from students s join classrooms c on c.id = s.classroom_id
    where s.user_id = any(array(select jsonb_array_elements_text($1::jsonb))::uuid[]) and ($2 = 'admin' or c.teacher_id = $3)`, [j(ids), user.role, user.id])
  if (rows.length !== ids.length) throw new GameError('You do not have access to one or more of those students', 403)
  return ids
}

export async function assertGrade(q: Queryable, user: SessionUser, grade: string) {
  if (!['6th', '7th', '8th'].includes(grade)) throw new GameError('Invalid grade')
  if (user.role === 'admin') return
  const [ok] = await q.query('select 1 from classrooms where campaign_grade = $1 and teacher_id = $2 and active', [grade, user.id])
  if (!ok) throw new GameError('You do not teach a class in that campaign', 403)
}

export async function assertObjective(q: Queryable, user: SessionUser, objectiveId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(objectiveId)) throw new GameError('Invalid objective')
  const [o] = await q.query<Row>('select * from objectives where id = $1', [objectiveId])
  if (!o) throw new GameError('Objective not found', 404)
  await assertGrade(q, user, o.grade)
  return o
}

export async function assertEvent(q: Queryable, user: SessionUser, eventId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) throw new GameError('Invalid event')
  const [e] = await q.query<Row>(`select * from classroom_events e where id = $1 and ($2 = 'admin' or exists (select 1 from classrooms c where c.id = any(e.classroom_ids) and c.teacher_id = $3))`, [eventId, user.role, user.id])
  if (!e) throw new GameError('Event not found', 404)
  return e
}

export async function rosterFor(q: Queryable, classroomId: string) {
  return q.query<Row>(`select s.user_id, s.real_name, s.crawler_name, s.xp, s.level, s.copper_key, s.jade_key, s.crystal_key, s.race_id, s.class_id, s.palette, s.equipped,
      r.data->>'art' as race_art, r.name as race_name, k.name as class_name,
      (select count(*)::int from loot_boxes b where b.student_id = s.user_id and b.opened_at is null) as unopened,
      (select coalesce(sum(delta), 0)::int from xp_events x where x.student_id = s.user_id and x.created_at > now() - interval '1 day' and x.undone_at is null and x.reverses_id is null) as xp_today
    from students s join app_users u on u.id = s.user_id and u.active
    left join content r on r.id = s.race_id left join content k on k.id = s.class_id
    where s.classroom_id = $1 order by s.real_name`, [classroomId])
}

export function pickClass(classes: Row[], wanted?: string | null): (Row & { id: string }) | null {
  return (classes.find(c => c.id === wanted) ?? classes[0] ?? null) as (Row & { id: string }) | null
}
