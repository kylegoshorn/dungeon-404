import Link from 'next/link'
import { cookies } from 'next/headers'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { SCOPE_COOKIES } from '@/lib/scope'
import { curriculumReady } from '@/lib/curriculum/import'
import { pacingCalendar } from '@/lib/curriculum/pacing-calendar'
import { PacingCalendar } from './client'
import { QuarterPick } from './quarter-pick'
import './pacing-calendar.css'

export const metadata = { title: 'Curriculum Pacing Calendar' }
export const dynamic = 'force-dynamic'

export default async function PacingCalendarPage({ searchParams }: { searchParams: Promise<{ g?: string; grade?: string; q?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await curriculumReady(db))) return <div className="stack"><h1>Curriculum Pacing Calendar</h1><p className="notice warn">Import your pacing guide first. <Link href="/teacher/curriculum">Pacing Guide</Link></p></div>
  const data = await pacingCalendar(db, user, { grade: sp.g ?? sp.grade ?? (await cookies()).get(SCOPE_COOKIES.grade)?.value, quarterId: sp.q }), { board, quarter, grade } = data
  return (
    <div className={`stack pp g${grade.slice(0, 1)}`}>
      <div className="page-head"><div><div className="kicker">Curriculum &amp; Pacing</div><h1>Curriculum Pacing Calendar</h1></div>
        <nav className="pp-pick" aria-label="Grade and quarter">
          <div className="pp-seg">{data.grades.map(g => <Link key={g} href={`/teacher/curriculum/calendar?g=${g}${quarter ? `&q=${quarter.id}` : ''}`} aria-current={g === grade ? 'page' : undefined}>{g}</Link>)}</div>
          {data.quarters.length > 0 && <QuarterPick grade={grade} value={quarter?.id ?? ''} quarters={data.quarters.map(x => ({ id: x.id, group: x.yearName ?? 'Not placed in a school year yet', label: x.number ? `Quarter ${x.number} · ${x.name}` : x.name }))} />}
        </nav></div>
      {!data.ready && board && <p className="notice warn">Moving lessons here needs database migration 104 (pending review). Until then, use <Link href="/teacher/curriculum/dashboard">Pacing Dashboard</Link>.</p>}
      {!quarter ? <p className="notice">There is no quarter with lessons yet. <Link href="/teacher/curriculum">Import your pacing guide</Link> first.</p>
        : !board ? <p className="notice">{quarter.name} has no {grade} grade lesson plan yet. Create it in the <Link href="/teacher/curriculum/dashboard">Pacing Dashboard</Link>.</p>
          : <PacingCalendar key={`${grade}-${quarter.id}`} board={JSON.parse(JSON.stringify(board))} grade={grade} quarter={quarter} today={data.today} />}
    </div>
  )
}
