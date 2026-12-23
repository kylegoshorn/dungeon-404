// Bell Work & Display workspace (daily toolbar): Today's Lesson · Customize Display · Responses.
// Grade-first: with a whole grade selected, Customize Display edits every period of the grade at once (each class is
// listed and confirmed), and Responses summarizes each period. Pacing stays per class: Today's Lesson and attendance
// open one class period. The school-day control (delay / no school) applies to every authorized class at once.
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb, type Queryable } from '@/lib/db'
import { staffClassrooms, teacherScope } from '@/lib/teacher-data'
import { gradeLabel, periodLabel, type ScopeClass } from '@/lib/scope'
import { curriculumReady } from '@/lib/curriculum/import'
import { loadPlan, weekFor } from '@/lib/curriculum/pacing'
import { pacingSetup } from '@/lib/curriculum/setup'
import { schoolDate, validDate } from '@/lib/season/calendar'
import { calendarReady } from '@/lib/season/server'
import { punctualitySql } from '@/lib/bell-work/punctuality'
import { bellReady } from '@/lib/bell-work/server'
import { bellPreview, classSchedule } from '@/lib/bell-work/school-day'
import { quickOf } from '@/lib/classroom/quick-display'
import { rowLesson } from '@/lib/classroom/lesson-model'
import { TodayLesson } from '../pacing/today-lesson'
import { PacingOnboarding } from '../pacing-onboarding'
import { WorkspaceTabs, WorkspaceHead, ChooseClass, Help } from '../workspace-ui'
import { DisplayEditor, type EditorClass, type Planned } from './display-editor'
import { SchoolDay, type DayClass } from './school-day'
import { LessonEditor, type EditorPeriod } from './lesson-editor'
import { gradeDisplay } from '@/lib/curriculum/grade-display'
import { neighbors, rememberedKey } from '@/lib/curriculum/lesson-edit-model'
import { isWritten } from '@/lib/curriculum/opening'
import { cookies } from 'next/headers'
import '../lessons/lessons.css'
import '../curriculum/curriculum.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Bell Work & Display' }
const TABS = [['lesson', 'Today’s Lesson'], ['customize', 'Customize Display'], ['responses', 'Responses']] as const
const fmt = (d: string | null) => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'No date'
type Row = Record<string, any>

async function holidays(db: Queryable, grade: string) {
  if (!(await calendarReady(db))) return []
  const [c] = await db.query("select c.config from season_calendars c join seasons s on s.id=c.season_id and s.status='active' where c.grade=$1", [grade])
  return (c?.config?.holidays ?? []) as string[]
}

export default async function BellDisplay({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string; tab?: string; day?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const classes = await staffClassrooms(db, user), scope = await teacherScope(classes, sp)
  if (!scope) return <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'lesson'
  if (tab === 'responses') {
    const today = schoolDate(new Date()), day = sp.day && validDate(sp.day) ? sp.day : today
    return <div className="stack ws"><WorkspaceHead title="Bell Work" scope={gradeLabel(scope.grade)} /><div className="row wrap"><form className="row"><input type="hidden" name="grade" value={scope.grade}/><input type="hidden" name="tab" value="responses"/><label>Instructional date <input type="date" name="day" defaultValue={day}/></label><button className="btn">View date</button></form><span className="spacer"/><Link className="btn ghost" href="/teacher/display">Prepare today's Bell Work</Link><Link className="btn ghost" href={`/teacher/grading/gemini?grade=${scope.grade}`}>Weekly export</Link></div><GradeResponses db={db} targets={scope.gradeClasses} day={day} sixth={scope.grade === '6th'} /></div>
  }
  const cls = scope.all && scope.gradeClasses.length > 1 ? null : scope.cls
  const where = cls ? `c=${cls.id}` : `grade=${scope.grade}`
  const at = (t: string) => `/teacher/bell-display?${where}${t === 'lesson' ? '' : '&tab=' + t}`
  const sixth = scope.grade === '6th', today = schoolDate(new Date())
  const targets = cls ? [cls] : scope.gradeClasses
  const scopeText = cls ? `${gradeLabel(scope.grade)} · ${periodLabel(cls)}` : `All ${gradeLabel(scope.grade)} classes`
  return <div className="stack ws">
    <WorkspaceHead title="Bell Work & Display" scope={scopeText} />
    <WorkspaceTabs label="Bell Work & Display" current={tab} tabs={TABS.map(([k, l]) => [k, l, at(k)])} />
    {tab === 'lesson' && (cls
      ? <LessonTab user={user} classes={classes as never} cls={classes.find(c => String(c.id) === cls.id) as never} sixth={sixth} />
      : <GradeToday db={db} targets={targets} today={today} />)}
    {tab === 'customize' && <GradeLesson db={db} user={user} grade={scope.grade} cls={cls} day={sp.day} today={today} fallback={<Customize db={db} user={user} targets={targets} sixth={sixth} today={today} scopeText={cls ? periodLabel(cls) : `all ${gradeLabel(scope.grade)} classes`} />} />}

    {tab !== 'customize' && <SchoolDayPanel db={db} classes={classes} today={today} />}
  </div>
}

async function SchoolDayPanel({ db, classes, today }: { db: Queryable; classes: Row[]; today: string }) {
  if (!(await bellReady(db))) return null
  const rows: DayClass[] = await Promise.all(classes.map(async c => {
    const sessions = await db.query("select instructional_date::text as d from bell_sessions where classroom_id=$1 and instructional_date >= $2::date - 7", [c.id, today])
    return { id: String(c.id), label: `${gradeLabel(String(c.campaign_grade))} · ${periodLabel({ name: String(c.name), period: c.period == null ? '' : String(c.period) })}`, config: JSON.parse(JSON.stringify(await classSchedule(db, c as never))), holidays: await holidays(db, String(c.campaign_grade)), sessions: sessions.map(s => String(s.d).slice(0, 10)) }
  }))
  return <SchoolDay classes={rows} today={today} />
}

async function Customize({ db, user, targets, sixth, today, scopeText }: { db: Queryable; user: Awaited<ReturnType<typeof requireStaff>>; targets: ScopeClass[]; sixth: boolean; today: string; scopeText: string }) {
  const bells = await bellReady(db), pacing = await curriculumReady(db)
  const classes: EditorClass[] = [], planned: Planned[] = []
  for (const t of targets) {
    const [d] = await db.query('select draft, version from classroom_lessons where classroom_id=$1', [t.id])
    const [s] = bells ? await db.query('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [t.id, today]) : []
    const config = bells ? await classSchedule(db, { id: t.id, name: t.name, campaign_grade: t.grade, period: t.period }) : null
    classes.push({ id: t.id, label: periodLabel(t), version: d?.version ?? 0, current: quickOf(d?.draft), bell: config ? bellPreview(config, today, await holidays(db, t.grade)) : null, sessionOpen: Boolean(s) })
    if (pacing) {
      const [e] = await db.query(`select e.label, t.* from pacing_entries e join curriculum_items i on i.id=e.item_id join lesson_templates t on t.id=i.template_id
        where e.classroom_id=$1 and e.planned_date=$2 and e.status <> 'skipped' and e.kind <> 'flex' order by e.position limit 1`, [t.id, today])
      const fields = e ? quickOf(rowLesson(e)) : null
      if (fields) planned.push({ classId: t.id, label: periodLabel(t), title: fields.title, fields })
    }
  }
  void user
  return <>
    <DisplayEditor key={targets.map(t => t.id).join()} classes={JSON.parse(JSON.stringify(classes))} planned={JSON.parse(JSON.stringify(planned))} sixth={sixth} scopeText={scopeText} />
    <Help label="Templates, lesson numbers and CFU links"><p>Reusable lesson templates, lesson and day numbering, and CFU links live in the <Link href="/teacher/lessons">Lesson Library</Link> (left menu). This editor only changes today’s projector display; it never edits templates, your pacing plan, opened Bell Work questions or student responses.</p></Help>
  </>
}

/** Customize Display with an imported curriculum: browse any day of the grade, edit it, publish it (lesson-editor.tsx).
 *  Without a curriculum for this grade, the hand-typed editor is shown instead (and stays available below). */
async function GradeLesson({ db, user, grade, cls, day, today, fallback }: { db: Queryable; user: Awaited<ReturnType<typeof requireStaff>>; grade: string; cls: ScopeClass | null; day?: string; today: string; fallback: React.ReactNode }) {
  if (!(await curriculumReady(db))) return fallback
  const jar = await cookies()
  const g = await gradeDisplay(db, user, grade, { day, remembered: rememberedKey(jar.get(`d404_day_${grade}`)?.value, today), periodId: cls?.id ?? null, today })
  if (!g.item) return <>{fallback}<p className="small muted">Import your pacing guide in <Link href="/teacher/curriculum">Curriculum</Link> to browse and edit every {grade} grade day here.</p></>
  const bells = await bellReady(db), hol = await holidays(db, grade)
  const periods: EditorPeriod[] = await Promise.all((g.period ? [g.period] : g.classes).map(async c => {
    const [d] = await db.query('select version from classroom_lessons where classroom_id=$1', [c.id])
    const config = bells ? await classSchedule(db, { id: c.id, name: c.label, campaign_grade: grade, period: c.period }) : null
    return { id: c.id, label: c.label, version: d?.version ?? 0, plannedLabel: c.plannedLabel, inSync: !c.plannedKey || c.plannedKey === g.selected, sessionToday: c.sessionToday,
      publishedHere: c.publishedToday && c.publishedKey === g.selected, bell: config ? bellPreview(config, today, hol) : null }
  }))
  const where = cls ? `c=${cls.id}` : `grade=${grade}`
  const at = (k: string) => `/teacher/bell-display?${where}&tab=customize&day=${encodeURIComponent(k)}`
  const nb = neighbors(g.items, g.selected), label = g.items.find(i => i.key === g.selected)!.label
  const written = isWritten((g.lesson?.openingMode ?? 'none') as never)
  return <>
    <nav className="panel row wrap le-nav" aria-label="Instructional day">
      {nb.prev ? <Link className="btn ghost" href={at(nb.prev.key)} aria-label="Previous day">‹ Prev</Link> : <span className="btn ghost" aria-disabled>‹ Prev</span>}
      <form action="/teacher/bell-display" className="le-pick"><input type="hidden" name={cls ? 'c' : 'grade'} value={cls ? cls.id : grade} /><input type="hidden" name="tab" value="customize" />
        <select name="day" aria-label="Instructional day" defaultValue={g.selected ?? ''}>{g.items.map(i => <option key={i.key} value={i.key}>{i.label}{i.plannedDate === today ? ' (today)' : ''}</option>)}</select>
        <button className="btn sm">Go</button></form>
      {nb.next ? <Link className="btn ghost" href={at(nb.next.key)} aria-label="Next day">Next ›</Link> : <span className="btn ghost" aria-disabled>Next ›</span>}
      <span className={g.source ? 'badge ok' : 'badge'}>{g.source ? `Published today · ${g.source.published.join(', ')}` : 'Browsing · not published'}</span>
    </nav>
    <LessonEditor key={g.item.id} grade={grade} itemId={g.item.id} version={g.item.version} dayLabel={label.split(' · ')[0]} fields={g.item.fields} edited={g.item.edited}
      periods={JSON.parse(JSON.stringify(periods))} projector={`/display/lesson?${cls ? 'c=' + cls.id : 'grade=' + grade + '&p=all'}&day=${encodeURIComponent(g.selected!)}`} written={written} />
    <details className="more"><summary>Type a one-off display by hand (not from the curriculum)</summary>{fallback}</details>
  </>
}

async function GradeToday({ db, targets, today }: { db: Queryable; targets: ScopeClass[]; today: string }) {
  const pacing = await curriculumReady(db)
  const rows = await Promise.all(targets.map(async t => {
    const [d] = await db.query('select published_at, draft from classroom_lessons where classroom_id=$1', [t.id])
    const [e] = pacing ? await db.query("select label, status from pacing_entries where classroom_id=$1 and planned_date=$2 and status <> 'skipped' order by position limit 1", [t.id, today]) : []
    return { t, shown: d?.published_at ? String(d.draft?.title ?? 'Published lesson') : null, planned: e ? String(e.label) : null }
  }))
  return <section className="panel stack" aria-label="Today by class period">
    <p className="small muted">{fmt(today)} · each class period keeps its own pacing, so lessons are published one period at a time.</p>
    <ul className="grade-today">{rows.map(r => <li key={r.t.id}>
      <strong>{periodLabel(r.t)}</strong>
      <span>Planned: {r.planned ?? <span className="dim">no pacing entry today</span>}</span>
      <span>Projector: {r.shown ?? <span className="dim">nothing published</span>}</span>
      <Link className="btn sm primary" href={`/teacher/bell-display?c=${r.t.id}`}>Open {periodLabel(r.t)}</Link>
    </li>)}</ul>
  </section>
}

async function GradeResponses({ db, targets, day, sixth }: { db: Queryable; targets: ScopeClass[]; day: string; sixth: boolean }) {
  if (!(await bellReady(db))) return <p className="notice warn">Bell Work needs migration 008.</p>
  const rows = await Promise.all(targets.map(async t => {
    const [s] = await db.query(`select s.deadline, s.closes_at, s.snapshot->>'title' as title,
        (select count(*)::int from bell_roster r where r.session_id=s.id and r.disposition='required') as required,
        (select count(*)::int from bell_responses a where a.session_id=s.id) as submitted,
        (select count(*)::int from bell_responses a where a.session_id=s.id and ${punctualitySql()}='late') as late
      from bell_sessions s where s.classroom_id=$1 and s.instructional_date=$2`, [t.id, day])
    return { t, s }
  }))
  const time = (d: unknown) => new Date(String(d)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Indiana/Indianapolis' })
  return <section className="panel stack" aria-label="Bell Work by class period">
    {sixth && <p className="small muted">6th grade uses Typing.com. No written Bell Work or participation submission is expected here.</p>}
    <div className="table-wrap"><table className="tbl"><thead><tr><th>Period</th><th>Bell Work</th><th>Submitted</th><th>Late</th><th>On time until</th><th></th></tr></thead>
      <tbody>{rows.map(({ t, s }) => <tr key={t.id}><td>{periodLabel(t)}</td><td>{s ? s.title : <span className="dim">not opened</span>}</td><td>{s ? `${s.submitted} / ${s.required}` : '—'}</td><td>{s ? s.late : '—'}</td><td>{s ? time(s.deadline) : '—'}</td>
        <td><Link className="btn xs" href={`/teacher/bell-work?c=${t.id}&day=${day}`}>Review responses</Link></td></tr>)}</tbody></table></div>
  </section>
}

type Cls = { id: string; name: string; campaign_grade: string }
async function LessonTab({ user, classes, cls, sixth }: { user: Awaited<ReturnType<typeof requireStaff>>; classes: Cls[]; cls: Cls; sixth: boolean }) {
  const db = await getDb(), day = schoolDate(new Date()), id = String(cls.id)
  if (!(await curriculumReady(db))) return <p className="notice warn">Class pacing needs migration 011. Use Customize Display to publish today’s lesson.</p>
  const plan = await loadPlan(db, user, id, day)
  if (!plan?.plan) {
    const setup = await pacingSetup(db, user, classes)
    return setup.applied ? <section className="panel stack"><p>{cls.name} has no pacing plan yet.</p><div className="row"><Link className="btn primary" href={`/teacher/pacing?c=${id}`}>Create {cls.name}’s pacing plan</Link><Link className="btn ghost" href={`/teacher/bell-display?c=${id}&tab=customize`}>Type today’s display by hand</Link></div></section>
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
      <div className="kicker">{fmt(day)}{week ? ` · Week ${week}` : ''} · from this class’s pacing plan</div>
      <TodayLesson key={id + day} classroomId={id} className={String(cls.name)} day={day} today={today} standing={JSON.parse(JSON.stringify(plan.standing))} displayVersion={display?.version ?? 0} />
      {agenda && display?.published_at && <details className="more"><summary>Agenda on the display</summary><p className="et-pre">{agenda}</p></details>}
      <p className="small muted">Projector: {display?.published_at ? <strong>{display.draft?.title ?? 'published lesson'}</strong> : 'nothing published yet'} · <Link href={`/display/lesson?c=${id}`} target="_blank">open ↗</Link>. Different lesson today? <Link href={`/teacher/pacing?c=${id}`}>Move or swap it in the pacing plan</Link> or <Link href={`/teacher/bell-display?c=${id}&tab=customize`}>type the display by hand</Link>.</p>
    </section>
    <aside className="stack">
      {sixth && <section className="panel"><h2>Typing.com</h2><p>6th grade opens with Typing.com; the display shows the reminder. No written Bell Work.</p></section>}
      <section className="panel stack"><h2>During class</h2><div className="row"><Link className="btn" href={`/teacher/cfu?c=${id}`}>Launch Live CFU</Link><Link className="btn ghost" href={`/teacher/bell-display?c=${id}&tab=responses`}>{sixth ? 'Attendance' : 'Bell Work responses'}</Link></div></section>
      {upcoming.length > 0 && <section className="panel stack"><h2>Coming up</h2><ul className="coming-up">{upcoming.map(e => <li key={e.id}><time>{fmt(e.plannedDate)}</time><span>{e.label}{e.kind === 'project' ? ' · Project' : e.kind === 'boss' ? ' · Boss encounter' : e.kind === 'makeup' ? ' · Make-up day' : ''}</span></li>)}</ul></section>}
    </aside>
  </div>
}
