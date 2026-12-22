// Cookbook "Current quarter" lesson versions, applied where a class display is built from the curriculum.
// Only display content (title, objective, Bell Work, agenda, …) lives here; private Cookbook notes never do, and every
// lesson still passes through publicLesson() before students or the projector see it.
import type { Queryable } from '../db.ts'
import { templateFor, type ItemContent } from '../curriculum/import.ts'
import { lessonInput, type LessonInput } from '../classroom/lesson-model.ts'

let ready: boolean | null = null
async function available(q: Queryable) {
  if (ready) return true
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.cookbook_quarter_lessons') is not null as ok`)
  ready = Boolean(r?.ok) || null
  return Boolean(r?.ok)
}

/** The quarter version of a curriculum lesson for the quarter this class is planned in, or null. */
export async function quarterContent(q: Queryable, itemId: string | null | undefined, classroomId: string): Promise<ItemContent | null> {
  if (!itemId || !(await available(q))) return null
  const [r] = await q.query<{ content: ItemContent }>(`select ql.content from cookbook_quarter_lessons ql join pacing_plans p on p.quarter_id=ql.quarter_id
    where p.classroom_id=$1 and ql.item_id=$2`, [classroomId, itemId])
  return r?.content ?? null
}

/** The lesson rebuilt from other display content (a Cookbook current-quarter version), keeping its identity and day label. */
export function withContent(l: LessonInput, content: ItemContent): LessonInput {
  const next = templateFor(l.grade, l.body.curriculumKey ?? '', content, l.week, l.lessonNumber)
  return lessonInput.parse({ ...l, title: next.title, body: { ...l.body, ...next.body, curriculumKey: l.body.curriculumKey, dayLabel: l.body.dayLabel } })
}
