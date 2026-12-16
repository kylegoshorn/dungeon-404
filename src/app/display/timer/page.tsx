import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { MissionTimer } from '@/components/mission-timer'
import { FullscreenButton } from './fullscreen'
import '@/components/mission-timer.css'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mission Timer · Projector' }
// Projector: the countdown, an optional label and H.A.L.L. Nothing private (no names, no notes, no student data).
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; clean?: string }> }) {
  const user = await requireStaff(), db = await getDb()
  const sp = await searchParams
  const cls = await pickClass(await staffClassrooms(db, user), sp.c)
  if (!cls) return <p>No authorized classroom.</p>
  return <main className="display timer-projector" style={sp.clean === "1" ? {gridTemplateColumns:"1fr",gridTemplateRows:"1fr"} : undefined}>{sp.clean !== "1" && <nav className="row"><strong>{cls.name}</strong><span className="spacer" /><FullscreenButton /></nav>}
    <MissionTimer classroomId={cls.id} mode="projector" /></main>
}
