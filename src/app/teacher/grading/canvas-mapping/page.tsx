import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { gradingReady } from '@/lib/grading/policy'
import { weeklyLedger } from '@/lib/grading/ledger'
import { exportName } from '@/lib/identity'
import type { DungeonStudent } from '@/lib/grading/canvas-local'
import { CanvasMapping } from './client'

export const dynamic = 'force-dynamic'

/**
 * Local-only Canvas mapping. The server sends ONLY minimized data the app already stores (internal UUID,
 * first name, last initial, grade, period, and the week's completion counts). The Canvas gradebook, the
 * mapping file and Gemini's output are read in the browser and never uploaded.
 */
export default async function CanvasMappingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const head = <div className="page-head"><div><div className="kicker">Private teacher workspace · Bell Work · local only</div><h1>Canvas mapping and grade file</h1>
    <p className="muted">Canvas files and mappings stay in your browser. Your Canvas gradebook, its names and IDs, and the mapping file are never sent to Dungeon 404. Saved approvals are checked when you export. Use a school computer you control, and close the tab when done.</p></div></div>
  if (!(await gradingReady(db))) return <div className="stack">{head}<p className="notice warn">Unavailable · Bell Work grading migrations require approval.</p></div>
  const seasons = await db.query<{ id: string; name: string; status: string }>("select id, name, status from seasons order by (status='active') desc, created_at desc limit 12")
  const season = seasons.find(s => s.id === sp.season) ?? seasons.find(s => s.status === 'active') ?? seasons[0]
  const week = Number(sp.week)
  const weekOk = Number.isInteger(week) && week >= 1 && week <= 9
  let roster: DungeonStudent[] = []
  let skipped = 0
  if (season && weekOk) {
    for (const g of await weeklyLedger(db, user, { seasonId: season.id, week })) {
      if (!['7th', '8th'].includes(g.grade) || (user.isDemo && !g.isDemo)) continue
      try {
        const n = exportName({ firstName: g.firstName, lastInitial: g.lastInitial, realName: g.name, isDemo: g.isDemo })
        roster.push({ id: g.studentId, firstName: n.firstName, lastInitial: n.lastInitial, grade: g.grade, period: g.period, submitted: g.submitted, required: g.required, excused: g.excused, missing: g.missing })
      } catch { skipped++ }
    }
    roster = roster.sort((a, b) => a.grade.localeCompare(b.grade) || Number(a.period) - Number(b.period) || a.firstName.localeCompare(b.firstName))
  }
  return <div className="stack">
    {head}
    <form method="get" className="panel row" style={{ gap: '.8rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
      <label>Season <select name="season" defaultValue={season?.id}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Instructional week <input name="week" type="number" min={1} max={9} defaultValue={weekOk ? week : ''} required style={{ width: '5rem' }} /></label>
      <button className="btn" type="submit">Load week</button>
      <Link className="btn ghost" href="/teacher/grading">◂ Earlier Grading Records</Link>
    </form>
    {skipped > 0 && <p className="notice warn">{skipped} student(s) have no first name and last initial on file and are left out. Add them in Student Management first.</p>}
    {weekOk && season ? <CanvasMapping roster={roster} week={week} seasonId={season.id} /> : <p className="notice">Choose the instructional week you are grading.</p>}
  </div>
}
