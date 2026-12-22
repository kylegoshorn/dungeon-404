import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { displayClass } from '@/lib/classroom/display-class'
import { MissionTimer } from '@/components/mission-timer'
import { FullscreenButton } from './fullscreen'
import '@/components/mission-timer.css'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mission Timer · Projector' }
// Projector: the countdown, an optional label and H.A.L.L. Nothing private (no names, no notes, no student data).
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; clean?: string; room?: string }> }) {
  const user = await requireStaff(), sp = await searchParams
  if(sp.room==='1'||!sp.c)return <main className="display timer-projector room-projector">{sp.clean!=='1'&&<nav className="row"><strong>Classroom Timer</strong><span className="spacer"/><FullscreenButton/></nav>}<MissionTimer roomKey={'d404.projector.v1:'+user.id+':room-timer'} mode="projector"/></main>
  const db = await getDb()
  const cls = await displayClass(db, await staffClassrooms(db, user), sp.c)
  if (!cls) return <p>No authorized classroom.</p>
  return <main className="display timer-projector" style={sp.clean === "1" ? {gridTemplateColumns:"1fr",gridTemplateRows:"1fr"} : undefined}>{sp.clean !== "1" && <nav className="row"><strong>{cls.name}</strong><span className="spacer" /><FullscreenButton /></nav>}
    <MissionTimer classroomId={cls.id} mode="projector" /></main>
}
