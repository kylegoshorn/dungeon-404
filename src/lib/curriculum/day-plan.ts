// What a class is taught on one day: normally the lesson its plan has on that day; if this class has a makeup planned for the
// day, the makeup lesson instead. The plan's own lesson keeps its date and then waits as "still needed". Used by Morning Setup,
// the lesson display, Teach Live, Class Pacing and the calendar, so they can never disagree.
import type { Queryable } from '../db.ts'

export type DayLesson = {
  classroomId: string; entryId: string; itemId: string | null; key: string | null; label: string; version: number | null; status: string; kind: string
  /** The class makeup this lesson is taught as (only this class), and the plan lesson that waits because of it. */
  makeupId: string | null; waits: { entryId: string; label: string } | null
}
export async function makeupsReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pacing_class_makeups' and column_name = 'prepared_at') as ok`)
  return Boolean(r?.ok)
}
/** The lessons of several classes on one day, in class ID order. A class with a makeup has only that lesson. */
export async function dayLessons(q: Queryable, classIds: string[], day: string): Promise<DayLesson[]> {
  if (!classIds.length) return []
  const pick = `e.classroom_id::text as "classroomId", e.id::text as "entryId", e.item_id::text as "itemId", i.curriculum_key as key, e.label, i.version, e.status, e.kind`
  const planned = await q.query<Omit<DayLesson, 'makeupId' | 'waits'>>(`select ${pick} from pacing_entries e left join curriculum_items i on i.id = e.item_id
    where e.classroom_id = any($1::uuid[]) and e.planned_date = $2 and e.status <> 'skipped' order by e.classroom_id, e.position`, [classIds, day])
  const makeups = await makeupsReady(q) ? await q.query<Omit<DayLesson, 'waits'>>(`select ${pick}, m.id::text as "makeupId" from pacing_class_makeups m join pacing_entries e on e.id = m.entry_id left join curriculum_items i on i.id = e.item_id
    where m.classroom_id = any($1::uuid[]) and m.planned_for = $2 and (m.removed_at is null or m.prepared_at is not null) and e.status <> 'skipped' order by m.classroom_id, m.removed_at nulls first, m.created_at`, [classIds, day]) : []
  return [...new Set(classIds)].sort().flatMap(c => {
    const own = planned.filter(p => p.classroomId === c), m = makeups.find(x => x.classroomId === c)
    if (!m) return own.map(p => ({ ...p, makeupId: null, waits: null }))
    const w = own.filter(p => p.entryId !== m.entryId && p.status === 'planned' && !['flex', 'makeup', 'review'].includes(p.kind))
    return [{ ...m, waits: w.length ? { entryId: w[0].entryId, label: w.map(x => x.label).join(' and ') } : null }]
  })
}

/** The one lesson each class is taught on a day, by class. */
export const firstLessons = (list: DayLesson[]) => { const out = new Map<string, DayLesson>(); for (const l of list) if (!out.has(l.classroomId)) out.set(l.classroomId, l); return out }
/** Records that a class makeup was prepared: its lesson now counts as prepared for this class only. */
export async function recordMakeup(q: Queryable, m: DayLesson, sessionId: string | null) {
  await q.query('update pacing_entries set published_at = coalesce(published_at, now()), bell_session_id = coalesce(bell_session_id, $2), updated_at = now() where id = $1', [m.entryId, sessionId])
  await q.query('update pacing_class_makeups set prepared_at = now(), bell_session_id = $2 where id = $1', [m.makeupId, sessionId])
}
