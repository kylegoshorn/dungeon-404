import Link from 'next/link'
import { campaignProjects, helpRoster } from '@/lib/game/help'
import { HelpSeats } from './help-seats'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor, SEAT_LAYOUT } from '@/lib/teacher-data'
import { Seating, type SeatInfo } from './seating'
import { bellReady } from '@/lib/bell-work/server'
import { attendanceReady } from '@/lib/bell-work/attendance'
import { schoolDate } from '@/lib/season/calendar'


export async function SeatingView({searchParams, embedded = false}:{searchParams:Promise<{ c?: string; mode?: string; p?: string }>; embedded?: boolean}) {
  const user = await requireStaff()
  const { c, mode, p } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, c)
  if (!cls) return <p>No classes.</p>
  const [cfg, roster, [chart]] = await Promise.all([getConfig(db), rosterFor(db, cls.id), db.query<{ cells: (string | null)[]; version: number }>('select cells, version from seating_charts where classroom_id = $1', [cls.id])])
  const size = SEAT_LAYOUT.rows * SEAT_LAYOUT.cols
  const valid = new Set(roster.map(r => r.user_id as string))
  const cells = chart?.cells?.length === size ? chart.cells.map(x => (x && valid.has(x) ? x : null)) : Array(size).fill(null)
  const helpMode = mode === 'help'
  const projects = helpMode ? await campaignProjects(db, cls.campaign_grade) : []
  const project = projects.find(row => row.id === p) ?? projects[0]
  const help = project ? await helpRoster(db, cls.id, project.id) : []
  // Private quick-action context for the student-tools menu: today's Bell Work, attendance and project help.
  let session: { id: string } | null = null, info: Record<string, SeatInfo> = {}, current: { id: string; title: string } | null = null
  if (!helpMode) {
    const [bell, att] = await Promise.all([bellReady(db), attendanceReady(db)])
    session = bell ? (await db.query<{ id: string }>('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [cls.id, schoolDate(new Date())]))[0] ?? null : null
    const rows = session ? await db.query(`select r.student_id, r.disposition, a.status ${att ? ', at.status as attendance' : ''} from bell_roster r
        left join bell_responses a on a.session_id=r.session_id and a.student_id=r.student_id
        ${att ? 'left join bell_attendance at on at.session_id=r.session_id and at.student_id=r.student_id' : ''} where r.session_id=$1`, [session.id]) : []
    const allProjects = await campaignProjects(db, cls.campaign_grade)
    current = allProjects.find(row => row.id === p) ?? allProjects[0] ?? null
    const helps = current ? await helpRoster(db, cls.id, current.id) : []
    for (const r of roster) info[r.user_id as string] = { bell: null, attendance: null, help: null }
    for (const r of rows) if (info[r.student_id]) info[r.student_id] = { ...info[r.student_id], bell: r.disposition !== 'required' ? r.disposition : (r.status ?? 'not yet submitted'), attendance: att ? (r.attendance ?? 'unconfirmed') : null }
    for (const h of helps) if (info[h.id]) info[h.id] = { ...info[h.id], help: { counted: h.counted, freeLeft: h.freeLeft, deduction: h.deduction, overridden: h.overridden, lastId: h.lastId } }
  }
  return (
    <div className="stack">
      {!embedded && <div className="page-head"><div><div className="kicker">Private teacher controls</div><h1>Seating Chart</h1></div></div>}
      {!embedded && <nav className="row" aria-label="Seating chart mode"><Link className="btn sm" href={`/teacher/bell-work?c=${cls.id}`}>Live Bell Work & attendance seats</Link>
        <Link className="btn sm" aria-current={!helpMode ? 'page' : undefined} href={`/teacher/seating?c=${cls.id}`}>Award XP</Link>
        <Link className="btn sm" aria-current={helpMode ? 'page' : undefined} href={`/teacher/seating?c=${cls.id}&mode=help`}>Project help</Link>
      </nav>}
      {helpMode ? project ? <HelpSeats key={`${cls.id}:${project.id}`} classroomId={cls.id}
        projects={projects} projectId={project.id} roster={help} cells={cells} layout={SEAT_LAYOUT} />
        : <p className="notice">Add a project on the Objectives page to record assistance.</p> :
      <Seating key={cls.id as string} classroomId={cls.id as string} roster={roster as never} cells={cells} version={chart?.version ?? 0}
        layout={SEAT_LAYOUT} quick={cfg.quickXp} maxCustom={cfg.maxCustomXp} reasons={cfg.xpReasons}
        info={info} sessionId={session?.id ?? null} project={current} freeHelps={cfg.freeHelps} />}
    </div>
  )
}
