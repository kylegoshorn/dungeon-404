// Sprint 12 · Student Showcase. Nothing is published automatically: students submit, teachers approve.
// No uploads or paid storage. Links must be https on an allowlisted education/creation host and are
// only rendered to classmates after approval (with noopener/noreferrer).
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit, GameError } from '../game/engine.ts'
import { recognitionReady, assertStaff, MIGRATION_NOTICE } from './awards.ts'
import { recognitionSettings } from './hall.ts'

export const LINK_HOSTS = ['scratch.mit.edu', 'studio.code.org', 'code.org', 'replit.com', 'github.com', 'gist.github.com', 'codepen.io', 'makecode.microbit.org',
  'arcade.makecode.com', 'www.tinkercad.com', 'docs.google.com', 'drive.google.com', 'sites.google.com', 'www.canva.com', 'trinket.io', 'editor.p5js.org']
export const STATUSES = ['submitted', 'approved', 'featured', 'archived', 'removed'] as const
export type ShowcaseStatus = (typeof STATUSES)[number]
const PUBLIC: ShowcaseStatus[] = ['approved', 'featured']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Returns a normalized https URL on an allowed host, or null for blank input. Throws for anything else. */
export function safeLink(raw: unknown): string | null {
  const v = String(raw ?? '').trim()
  if (!v) return null
  let u: URL
  try { u = new URL(v) } catch { throw new GameError('That link is not a valid web address') }
  const host = u.hostname.toLowerCase()
  if (u.protocol !== 'https:' || u.username || u.password || u.port) throw new GameError('Links must start with https:// and have no login or port')
  if (!LINK_HOSTS.includes(host) && !host.endsWith('.github.io')) throw new GameError(`Links must point to an approved school site (${LINK_HOSTS.slice(0, 5).join(', ')}, …)`)
  u.hash = ''
  const s = u.toString()
  if (s.length > 300) throw new GameError('That link is too long')
  return s
}
const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

async function ready(q: Queryable) { if (!(await recognitionReady(q))) throw new GameError(MIGRATION_NOTICE) }

export type Draft = { title: string; lesson?: string; description?: string; projectUrl?: string; screenshotUrl?: string }

/** Student submission: requires the class Showcase to be on; at most 3 waiting entries per student. */
export async function submitShowcase(q: Queryable, user: SessionUser, d: Draft) {
  if (user.role !== 'student') throw new GameError('Only crawlers submit their own work', 403)
  await ready(q)
  const [s] = await q.query<Row>('select classroom_id from students where user_id=$1', [user.id])
  if (!s) throw new GameError('Crawler not found', 404)
  if (!(await recognitionSettings(q, s.classroom_id)).showcase_enabled) throw new GameError('The Showcase is closed for your class right now')
  const [{ n }] = await q.query<{ n: number }>("select count(*)::int as n from showcase_entries where student_id=$1 and status='submitted'", [user.id])
  if (n >= 3) throw new GameError('You already have 3 entries waiting for review')
  const title = clean(d.title, 80)
  if (title.length < 2) throw new GameError('Give your project a title')
  const [row] = await q.query<Row>(`insert into showcase_entries(classroom_id, student_id, title, lesson, description, project_url, screenshot_url, submitted_by)
    values ($1,$2,$3,$4,$5,$6,$7,$2) returning id`, [s.classroom_id, user.id, title, clean(d.lesson, 80), clean(d.description, 600), safeLink(d.projectUrl), safeLink(d.screenshotUrl)])
  await audit(q, user.id, 'showcase.submit', 'showcase', row.id, { title })
  return { id: row.id as string }
}

/** Teacher creates an entry for a student; it starts as a submission like any other. */
export async function teacherCreateShowcase(q: Queryable, user: SessionUser, studentId: string, d: Draft) {
  assertStaff(user); await ready(q)
  const [s] = await q.query<Row>('select classroom_id from students where user_id=$1', [studentId])
  if (!s) throw new GameError('Student not found', 404)
  await assertClassroom(q, user, s.classroom_id)
  const title = clean(d.title, 80)
  if (title.length < 2) throw new GameError('Title is too short')
  const [row] = await q.query<Row>(`insert into showcase_entries(classroom_id, student_id, title, lesson, description, project_url, screenshot_url, submitted_by)
    values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [s.classroom_id, studentId, title, clean(d.lesson, 80), clean(d.description, 600), safeLink(d.projectUrl), safeLink(d.screenshotUrl), user.id])
  await audit(q, user.id, 'showcase.create', 'showcase', row.id, { student_id: studentId, title })
  return { id: row.id as string }
}

async function load(q: Queryable, user: SessionUser, id: string) {
  assertStaff(user); await ready(q)
  if (!UUID.test(id)) throw new GameError('Invalid entry')
  const [e] = await q.query<Row>('select * from showcase_entries where id=$1 for update', [id])
  if (!e) throw new GameError('Entry not found', 404)
  await assertClassroom(q, user, e.classroom_id)
  return e
}

export async function moderateShowcase(q: Queryable, user: SessionUser, id: string, status: ShowcaseStatus, feedback?: string) {
  if (!STATUSES.includes(status)) throw new GameError('Invalid status')
  const e = await load(q, user, id)
  const fb = feedback === undefined ? e.teacher_feedback : clean(feedback, 400)
  await q.query('update showcase_entries set status=$2, teacher_feedback=$3, reviewed_by=$4, reviewed_at=now(), updated_at=now() where id=$1', [id, status, fb, user.id])
  await audit(q, user.id, 'showcase.moderate', 'showcase', id, { from: e.status, to: status })
  if (PUBLIC.includes(status) && !PUBLIC.includes(e.status)) {
    await q.query(`insert into announcements(student_id, classroom_id, kind, headline, body, expression, payload) values ($1,$2,'showcase','EXHIBIT APPROVED',$3,'impressed',$4::jsonb)`,
      [e.student_id, e.classroom_id, `Your project "${e.title}" passed review and is now in the class Showcase.${status === 'featured' ? ' It is featured in the Hall of Legends.' : ''}`.slice(0, 600), JSON.stringify({ showcaseId: id })])
  }
  return { ok: true }
}

export async function editShowcase(q: Queryable, user: SessionUser, id: string, d: Partial<Draft> & { feedback?: string }) {
  const e = await load(q, user, id)
  const next = {
    title: d.title !== undefined ? clean(d.title, 80) : e.title,
    lesson: d.lesson !== undefined ? clean(d.lesson, 80) : e.lesson,
    description: d.description !== undefined ? clean(d.description, 600) : e.description,
    project_url: d.projectUrl !== undefined ? safeLink(d.projectUrl) : e.project_url,
    screenshot_url: d.screenshotUrl !== undefined ? safeLink(d.screenshotUrl) : e.screenshot_url,
    teacher_feedback: d.feedback !== undefined ? clean(d.feedback, 400) : e.teacher_feedback,
  }
  if (next.title.length < 2) throw new GameError('Title is too short')
  await q.query(`update showcase_entries set title=$2, lesson=$3, description=$4, project_url=$5, screenshot_url=$6, teacher_feedback=$7, updated_at=now() where id=$1`,
    [id, next.title, next.lesson, next.description, next.project_url, next.screenshot_url, next.teacher_feedback])
  await audit(q, user.id, 'showcase.edit', 'showcase', id, { fields: Object.keys(d) })
  return { ok: true }
}

/** Classmates' view: approved/featured only, gamer tags only, only within the viewer's own classroom. */
export async function publicShowcase(q: Queryable, classroomId: string) {
  if (!(await recognitionReady(q))) return { ready: false, enabled: false, entries: [] as Row[] }
  const enabled = (await recognitionSettings(q, classroomId)).showcase_enabled
  if (!enabled) return { ready: true, enabled, entries: [] as Row[] }
  const entries = await q.query<Row>(`select e.id, s.crawler_name as tag, e.title, e.lesson, e.description, e.project_url, e.screenshot_url, e.teacher_feedback, e.status = 'featured' as featured, c.grade
    from showcase_entries e join students s on s.user_id=e.student_id join classrooms c on c.id=e.classroom_id
    where e.classroom_id=$1 and e.status in ('approved','featured') order by (e.status='featured') desc, e.updated_at desc limit 60`, [classroomId])
  return { ready: true, enabled, entries }
}

export async function myShowcase(q: Queryable, studentId: string) {
  if (!(await recognitionReady(q))) return []
  return q.query<Row>(`select id, title, lesson, status, teacher_feedback, created_at from showcase_entries where student_id=$1 and status <> 'removed' order by created_at desc limit 20`, [studentId])
}

export async function teacherShowcase(q: Queryable, user: SessionUser, classroomId: string) {
  assertStaff(user)
  await assertClassroom(q, user, classroomId)
  if (!(await recognitionReady(q))) return null
  return q.query<Row>(`select e.*, s.crawler_name, s.real_name from showcase_entries e join students s on s.user_id=e.student_id
    where e.classroom_id=$1 order by case e.status when 'submitted' then 0 when 'featured' then 1 when 'approved' then 2 when 'archived' then 3 else 4 end, e.updated_at desc limit 200`, [classroomId])
}
