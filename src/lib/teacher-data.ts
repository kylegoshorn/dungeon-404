import 'server-only'
import { cookies } from 'next/headers'
import type { Queryable, Row } from './db'
export { SEAT_LAYOUT, staffClassrooms, assertClassroom, assertStudents, assertGrade, assertObjective, assertEvent } from './access'

export async function rosterFor(q: Queryable, classroomId: string) {
  return q.query<Row>(`select s.user_id, s.real_name, s.crawler_name, s.xp, s.level, s.copper_key, s.jade_key, s.crystal_key, s.race_id, s.class_id, s.palette, s.equipped,
      r.data->>'art' as race_art, s.prefs->>'avatarAppearance' as appearance, r.name as race_name, k.name as class_name,
      (select count(*)::int from loot_boxes b where b.student_id = s.user_id and b.opened_at is null) as unopened,
      (select coalesce(sum(delta), 0)::int from xp_events x where x.student_id = s.user_id and x.created_at > now() - interval '1 day' and x.undone_at is null and x.reverses_id is null) as xp_today
    from students s join app_users u on u.id = s.user_id and u.active
    left join content r on r.id = s.race_id left join content k on k.id = s.class_id
    where s.classroom_id = $1 order by s.real_name`, [classroomId])
}

export async function pickClass(classes: Row[], wanted?: string | null): Promise<(Row & { id: string }) | null> {
  const remembered = (await cookies()).get('d404_class')?.value
  return (classes.find(c => c.id === wanted) ?? classes.find(c => c.id === remembered) ?? classes[0] ?? null) as (Row & { id: string }) | null
}
