// Timers workspace (daily toolbar): Classroom Timer and Projector tabs around the existing Mission Timer.
// The timer lives on the server, per class period, so leaving this page never resets it.
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { timerReady } from '@/lib/classroom/timer'
import { MissionTimer } from '@/components/mission-timer'
import { WorkspaceTabs, ClassBar, WorkspaceHead } from '../workspace-ui'
import '@/components/mission-timer.css'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Timers' }
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; tab?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const classes = await staffClassrooms(db, user), cls = await pickClass(classes, sp.c)
  if (!cls) return <p>No authorized classroom.</p>
  const tab = sp.tab === 'projector' ? 'projector' : 'timer'
  const at = (t: string, c = String(cls.id)) => `/teacher/timer?c=${c}${t === 'timer' ? '' : '&tab=' + t}`
  const projector = `/display/timer?c=${cls.id}`
  return <div className="stack ws">
    <WorkspaceHead kicker="Timers" title="Mission Timer"><Link className="btn" href={projector} target="_blank">Open full-screen projector timer ↗</Link></WorkspaceHead>
    <ClassBar classes={classes as never} current={String(cls.id)} href={c => at(tab, c)} />
    <WorkspaceTabs label="Timers" current={tab} tabs={[['timer', 'Classroom Timer', at('timer')], ['projector', 'Projector', at('projector')]]} />
    {!(await timerReady(db)) ? <p className="notice warn">Mission Timer unavailable · migration 012_mission_timer.sql requires approval and application.</p>
      : tab === 'timer' ? <section className="panel"><MissionTimer classroomId={String(cls.id)} mode="control" /></section>
      : <section className="panel stack">
          <h2>Show the timer to the class</h2>
          <p>Open the projector timer on the classroom display. It shows {cls.name}’s timer and follows every start, pause, resume, extension and reset you make here or in Today’s Classroom.</p>
          <div className="row"><Link className="btn primary" href={projector} target="_blank">Open full-screen projector timer ↗</Link></div>
          <p className="small muted">The timer is stored on the server for each class period, so it keeps running when you switch pages or devices. The optional end-of-timer chime plays only on the projector. Timers never change Bell Work deadlines.</p>
        </section>}
  </div>
}
