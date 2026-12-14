// Shared fixtures for Bell Work grading tests (fictional data only).
import { freshDb } from './helpers.ts'
import { saveLesson, saveDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { publishWithBell, submitBell } from '../src/lib/bell-work/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

export type Db = Awaited<ReturnType<typeof freshDb>>
export const asStudent = (id: string) => ({ id, role: 'student' } as SessionUser)

export async function bellWeek(opts: { week?: number; days?: string[] } = {}) {
  const db = await freshDb()
  const week = opts.week ?? 5
  const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
  const [admin] = await db.query("select id from app_users where role='admin' limit 1")
  await db.query("update seasons set starts_on='2026-11-01',ends_on='2027-02-01' where status='active'")
  const [season] = await db.query("select id from seasons where status='active'")
  const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
  const sessions: string[] = []
  let version = 0
  for (const [i, day] of (opts.days ?? ['2026-12-14', '2026-12-15', '2026-12-16']).entries()) {
    const l = lessonInput.parse({ grade: '8th', course: 'Computing Foundations', week, lessonNumber: 10 + i, instructionalDay: i + 1, title: `Fictional lesson ${i + 1}`, body: { bellWork: `Question ${i + 1}: explain a fictional idea.`, gradingGuidance: 'PRIVATE guidance' } })
    const t = await saveLesson(db, teacher, l)
    const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, version))
    const r = await db.tx(q => publishWithBell(q, teacher, cls.id, d.version, day))
    const [{ v }] = await db.query('select version as v from classroom_lessons where classroom_id=$1', [cls.id])
    version = v
    sessions.push(r.sessionId)
  }
  const students = (await db.query('select student_id from bell_roster where session_id=$1 order by student_id', [sessions[0]])).map(r => r.student_id as string)
  return { db, cls, season: season.id as string, teacher, admin: { id: admin.id, role: 'admin' } as SessionUser, sessions, students, week }
}

/** Open a session's window around "now" for submissions. */
export async function openWindow(db: Db, sessionId: string, deadlineInFuture = true) {
  const dl = deadlineInFuture ? "now()+interval '1 hour'" : "now()-interval '1 minute'"
  await db.query(`update bell_sessions set opens_at=now()-interval '2 hours',deadline=${dl},closes_at=now()+interval '2 hours' where id=$1`, [sessionId])
  await db.query(`update bell_roster set deadline=${dl},closes_at=now()+interval '2 hours' where session_id=$1`, [sessionId])
}
/** Close a session's window (moves it into the past without touching any response). */
export async function closeWindow(db: Db, sessionId: string) {
  await db.query("update bell_sessions set opens_at=now()-interval '3 hours',deadline=now()-interval '2 hours',closes_at=now()-interval '1 hour' where id=$1", [sessionId])
  await db.query("update bell_roster set deadline=now()-interval '2 hours',closes_at=now()-interval '1 hour' where session_id=$1", [sessionId])
}
export async function submit(db: Db, sessionId: string, studentId: string, text: string, revision = 0) {
  return db.tx(q => submitBell(q, asStudent(studentId), sessionId, text, revision))
}
