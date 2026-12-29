// Customize Display, the simple way (modeled on OASIS): type the day's content, press Save. Saving updates the
// projector for each chosen class and nothing else: no template, pacing entry, published Bell Work snapshot or
// submission changes. Fields the teacher does not see (course, week, lesson numbering, curriculum key, opening mode,
// CFU link) are kept from the class's current display, so a hand edit never breaks the class's pacing link.
// Opening a written Bell Work session is a separate, explicit step (publishLesson), with bell time shown first.
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { lessonInput, type LessonInput } from './lesson-model.ts'
import { saveDisplay, publishDisplay } from './lessons.ts'
import { openingModeOf, isWritten } from '../curriculum/opening.ts'

const t = z.string().max(6000).default('')
export const QUICK_FIELDS = ['title', 'objectives', 'successCriteria', 'opening', 'agenda', 'assessments', 'announcements', 'resources', 'standards'] as const
export const quickInput = z.object({
  title: z.string().trim().min(1, 'Enter a lesson title').max(300),
  objectives: t, successCriteria: t, opening: t, agenda: t, assessments: t, announcements: t, resources: t, standards: t,
}).strict()

type Body = LessonInput['body']
/** The one "Opening activity / Bell Work" box maps onto whichever field the projector shows for this opening:
 *  the written question, the Typing.com reminder (6th grade) or the other-activity text. */
export function openingText(b: Body) {
  const m = openingModeOf(b)
  return isWritten(m) ? b.bellWork : m === 'typing' ? b.typingReminder : m === 'other' ? b.opening : b.bellWork || b.opening
}
function withOpening(b: Body, grade: string, text: string): Body {
  const m = b.openingMode ? openingModeOf(b) : grade === '6th' ? 'typing' : openingModeOf(b)
  if (m === 'typing') return { ...b, openingMode: 'typing', typingReminder: text }
  if (m === 'other') return { ...b, openingMode: 'other', opening: text }
  if (grade === '6th') return text.trim() ? { ...b, openingMode: 'other', opening: text } : { ...b, openingMode: 'none' }
  // 7th/8th: typed text is the Bell Work question shown on the projector (showing it opens no session).
  if (!text.trim()) return { ...b, bellWork: '', openingMode: 'none' }
  return { ...b, bellWork: text, openingMode: isWritten(m) ? m : 'written-required' }
}
/** Pure: the editor's fields for a class's current draft. */
export function quickOf(current: unknown): QuickFields | null {
  const l = lessonInput.safeParse(current)
  if (!l.success) return null
  const b = l.data.body
  return { title: l.data.title, objectives: b.objectives, successCriteria: b.successCriteria, opening: openingText(b), agenda: b.agenda, assessments: b.assessments, announcements: b.announcements, resources: b.resources, standards: b.standards }
}
export type QuickFields = z.infer<typeof quickInput>

/** Pure: the class's display draft with the teacher's fields laid over it (or a fresh one for an empty class). */
export function mergeQuick(current: unknown, grade: string, f: QuickFields): LessonInput {
  const base = lessonInput.safeParse(current)
  const l: LessonInput = base.success && base.data.grade === grade ? base.data : lessonInput.parse({
    grade, course: 'Computer Science', week: 1, lessonNumber: 1, instructionalDay: 1, title: f.title,
    body: { openingMode: grade === '6th' ? 'typing' : undefined },
  })
  const { title, opening, ...rest } = f
  return lessonInput.parse({ ...l, title, body: withOpening({ ...l.body, ...rest }, grade, opening) })
}

export type QuickTarget = { classroomId: string; version: number }
/** Save + show on the projector for each class (one transaction; every class is version-checked). */
export async function saveQuickDisplay(q: Queryable, user: SessionUser, targets: QuickTarget[], raw: unknown) {
  if (!['teacher', 'admin'].includes(user.role)) throw Error('Staff authorization required')
  if (!Array.isArray(targets) || !targets.length || targets.length > 40) throw Error('Choose at least one class')
  const f = quickInput.parse(raw), out: { classroomId: string; name: string; version: number }[] = []
  // Displays are held in class ID order, as everywhere else; the answer keeps the order the teacher chose.
  for (const { classroomId, version } of [...targets].sort((a, b) => (a.classroomId < b.classroomId ? -1 : a.classroomId > b.classroomId ? 1 : 0))) {
    const cls = await assertClassroom(q, user, classroomId)
    const [cur] = await q.query('select draft, version from classroom_lessons where classroom_id=$1', [classroomId])
    if ((cur?.version ?? 0) !== version) throw Error(`${cls.name}'s display changed on another device. Reload before saving.`)
    const saved = await saveDisplay(q, user, classroomId, 'manual', mergeQuick(cur?.draft, String(cls.campaign_grade), f), null, version)
    await publishDisplay(q, user, classroomId, saved.version)
    out.push({ classroomId, name: String(cls.name), version: saved.version + 1 })
  }
  return out.sort((a, b) => targets.findIndex(t => t.classroomId === a.classroomId) - targets.findIndex(t => t.classroomId === b.classroomId))
}

/** Make the saved display open as required written Bell Work (only when the teacher asks to open a session). */
export async function markWritten(q: Queryable, user: SessionUser, classroomId: string, version: number) {
  const cls = await assertClassroom(q, user, classroomId)
  if (cls.campaign_grade === '6th') throw Error('6th grade opens with Typing.com; there is no written Bell Work.')
  const [cur] = await q.query('select draft, version from classroom_lessons where classroom_id=$1', [classroomId])
  if (!cur || cur.version !== version) throw Error(`${cls.name}'s display changed. Reload first.`)
  const l = lessonInput.parse(cur.draft), question = l.body.bellWork.trim() || openingText(l.body).trim()
  if (!question) throw Error('Type a Bell Work question first.')
  if (isWritten(openingModeOf(l.body)) && l.body.bellWork.trim()) return { version }
  const saved = await saveDisplay(q, user, classroomId, 'manual', { ...l, body: { ...l.body, bellWork: question, openingMode: 'written-required' } }, null, version)
  return { version: saved.version }
}
