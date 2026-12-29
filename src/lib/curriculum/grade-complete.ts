// "Mark the grade complete" for one day. Each class is marked only for the lesson it really had that day: a class that was off had
// none, and a class with its own makeup had the makeup, so the grade's lesson keeps waiting for that class.
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { staffClassrooms } from '../access.ts'
import { schoolDate } from '../season/calendar.ts'
import { closedClasses } from '../calendar/day-settings.ts'
import { dayLessons } from './day-plan.ts'
import { staffOnly } from './import.ts'
import { loadPlan, pacingOp } from './pacing.ts'

const input = z.object({ grade: z.enum(['6th', '7th', '8th']), date: z.iso.date(), versions: z.array(z.object({ id: z.uuid(), version: z.number().int().nonnegative() })).min(1).max(40) }).strict()
export async function completeGradeDay(q: Queryable, user: SessionUser, raw: unknown) {
  staffOnly(user)
  const p = input.parse(raw)
  if (p.date > schoolDate(new Date())) throw Error('Future lessons cannot be marked taught.')
  const ids = (await staffClassrooms(q, user)).filter(c => c.campaign_grade === p.grade).map(c => String(c.id)).sort()
  if (!ids.length || ids.length !== p.versions.length || ids.some(id => !p.versions.some(v => v.id === id))) throw Error('Grade classrooms changed. Refresh the page.')
  for (const id of ids) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [id])
  const plans = await Promise.all(ids.map(id => loadPlan(q, user, id, p.date)))
  if (plans.some((x, i) => !x.plan || x.plan.version !== p.versions.find(v => v.id === ids[i])?.version)) throw Error('Grade pacing changed. Refresh before completing.')
  const lessons = await dayLessons(q, ids, p.date)
  if (!lessons.length) throw Error('No lesson planned for this date.')
  const off = await closedClasses(q, plans.map(x => x.cls) as never, p.date)
  // The classes that had the grade's lesson must agree on what it was; otherwise the teacher marks each class by itself.
  const grade = ids.filter(id => !off.has(id) && !lessons.some(l => l.classroomId === id && l.makeupId)).map(id => JSON.stringify(lessons.filter(l => l.classroomId === id).map(l => l.itemId ?? l.label)))
  if (new Set(grade).size > 1) throw Error('The classes have different lessons on this day. Mark each class on the Curriculum Pacing Calendar.')
  const due = lessons.filter(l => !off.has(l.classroomId) && l.status === 'planned')
  if (!due.length) throw Error(lessons.some(l => l.status === 'planned') ? 'The remaining class was off that day. Plan its makeup on the Curriculum Pacing Calendar.' : 'Every class is already marked for this day. A class that was off or had a makeup still needs the lesson: plan it on the Curriculum Pacing Calendar.')
  const version = new Map(p.versions.map(v => [v.id, v.version]))
  for (const l of due) version.set(l.classroomId, (await pacingOp(q, user, l.classroomId, { op: 'complete', id: l.entryId, on: p.date }, { apply: true, version: version.get(l.classroomId) })).version)
  return { grade: p.grade, marked: due.map(l => ({ classroomId: l.classroomId, lesson: l.label, makeup: Boolean(l.makeupId) })) }
}
