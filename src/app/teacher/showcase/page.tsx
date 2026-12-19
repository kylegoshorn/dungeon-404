import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { teacherShowcase } from '@/lib/recognition/showcase'
import { recognitionSettings } from '@/lib/recognition/hall'
import { MIGRATION_NOTICE } from '@/lib/recognition/awards'
import { ClassSwitch } from '@/components/recognition/class-switch'
import { ShowcaseQueue } from './queue'

export const metadata = { title: 'Student Showcase' }

export default async function TeacherShowcase({ searchParams }: { searchParams: Promise<{ grade?: string; c?: string }> }) {
  const user = await requireStaff()
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, (await searchParams).c, (await searchParams).grade)
  if (!cls) return <p className="notice">No authorized classroom.</p>
  const entries = await teacherShowcase(db, user, cls.id)
  const head = <div className="page-head"><div><div className="kicker">{String(cls.name)} · Recognition</div><h1>Student Showcase</h1></div></div>
  if (!entries) return <div className="stack">{head}<p className="notice warn" role="status">{MIGRATION_NOTICE}</p></div>
  const [set, roster] = await Promise.all([recognitionSettings(db, cls.id), rosterFor(db, cls.id)])
  return (
    <div className="stack">
      {head}
      <ClassSwitch classes={classes.map(c => ({ id: c.id as string, name: c.name as string }))} current={cls.id} path="/teacher/showcase" />
      <p className="dim">Student submissions are {set.showcase_enabled ? 'open' : 'closed'} (switch in Hall of Legends). Nothing is visible to classmates until you approve it. Featured entries also appear in the Hall. Links are limited to approved https school sites; there are no uploads.</p>
      <ShowcaseQueue classroomId={cls.id} roster={roster.map(r => ({ id: r.user_id as string, name: r.real_name as string, tag: r.crawler_name as string }))}
        entries={entries.map(e => ({ id: e.id, name: e.real_name, tag: e.crawler_name, title: e.title, lesson: e.lesson, description: e.description, projectUrl: e.project_url, screenshotUrl: e.screenshot_url, feedback: e.teacher_feedback, status: e.status }))} />
    </div>
  )
}
