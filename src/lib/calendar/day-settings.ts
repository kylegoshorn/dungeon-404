// Reading the Academic Calendar's day settings (migrations 101 and 103), without any of the services that act on them.
import type { Queryable } from '../db.ts'
import { exceptionFor, isClosure, scopeKey, type CalendarException } from './academic-model.ts'

export async function scopesReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.academic_day_overrides') is not null as ok`)
  return Boolean(r?.ok)
}

/** Every live setting of one teacher (optionally of one day), sorted by date and scope. */
export async function liveExceptions(q: Queryable, ownerId: string, day: string | null = null): Promise<CalendarException[]> {
  const rows = await q.query<{ day: string; kind: string; label: string; custom_type: string | null; grade: string | null; classroom_id: string | null }>(
    `select day::text, kind, label, custom_type, null::text as grade, null::text as classroom_id from academic_calendar_exceptions where owner_id = $1 and removed_at is null and ($2::date is null or day = $2::date)
     ${await scopesReady(q) ? 'union all select day::text, kind, label, custom_type, grade, classroom_id::text from academic_day_overrides where owner_id = $1 and removed_at is null and ($2::date is null or day = $2::date)' : ''}`, [ownerId, day])
  return rows.map((r): CalendarException => ({ day: r.day, kind: r.kind as CalendarException['kind'], label: r.label, customType: r.custom_type, ...(r.classroom_id ? { classroomId: r.classroom_id } : r.grade ? { grade: r.grade } : {}) }))
    .sort((a, b) => a.day.localeCompare(b.day) || scopeKey(a).localeCompare(scopeKey(b)))
}

/** The classes the calendar closes on one day. Classes without bell times (6th grade) have no other record of a closed day. */
export async function closedClasses(q: Queryable, classes: { id: string; campaign_grade: string; teacher_id: string }[], day: string): Promise<Set<string>> {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.academic_calendar_exceptions') is not null as ok`), out = new Set<string>()
  if (!r?.ok) return out
  for (const owner of new Set(classes.map(c => String(c.teacher_id)))) {
    const list = await liveExceptions(q, owner, day)
    for (const c of classes) if (String(c.teacher_id) === owner) { const e = exceptionFor(list, day, c.campaign_grade, String(c.id)); if (e && isClosure(e.kind)) out.add(String(c.id)) }
  }
  return out
}
