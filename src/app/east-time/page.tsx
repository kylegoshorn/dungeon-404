import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { logout } from '@/app/actions/auth'
import { eastTimeReady, studentToday, longDate, formatSchoolTime, SUBJECTS, PROGRESS, ASSISTANCE } from '@/lib/east-time/core'
import { EastTimeForm } from './form'
import './east-time.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'East Time' }

export default async function EastTimeStudent() {
  const user = await requireStudent()
  const db = await getDb()
  const ready = await eastTimeReady(db)
  const today = ready ? await studentToday(db, user.id) : null
  const [cs] = await db.query('select 1 from students where user_id = $1', [user.id])
  return (
    <main className="et-main stack">
      <header className="et-head">
        <div><p className="dim">East Time</p><h1>{today ? `${today.team.first_name} ${today.team.last_initial}. · ${today.team.name}` : 'East Time'}</h1></div>
        <div className="row">
          {cs && <Link href="/crawler" className="btn sm ghost">Computer Science</Link>}
          <form action={logout}><button className="btn sm ghost">Sign out</button></form>
        </div>
      </header>
      {!ready && <p className="notice warn">East Time is not set up on this server yet.</p>}
      {ready && !today && <p className="notice">You are not on an East Time roster. Ask Mr. Goshorn if this looks wrong.</p>}
      {today && <>
        <p><strong>{longDate(today.date)}</strong> · Report due by {today.team.report_deadline}</p>
        {today.submittedAt ? <p className="notice ok">Today’s report was submitted at {formatSchoolTime(today.submittedAt)}. It is final.</p>
          : !today.instructional ? <p className="notice">There is no East Time report today.</p>
          : !today.open ? <p className="notice warn">Today’s report deadline has passed.</p>
          : <EastTimeForm subjects={SUBJECTS} progress={PROGRESS} assistance={ASSISTANCE} />}
      </>}
    </main>
  )
}
