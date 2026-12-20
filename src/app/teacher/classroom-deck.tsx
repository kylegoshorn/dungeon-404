import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { Deck } from './deck'
import { AddStudent } from '@/components/teacher/add-student'

type View = 'Command Deck' | 'Class Rosters' | 'Recent Activity'

/** `grade`: a whole grade's class periods in one roster (each student tagged with their period). Bulk XP that
 *  spans more than one class period asks for confirmation naming every affected period. */
export async function ClassroomDeck({ searchParams,view,embedded=false,grade,addStudent=!embedded }: { searchParams: Promise<{ c?: string; grade?: string }>; view:View; embedded?: boolean; addStudent?: boolean; grade?: { label: string; classes: { id: string; name: string; period?: string | null }[] } }) {
  const user = await requireStaff()
  const { c, grade: requestedGrade } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, c, requestedGrade)
  if (!cls) return <div className="panel"><h1>No classes yet</h1><p className="muted">Ask an administrator to create a classroom.</p></div>
  // Only classrooms this teacher is authorized for (staffClassrooms), never a free-form list.
  const allowed = new Set(classes.map(k => String(k.id)))
  const ids = grade ? grade.classes.map(k => k.id).filter(id => allowed.has(id)) : [String(cls.id)]
  const label = (id: string) => { const k = grade?.classes.find(x => x.id === id); return k ? (k.period ? `P${k.period}` : k.name) : '' }
  const [cfg, rosters, recent, [season]] = await Promise.all([
    getConfig(db),
    Promise.all(ids.map(async id => (await rosterFor(db, id)).map(r => ({ ...r, period: grade ? label(id) : "" }) as Record<string, any>))),
    db.query(`select x.id::text, x.delta, x.reason, x.created_at, x.undone_at, x.reverses_id::text, x.request_id, s.crawler_name, s.real_name,s.xp as current_xp,
      (select count(*)::int from xp_events y where y.student_id=s.user_id) as event_count,
      (select count(*)::int from xp_events y where y.student_id=s.user_id and y.undone_at is not null) as undone_count
      from xp_events x join students s on s.user_id = x.student_id where s.classroom_id = any($1::uuid[]) and x.category <> 'seed' order by x.created_at desc limit 25`, [ids]),
    db.query(`select name from seasons where status = 'active'`),
  ])
  const roster = rosters.flat()
  const totalXp = roster.reduce((a, r) => a + (r.xp as number), 0)
  return (
    <div className="stack">
      <div className="page-head">
        <div><div className="kicker">{season?.name ?? 'No active season'}</div>{embedded ? <h2>{grade ? `All ${grade.label} classes` : cls.name as string}</h2> : <h1>{view}</h1>}</div>
        <div className="row"><span className="chip">{roster.length} crawlers</span><span className="chip">Avg level {(roster.reduce((a, r) => a + (r.level as number), 0) / Math.max(1, roster.length)).toFixed(1)}</span><span className="chip">{totalXp.toLocaleString()} class XP</span></div>
      </div>
      <Deck view={view} key={ids.join()} classroomId={cls.id as string} roster={roster as never} recent={recent as never}
        quick={cfg.quickXp} bulk={cfg.bulkXp} maxCustom={cfg.maxCustomXp} reasons={cfg.xpReasons} />
      {view==='Command Deck' && addStudent && !grade && <AddStudent classroomId={cls.id as string} />}
    </div>
  )
}
