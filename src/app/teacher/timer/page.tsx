import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { timerReady } from '@/lib/classroom/timer'
import { MissionTimer } from '@/components/mission-timer'
import '@/components/mission-timer.css'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mission Timer' }
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireStaff(), db = await getDb()
  const classes = await staffClassrooms(db, user), cls = await pickClass(classes, (await searchParams).c)
  if (!cls) return <p>No authorized classroom.</p>
  return <div className="stack">
    <header><div className="kicker">Classroom display tools</div><h1>Mission Timer</h1>
      <p className="muted">One timer per class period, stored on the server so it survives a refresh and stays in step with the projector. It is separate from Bell Work and never changes a Bell Work deadline.</p>
      <div className="row wrap">{classes.map(c => <Link key={c.id} className={`btn${c.id === cls.id ? ' primary' : ' ghost'}`} href={`/teacher/timer?c=${c.id}`}>{c.name}</Link>)}
        <Link className="btn" href={`/display/timer?c=${cls.id}`} target="_blank">Open projector view</Link></div></header>
    {(await timerReady(db)) ? <section className="panel"><MissionTimer classroomId={cls.id} mode="control" /></section>
      : <p className="notice warn">Mission Timer unavailable · migration 012_mission_timer.sql requires approval and application.</p>}
  </div>
}
