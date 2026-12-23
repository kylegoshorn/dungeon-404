// Today's lesson as a signed-in student sees it: the published, public fields only, for their own class, today only.
// The Bell Work question is left out: the Bell Work card shows it once it opens.
import type { Queryable } from '../db.ts'
import { schoolDate } from '../bell-work/schedule.ts'
import { lessonsReady } from './lessons.ts'

const lines = (v: unknown) => String(v ?? '').split(/\n+/).map(l => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean)
export type TodaysLesson = { title: string; sections: { title: string; lines: string[]; numbered: boolean }[] }

export async function todaysLesson(q: Queryable, studentId: string, now = new Date()): Promise<TodaysLesson | null> {
  if (!await lessonsReady(q)) return null
  const [r] = await q.query<{ published: Record<string, unknown> }>(`select l.published from classroom_lessons l join students s on s.classroom_id = l.classroom_id
    where s.user_id = $1 and l.published is not null and l.published_at >= ($2::date::timestamp at time zone 'America/Indiana/Indianapolis')`, [studentId, schoolDate(now)])
  if (!r) return null
  const p = r.published
  const sections = [['Learning goal', p.objectives], ['Plan', p.agenda], ['Success looks like', p.successCriteria], ['Turn in', String(p.turnIn ?? '').trim() ? p.turnIn : p.assessments], ['Announcements', p.announcements]]
    .map(([title, v]) => { const l = lines(v), numbered = l.length > 1 && l.every(x => /^\d+[.)]\s/.test(x)); return { title: String(title), lines: numbered ? l.map(x => x.replace(/^\d+[.)]\s+/, '')) : l, numbered } }).filter(x => x.lines.length)
  return { title: String(p.title ?? '').trim() || 'Today’s lesson', sections }
}
