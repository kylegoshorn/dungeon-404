// School-day controls (one date, every authorized class at once): Automatic · Normal · Wednesday late start ·
// Two-hour delay · No school. Stored as the existing per-class schedule override for that date
// (classroom_schedules.config.overrides), so no migration and no new table. Automatic removes the override:
// Wednesdays then use the late-start bell and other weekdays the standard bell, with no manual step.
// Existing Bell Work sessions keep the deadlines they were opened with; this only affects sessions opened later.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit } from '../game/engine.ts'
import { defaultSchedule, scheduleInput, type Schedule } from './schedule.ts'
import { validDate } from '../season/calendar.ts'
import { DAY_KINDS, withDayKind, type DayKind } from './school-day-model.ts'
export * from './school-day-model.ts'

type Cls = { id: string; name: string; campaign_grade: string; period: string | number | null }
export async function classSchedule(q: Queryable, cls: Cls) {
  const [saved] = await q.query('select config from classroom_schedules where classroom_id=$1', [cls.id])
  return (saved?.config ?? defaultSchedule(cls.campaign_grade, cls.period ?? '')) as Schedule | null
}

/** One date, many classes, one transaction. Classes without bell times (6th grade) are reported, never invented. */
export async function setSchoolDay(q: Queryable, user: SessionUser, classroomIds: string[], day: string, kind: DayKind, expected?: {id:string;config:unknown}[]) {
  if (!['teacher', 'admin'].includes(user.role)) throw Error('Staff authorization required')
  if (!(DAY_KINDS as readonly string[]).includes(kind)) throw Error('Choose a school-day type')
  if (!validDate(day)) throw Error('Invalid date')
  if (!Array.isArray(classroomIds) || !classroomIds.length || classroomIds.length > 40) throw Error('Choose at least one class')
  const results: { classroomId: string; name: string; applied: boolean; note: string; existingSession: boolean }[] = []
  const ids=[...new Set(classroomIds)]
  if(expected&&(!Array.isArray(expected)||expected.length!==ids.length||ids.some(id=>expected.filter(x=>x.id===id).length!==1)))throw Error('Refresh the schedule before saving.')
  for(const id of [...ids].sort()){await assertClassroom(q,user,id);await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[id])}
  for (const id of ids) {
    const cls = await assertClassroom(q, user, id) as unknown as Cls
    const config = await classSchedule(q, { ...cls, id })
    if(expected&&JSON.stringify(config?scheduleInput.parse(config):null)!==JSON.stringify(expected.find(x=>x.id===id)!.config?scheduleInput.parse(expected.find(x=>x.id===id)!.config):null))throw Error('Schedule changed on another device. Refresh before saving.')
    if (!config) { results.push({ classroomId: id, name: cls.name, applied: false, note: 'No bell times (6th grade opens with Typing.com)', existingSession: false }); continue }
    const next = withDayKind(config, day, kind)
    await q.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3) on conflict(classroom_id) do update set config=excluded.config,updated_by=excluded.updated_by,updated_at=now()', [id, JSON.stringify(next), user.id])
    const [s] = await q.query('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [id, day])
    results.push({ classroomId: id, name: cls.name, applied: true, note: '', existingSession: Boolean(s) })
    await audit(q, user.id, 'bell.school-day', 'classroom', id, { day, kind, existingSession: Boolean(s) })
  }
  return results
}
