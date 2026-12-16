import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { Deck } from './deck'
import { AddStudent } from '@/components/teacher/add-student'

type View = 'Command Deck' | 'Class Rosters' | 'Recent Activity'

export async function ClassroomDeck({ searchParams,view,embedded=false }: { searchParams: Promise<{ c?: string }>; view:View; embedded?: boolean }) {
  const user = await requireStaff()
  const { c } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, c)
  if (!cls) return <div className="panel"><h1>No classes yet</h1><p className="muted">Ask an administrator to create a classroom.</p></div>
  const [cfg, roster, recent, [season]] = await Promise.all([
    getConfig(db),
    rosterFor(db, cls.id),
    db.query(`select x.id::text, x.delta, x.reason, x.created_at, x.undone_at, x.reverses_id::text, x.request_id, s.crawler_name, s.real_name
      from xp_events x join students s on s.user_id = x.student_id where s.classroom_id = $1 and x.category <> 'seed' order by x.created_at desc limit 25`, [cls.id]),
    db.query(`select name from seasons where status = 'active'`),
  ])
  const totalXp = roster.reduce((a, r) => a + (r.xp as number), 0)
  return (
    <div className="stack">
      <div className="page-head">
        <div><div className="kicker">{season?.name ?? 'No active season'}</div>{embedded ? <h2>{cls.name as string}</h2> : <h1>{view}</h1>}</div>
        <div className="row"><span className="chip">{roster.length} crawlers</span><span className="chip">Avg level {(roster.reduce((a, r) => a + (r.level as number), 0) / Math.max(1, roster.length)).toFixed(1)}</span><span className="chip">{totalXp.toLocaleString()} class XP</span></div>
      </div>
      <Deck view={view} key={cls.id as string} classroomId={cls.id as string} roster={roster as never} recent={recent as never}
        quick={cfg.quickXp} bulk={cfg.bulkXp} maxCustom={cfg.maxCustomXp} reasons={cfg.xpReasons} />
      {view==='Command Deck' && !embedded && <AddStudent classroomId={cls.id as string} />}
    </div>
  )
}
