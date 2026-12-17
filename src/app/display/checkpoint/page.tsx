import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { ProjectorBoards } from './boards'
import './checkpoint.css'

export const metadata = { title: 'Live Checkpoint · Projector' }
export const dynamic = 'force-dynamic'

// Projector: anonymous public board only (no names, no IDs, no teaching points). Polls /api/checkpoint?c=.
export default async function CheckpointDisplay({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireStaff()
  const { c } = await searchParams
  const db = await getDb()
  const cls = await pickClass(await staffClassrooms(db, user), c)
  if (!cls) return <p>No classes.</p>
  return (
    <main className="cfu-projector">
      <header className="row cfu-projector-head"><div><small>DUNGEON 404 · THE CLASSROOM CRAWL</small><h1>LIVE CHECKPOINT</h1></div><span className="spacer" /><span className="chip">{String(cls.name)}</span></header>
      <ProjectorBoards classroomId={cls.id} />
    </main>
  )
}
