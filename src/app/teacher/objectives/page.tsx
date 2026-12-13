import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig, activeSeasonId } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { ClassTabs } from '@/components/teacher/nav'
import { Objectives } from './objectives'

export const metadata = { title: 'Objectives' }

export default async function ObjectivesPage({ searchParams }: { searchParams: Promise<{ c?: string; o?: string }> }) {
  const user = await requireStaff()
  const { c, o } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = pickClass(classes, c)
  if (!cls) return <p>No classes.</p>
  const cfg = await getConfig(db)
  const season = await activeSeasonId(db)
  const objectives = season ? await db.query(`select o.id, o.floor_number, o.title, o.category, o.game_label, o.description, o.due_on::text as due_on, o.optional,
      (select count(*)::int from objective_progress p join students s on s.user_id = p.student_id where p.objective_id = o.id and s.classroom_id = $3 and p.status = 'complete') as done
    from objectives o where o.season_id = $1 and o.grade = $2 order by o.floor_number, o.due_on nulls last, o.created_at`, [season, cls.campaign_grade, cls.id]) : []
  const sel = objectives.find(x => x.id === o) ?? null
  const [roster, progress] = sel ? await Promise.all([rosterFor(db, cls.id), db.query<{ student_id: string; status: string }>('select student_id, status from objective_progress where objective_id = $1', [sel.id])]) : [[], []]
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">{cls.campaign_grade} grade campaign · academic terms shown with game labels</div><h1>Objectives & Verification</h1></div>
        <div className="row">{cfg.gradeCategories.map(g => <span key={g.name} className="chip">{g.name} {g.weight}% = {g.gameLabel}</span>)}</div></div>
      <ClassTabs classes={classes as never} current={cls.id} base="/teacher/objectives" />
      <p className="dim">Checkmarks are teacher verification only. Students never mark their own work complete, and grades stay in Canvas.</p>
      <Objectives key={cls.id + (sel?.id ?? '')} classroomId={cls.id} grade={cls.campaign_grade} objectives={objectives as never} selected={sel as never}
        roster={roster.map(r => ({ id: r.user_id as string, name: r.real_name as string, crawler: r.crawler_name as string }))}
        progress={Object.fromEntries(progress.map(p => [p.student_id, p.status]))} />
    </div>
  )
}
