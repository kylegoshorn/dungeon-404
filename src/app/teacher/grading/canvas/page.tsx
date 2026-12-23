import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { gradingReady } from '@/lib/grading/policy'
import { CanvasExport } from './client'
import '../grading.css'

export const dynamic = 'force-dynamic'

export default async function CanvasPage({ searchParams }: { searchParams: Promise<{ season?: string; week?: string }> }) {
  const sp = await searchParams
  await requireStaff()
  const db = await getDb()
  if (!(await gradingReady(db))) return <div className="stack"><h1>Canvas Grade Export</h1><p className="notice warn">Unavailable · migrations 008–010 require approval.</p></div>
  const seasons = await db.query<{ id: string; name: string; status: string }>("select id, name, status from seasons order by (status='active') desc, created_at desc limit 12")
  return <div className="stack grading">
    <header className="page-head"><div><div className="kicker">Private teacher workspace · Step 6</div><h1>Canvas Grade Export</h1>
      <p className="muted">Download your gradebook from Canvas (Grades ▸ Export), upload it here, choose the Bell Work assignment column, preview, then download the updated CSV and import it into Canvas yourself. Dungeon 404 never connects to Canvas and never publishes grades.</p>
      <p className="muted small">Students are matched by Canvas user ID (set in the roster import) and cross-checked against the SIS User ID. Names are never used. Only grades approved in the <Link href="/teacher/grading">Grading Center</Link> are written; every other column stays exactly as it was.</p></div></header>
    <CanvasExport seasons={seasons} initial={{ season: seasons.find(s => s.id === sp.season)?.id, week: /^[1-9]$/.test(sp.week ?? '') ? sp.week : undefined }} />
  </div>
}
