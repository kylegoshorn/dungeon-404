import Link from 'next/link'
import { campaignProjects, helpRoster } from '@/lib/game/help'
import { HelpSeats } from './help-seats'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor, SEAT_LAYOUT } from '@/lib/teacher-data'
import { ClassTabs } from '@/components/teacher/nav'
import { Seating } from './seating'

export const metadata = { title: 'Seating Chart' }

export default async function SeatingPage({ searchParams }: { searchParams: Promise<{ c?: string; mode?: string; p?: string }> }) {
  const user = await requireStaff()
  const { c, mode, p } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = pickClass(classes, c)
  if (!cls) return <p>No classes.</p>
  const [cfg, roster, [chart]] = await Promise.all([getConfig(db), rosterFor(db, cls.id), db.query<{ cells: (string | null)[]; version: number }>('select cells, version from seating_charts where classroom_id = $1', [cls.id])])
  const size = SEAT_LAYOUT.rows * SEAT_LAYOUT.cols
  const valid = new Set(roster.map(r => r.user_id as string))
  const cells = chart?.cells?.length === size ? chart.cells.map(x => (x && valid.has(x) ? x : null)) : Array(size).fill(null)
  const helpMode = mode === 'help'
  const projects = helpMode ? await campaignProjects(db, cls.campaign_grade) : []
  const project = projects.find(row => row.id === p) ?? projects[0]
  const help = project ? await helpRoster(db, cls.id, project.id) : []
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Private teacher controls</div><h1>Seating Chart</h1></div></div>
      <ClassTabs classes={classes as never} current={cls.id as string} base="/teacher/seating" query={helpMode ? { mode: 'help' } : undefined} />
      <nav className="row" aria-label="Seating chart mode">
        <Link className="btn sm" aria-current={!helpMode ? 'page' : undefined} href={`/teacher/seating?c=${cls.id}`}>Award XP</Link>
        <Link className="btn sm" aria-current={helpMode ? 'page' : undefined} href={`/teacher/seating?c=${cls.id}&mode=help`}>Project help</Link>
      </nav>
      {helpMode ? project ? <HelpSeats key={`${cls.id}:${project.id}`} classroomId={cls.id}
        projects={projects} projectId={project.id} roster={help} cells={cells} layout={SEAT_LAYOUT} />
        : <p className="notice">Add a project on the Objectives page to record assistance.</p> :
      <Seating key={cls.id as string} classroomId={cls.id as string} roster={roster as never} cells={cells} version={chart?.version ?? 0}
        layout={SEAT_LAYOUT} quick={cfg.quickXp} maxCustom={cfg.maxCustomXp} reasons={cfg.xpReasons} />}
    </div>
  )
}
