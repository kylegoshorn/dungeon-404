// Timers (daily toolbar): the server-backed Mission Timer for one class period, and nothing else on the page.
// Duration or "end at" a school-clock time; one projector link. Leaving the page never resets the timer.
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, teacherScope } from '@/lib/teacher-data'
import { timerReady } from '@/lib/classroom/timer'
import { periodLabel } from '@/lib/scope'
import { MissionTimer } from '@/components/mission-timer'
import { ChooseClass } from '../workspace-ui'
import '@/components/mission-timer.css'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Timer' }
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const scope = await teacherScope(await staffClassrooms(db, user), sp)
  if (!scope) return <p>No authorized classroom.</p>
  if (!scope.cls) return <ChooseClass what="The timer" classes={scope.gradeClasses} href={id => `/teacher/timer?c=${id}`} />
  if (!(await timerReady(db))) return <p className="notice warn">Mission Timer unavailable · migration 012_mission_timer.sql requires approval and application.</p>
  return <div className="ws ws-timer">
    <h1 className="sr-only">Timer · {scope.cls.grade} {periodLabel(scope.cls)}</h1>
    <MissionTimer classroomId={scope.cls.id} mode="control" projectorHref={`/display/timer?c=${scope.cls.id}`} />
  </div>
}
