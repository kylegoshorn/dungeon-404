import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { academicCalendar } from '@/lib/calendar/academic'
import { AcademicCalendar } from './client'
import './calendar.css'

export const metadata = { title: 'Academic Calendar' }
export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  const user = await requireStaff()
  const data = await academicCalendar(await getDb(), user)
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">My Classes · Calendar</div><h1>Academic Calendar</h1></div>
        <p className="muted ac-intro">School runs Monday to Friday, with a late start on Wednesday. Change only the days that are different. Lessons are planned on the <Link href="/teacher/curriculum/calendar">Curriculum Pacing Calendar</Link>.</p></div>
      {!data
        ? <p className="notice warn">The academic calendar needs database migration 101 (pending review). Until then, days off are edited in <Link href="/teacher/curriculum/quarter-setup">Quarter calendar</Link> and bell schedules in <Link href="/teacher/bell-work">Bell Work</Link>.</p>
        : <AcademicCalendar data={JSON.parse(JSON.stringify(data))} />}
    </div>
  )
}
