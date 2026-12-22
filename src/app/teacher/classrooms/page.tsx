import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { classroomList, SIX_CLASS_TEMPLATE } from '@/lib/classroom/manage'
import { ClassroomManager } from './client'
import './classrooms.css'

export const metadata = { title: 'Classroom Management' }
export const dynamic = 'force-dynamic'

export default async function ClassroomsPage() {
  const user = await requireStaff()
  const db = await getDb()
  const classes = await classroomList(db, user)
  const [season] = await db.query<{ name: string; starts_on: string; ends_on: string }>(`select name, starts_on::text, ends_on::text from seasons where status = 'active' limit 1`)
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">My Classes · Quarter setup</div><h1>Classroom Management</h1></div>
        <p className="muted" style={{ maxWidth: 660 }}>Your class periods for the quarter. Classes in the same grade share curriculum and pacing; each class keeps its own roster, seats and codes. Archiving hides a class from daily tools and locks its registration. Nothing is ever deleted here.</p></div>
      {season && <p className="muted">Current season: <strong>{season.name}</strong> ({season.starts_on} → {season.ends_on}).</p>}
      <ClassroomManager classes={JSON.parse(JSON.stringify(classes))} template={SIX_CLASS_TEMPLATE} />
      <section className="panel stack" aria-labelledby="qt-h">
        <h2 id="qt-h">Quarterly transition</h2>
        <ol className="list cm-steps">
          <li><strong>Review and export final grades</strong>: approve the last week in <Link href="/teacher/grading">Weekly Bell Work Grading</Link>, then download the <Link href="/teacher/grading/canvas">Canvas Grade Export</Link>. Archiving keeps every grade; nothing is deleted.</li>
          <li><strong>Lock registration</strong> in every class (<Link href="/teacher/enrollment">Student Enrollment</Link> → Lock all classes now).</li>
          <li><strong>Plan the new quarter</strong> in <Link href="/teacher/quarter-setup">Quarterly Setup</Link>: name, dates and holidays, which classes continue, new classes (use the six-class template), then preview. Nothing changes until you type the confirmation.</li>
          <li><strong>Prepare classes</strong> here: archive classes that ended, create or restore the ones you teach next.</li>
          <li><strong>Rosters</strong>: open registration with a fresh code for each class on the first day, or import a roster file (optional) in <Link href="/teacher/roster-import">Roster Import</Link>.</li>
          <li><strong>Calendar and pacing</strong>: mark holidays, breaks and schedule changes in the <Link href="/teacher/calendar">Academic Calendar</Link>, then check each grade&apos;s pacing before the first day.</li>
        </ol>
      </section>
    </div>
  )
}
