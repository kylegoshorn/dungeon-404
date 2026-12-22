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
        <p className="muted" style={{ maxWidth: 680 }}>Mark days with no school and days with a different bell schedule. Weekends are never instructional. When a school day is cancelled, its lesson moves to the next instructional day; you see every move before you save. Past days, completed lessons and Bell Work history never change. Times follow the school clock (Indianapolis).</p></div>
      {!data
        ? <p className="notice warn">The academic calendar needs database migration 101 (pending review). Until then, days off are edited in <Link href="/teacher/curriculum/quarter-setup">Quarter calendar</Link> and bell schedules in <Link href="/teacher/bell-work">Bell Work</Link>.</p>
        : <AcademicCalendar data={JSON.parse(JSON.stringify(data))} />}
    </div>
  )
}
