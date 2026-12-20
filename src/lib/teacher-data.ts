import 'server-only'
import { cookies } from 'next/headers'
import {getDb, type Queryable, type Row } from './db'
import {currentPeriod} from './classroom/current-period'
import { resolveClass, resolveScope, SCOPE_COOKIES } from './scope'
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

const asScope = (c: Row) => ({ id: String(c.id), name: String(c.name), grade: String(c.campaign_grade ?? c.grade ?? ''), period: c.period == null ? '' : String(c.period) })
async function remembered() {
  const jar = await cookies()
  return { cls: jar.get(SCOPE_COOKIES.cls)?.value, grade: jar.get(SCOPE_COOKIES.grade)?.value, scope: jar.get(SCOPE_COOKIES.scope)?.value }
}

/** One class for the single-class tools: `?c=`, else the remembered class within the selected grade (see lib/scope). */
export async function pickClass(classes: Row[], wanted?: string | null, grade?: string | null): Promise<(Row & { id: string }) | null> {
  const r = resolveClass(classes.map(asScope), wanted, await remembered(), grade)
  return (r ? classes.find(c => String(c.id) === r.id) ?? null : null) as (Row & { id: string }) | null
}

/** Grade-first scope for the daily workspaces: a grade, and either one class or all of that grade's classes. */
export async function teacherScope<T extends Row>(classes: T[], url: { c?: string | null; grade?: string | null }) {
  let saved=await remembered()
  if(!url.c&&!url.grade&&!saved.cls&&!saved.grade){const current=await currentPeriod(await getDb(),classes);if(current)saved={cls:String(current.id),grade:String(current.campaign_grade),scope:'class'}}
  const s = resolveScope(classes.map(asScope), url, saved)
  if (!s) return null
  const row = (id?: string) => classes.find(c => String(c.id) === id) as (T & { id: string }) | undefined
  return { ...s, row: s.cls ? row(s.cls.id) ?? null : null, gradeRows: s.gradeClasses.map(c => row(c.id)!).filter(Boolean) }
}
