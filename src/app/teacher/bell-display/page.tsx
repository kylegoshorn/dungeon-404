// Bell Work & Display workspace (daily toolbar): Today's Lesson · Customize Display · Responses.
// Composes the existing paced lesson card, Lesson Library display editor and Live Bell Work page.
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { curriculumReady } from '@/lib/curriculum/import'
import { loadPlan, weekFor } from '@/lib/curriculum/pacing'
import { pacingSetup } from '@/lib/curriculum/setup'
import { schoolDate } from '@/lib/season/calendar'
import { TodayLesson } from '../pacing/today-lesson'
import { PacingOnboarding } from '../pacing-onboarding'
import { LessonsView } from '../lessons/view'
import { BellWorkView } from '../bell-work/view'
import { WorkspaceTabs, ClassBar, WorkspaceHead } from '../workspace-ui'
import '../lessons/lessons.css'
import '../curriculum/curriculum.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Bell Work & Display' }
const TABS = [['lesson', 'Today’s Lesson'], ['customize', 'Customize Display'], ['responses', 'Responses']] as const
const fmt = (d: string | null) => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'No date'

export default async function BellDisplay({ searchParams }: { searchParams: Promise<{ c?: string; tab?: string; day?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const classes = await staffClassrooms(db, user), cls = await pickClass(classes, sp.c)
  if (!cls) return <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>
  const id = String(cls.id)
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'lesson'
  const at = (t: string, c = id) => `/teacher/bell-display?c=${c}${t === 'lesson' ? '' : '&tab=' + t}`
  const sixth = cls.campaign_grade === '6th'
  return <div className="stack ws">
    <WorkspaceHead kicker="Bell Work & Display" title={String(cls.name)}><Link className="btn" href={`/display/lesson?c=${id}`} target="_blank">Open projector display ↗</Link></WorkspaceHead>
    <ClassBar classes={classes as never} current={id} href={c => at(tab, c)} />
    <WorkspaceTabs label="Bell Work & Display" current={tab} tabs={TABS.map(([k, l]) => [k, l, at(k)])} />
    {tab === 'lesson' && <LessonTab user={user} classes={classes as never} cls={cls as never} sixth={sixth} />}
    {tab === 'customize' && <LessonsView searchParams={Promise.resolve({ c: id })} embedded />}
    {tab === 'responses' && (sixth
      ? <section className="panel stack"><h2>6th grade opens with Typing.com</h2><p>There is no written Bell Work for 6th grade, and Typing.com grading stays outside Dungeon 404. Attendance is still taken here.</p><BellWorkView searchParams={Promise.resolve({ c: id, day: sp.day })} embedded /></section>
      : <BellWorkView searchParams={Promise.resolve({ c: id, day: sp.day })} embedded />)}
  </div>
}

type Cls = { id: string; name: string; campaign_grade: string }
async function LessonTab({ user, classes, cls, sixth }: { user: Awaited<ReturnType<typeof requireStaff>>; classes: Cls[]; cls: Cls; sixth: boolean }) {
  const db = await getDb(), day = schoolDate(new Date()), id = String(cls.id)
  if (!(await curriculumReady(db))) return <p className="notice warn">Class pacing needs migration 011. Use Customize Display to publish today’s lesson.</p>
  const plan = await loadPlan(db, user, id, day)
  if (!plan?.plan) {
    const setup = await pacingSetup(db, user, classes)
    return setup.applied ? <section className="panel stack"><p>{cls.name} has no pacing plan yet.</p><div className="row"><Link className="btn primary" href={`/teacher/pacing?c=${id}`}>Create {cls.name}’s pacing plan</Link><Link className="btn ghost" href={`/teacher/bell-display?c=${id}&tab=customize`}>Publish a lesson by hand</Link></div></section>
      : <PacingOnboarding setup={setup} c={id} />
  }
  const rows: any[] = JSON.parse(JSON.stringify(plan.rows)), byId = new Map(rows.map(r => [r.id, r]))
  const today = plan.standing!.today.map((e: any) => byId.get(e.id)).filter(Boolean)
  const upcoming: { id: string; label: string; plannedDate: string | null; kind: string }[] = JSON.parse(JSON.stringify(plan.standing!.upcoming))
  const [display] = await db.query('select version, published_at, draft from classroom_lessons where classroom_id=$1', [id])
  const week = weekFor(plan.calendar.dates, day)
  const agenda = display?.draft?.body?.agenda as string | undefined
  return <div className="bd-grid">
    <section className="panel stack" aria-label="Today’s lesson">
      <div className="kicker">{fmt(day)}{week ? ` · Week ${week}` : ''} · suggested from {cls.name}’s pacing plan</div>
      <TodayLesson key={id + day} classroomId={id} className={String(cls.name)} day={day} today={today} standing={JSON.parse(JSON.stringify(plan.standing))} displayVersion={display?.version ?? 0} />
      {agenda && display?.published_at && <details className="more"><summary>Agenda on the display</summary><p className="et-pre">{agenda}</p></details>}
      <p className="small muted">Projector: {display?.published_at ? <strong>{display.draft?.title ?? 'published lesson'}</strong> : 'nothing published yet'}. Need a different lesson today? <Link href={`/teacher/pacing?c=${id}`}>Move or swap it in {cls.name}’s pacing plan</Link> (with preview and confirmation), or <Link href={`/teacher/bell-display?c=${id}&tab=customize`}>customize the display</Link>.</p>
    </section>
    <aside className="stack">
      {sixth && <section className="panel"><h2>Typing.com</h2><p>6th grade opens with Typing.com; the display shows the reminder. No written Bell Work.</p></section>}
      <section className="panel stack"><h2>During class</h2><div className="row"><Link className="btn" href={`/teacher/cfu?c=${id}`}>Launch Live CFU</Link><Link className="btn ghost" href={`/teacher/bell-display?c=${id}&tab=responses`}>{sixth ? 'Attendance' : 'Bell Work responses'}</Link></div></section>
      {upcoming.length > 0 && <section className="panel stack"><h2>Coming up</h2><ul className="coming-up">{upcoming.map(e => <li key={e.id}><time>{fmt(e.plannedDate)}</time><span>{e.label}{e.kind === 'project' ? ' · Project' : e.kind === 'boss' ? ' · Boss encounter' : e.kind === 'makeup' ? ' · Make-up day' : ''}</span></li>)}</ul></section>}
    </aside>
  </div>
}
