import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { logout } from '@/app/actions/auth'
import { eastTimeReady, studentToday, longDate, formatSchoolTime, SUBJECTS, PROGRESS, ASSISTANCE } from '@/lib/east-time/core'
import { EastTimeForm } from './form'
import { StudentShell, ReportDate } from './student-shell'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'East Time' }

export default async function EastTimeStudent() {
  const user = await requireStudent()
  const db = await getDb()
  const ready = await eastTimeReady(db)
  const today = ready ? await studentToday(db, user.id) : null
  const [cs] = await db.query('select 1 from students where user_id = $1', [user.id])
  return (
    <StudentShell teamName={today?.team.name} studentName={today?today.team.first_name+' '+today.team.last_initial+'.':undefined} controls={<>
      {cs&&<Link href="/crawler" className="etg-signin">Computer Science</Link>}
      <form action={logout}><button className="etg-signin">Sign out</button></form>
    </>}>
      {!ready && <p className="notice warn">East Time is not set up on this server yet.</p>}
      {ready && !today && <p className="notice">You are not on an East Time roster. Ask Mr. Goshorn if this looks wrong.</p>}
      {today && <>
        <ReportDate date={longDate(today.date)} deadline={today.team.report_deadline}/>
        {today.submittedAt ? <p className="notice ok">Today’s report was submitted at {formatSchoolTime(today.submittedAt)}. It is final.</p>
          : !today.instructional ? <p className="notice">There is no East Time report today.</p>
          : !today.open ? <p className="notice warn">Today’s report deadline has passed.</p>
          : <EastTimeForm subjects={SUBJECTS} progress={PROGRESS} assistance={ASSISTANCE} />}
      </>}
    </StudentShell>
  )
}
