// Sprint 18 · Teacher-reviewed connections from a curriculum item to existing resources: CFU lessons already in
// the CFU bank (by reference — the bank is never copied), projects, quizzes, Boss assessments, Canvas or Code.org
// pages and slides (by https link the teacher pastes). Nothing is linked automatically and no ID is invented.
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { audit } from '../game/engine.ts'
import { staffOnly } from './import.ts'

export const LINK_KINDS = ['cfu', 'project', 'mini-challenge', 'quiz', 'boss', 'canvas', 'code-org', 'slides', 'resource'] as const
export const LINK_LABEL: Record<(typeof LINK_KINDS)[number], string> = {
  cfu: 'CFU lesson', project: 'Project', 'mini-challenge': 'Mini-challenge', quiz: 'Quiz', boss: 'Boss assessment',
  canvas: 'Canvas', 'code-org': 'Code.org', slides: 'Slides', resource: 'Resource',
}
const link = z.object({
  kind: z.enum(LINK_KINDS), label: z.string().trim().min(1).max(120),
  cfuLessonId: z.uuid().nullable().default(null),
  url: z.string().trim().max(500).nullable().default(null).refine(u => u == null || u === '' || /^https:\/\/[^\s<>"']+$/.test(u), 'Links must start with https://'),
}).refine(l => (l.kind === 'cfu') === Boolean(l.cfuLessonId), 'A CFU link names an existing CFU lesson; other links use a web address')
  .refine(l => l.kind === 'cfu' || Boolean(l.url), 'Paste the web address for this link')
export type LinkInput = z.input<typeof link>

export async function saveLinks(q: Queryable, user: SessionUser, itemId: string, raw: LinkInput[]) {
  staffOnly(user)
  const links = z.array(link).max(30).parse(raw)
  const [item] = await q.query('select id, grade from curriculum_items where id=$1 and owner_id=$2 for update', [itemId, user.id])
  if (!item) throw Error('Curriculum item not found')
  for (const l of links) if (l.cfuLessonId) {
    const [cfu] = await q.query('select grade from cfu_lessons where id=$1 and not archived', [l.cfuLessonId])
    if (!cfu || cfu.grade !== Number(item.grade[0])) throw Error('A CFU link must name an existing CFU lesson for the same grade')
  }
  await q.query('delete from curriculum_links where item_id=$1', [itemId])
  for (const l of links) await q.query('insert into curriculum_links(item_id, kind, cfu_lesson_id, url, label, created_by) values ($1,$2,$3,$4,$5,$6)',
    [itemId, l.kind, l.cfuLessonId, l.kind === 'cfu' ? null : l.url, l.label, user.id])
  await audit(q, user.id, 'curriculum.links', 'curriculum-item', itemId, { count: links.length })
  return { count: links.length }
}
