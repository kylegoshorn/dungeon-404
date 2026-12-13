import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig, activeSeasonId } from '@/lib/game/engine'
import { helpRoster } from '@/lib/game/help'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { ClassTabs } from '@/components/teacher/nav'
import { HelpTracker } from './tracker'

export const metadata = { title: 'Project Assistance' }

export default async function HelpPage({ searchParams }: { searchParams: Promise<{ c?: string; p?: string }> }) {
  const user = await requireStaff()
  const { c, p } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = pickClass(classes, c)
  if (!cls) return <p>No classes.</p>
  const cfg = await getConfig(db)
  const season = await activeSeasonId(db)
  const projects = season ? await db.query<{ id: string; title: string; floor_number: number }>(`select id, title, floor_number from objectives where season_id = $1 and grade = $2 and category = 'Project' order by floor_number desc`, [season, cls.campaign_grade]) : []
  const project = projects.find(x => x.id === p) ?? projects[0]
  const roster = project ? await helpRoster(db, cls.id, project.id) : []
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Private teacher tool</div><h1>Project Assistance Tracker</h1></div>
        <p className="muted" style={{ maxWidth: 520 }}>{cfg.freeHelps} free help requests per project, then −{cfg.deductionPerExtraHelp} point each. Students never see other students’ counts; this data is not shown on the projector or used in the game.</p></div>
      <ClassTabs classes={classes as never} current={cls.id} base="/teacher/help" />
      {!project ? <p className="notice">No projects in this campaign yet. Add one on the Objectives page.</p> :
        <HelpTracker key={`${cls.id}:${project.id}`} classroomId={cls.id} projects={projects} projectId={project.id} roster={roster} freeHelps={cfg.freeHelps} />}
    </div>
  )
}
