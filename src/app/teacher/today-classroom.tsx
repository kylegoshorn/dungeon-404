// Today's Classroom (Sprint 19): one workspace for the period that is in front of the teacher.
// It composes the existing tools — shared lesson card, Bell Work session data, attendance,
// Mission Timer, quiet mode, seating, CFU and project help — rather than re-implementing them.
import Link from 'next/link'
import type { SessionUser } from '@/lib/auth'
import type { Queryable } from '@/lib/db'
import { curriculumReady } from '@/lib/curriculum/import'
import { loadPlan } from '@/lib/curriculum/pacing'
import { bellReady } from '@/lib/bell-work/server'
import { attendanceReady } from '@/lib/bell-work/attendance'
import { schoolDate } from '@/lib/season/calendar'
import { classroomQuiet, presentationReady } from '@/lib/classroom-presentation'
import { quietAction } from '@/app/actions/presentation'
import { BellCountdown } from '@/components/bell-countdown'
import { MissionTimer } from '@/components/mission-timer'
import { AutoRefresh } from '@/app/display/refresh'
import { TodayLesson } from './pacing/today-lesson'
import { statusOf } from '@/lib/curriculum/entry-status'
import { ClassroomPhase } from './classroom-phase'
import { currentPhase } from '@/lib/classroom/phase'
import './today-classroom.css'
import '@/components/mission-timer.css'
import './curriculum/curriculum.css'

type Cls = { id: string; name: string; period: string | number; campaign_grade: string; student_count?: number }

export async function TodayClassroom({ db, user, classes, cls, base = '/teacher' }: { db: Queryable; user: SessionUser; classes: Cls[]; cls: Cls; base?: string }) {
  const day = schoolDate(new Date())
  const href = (path: string) => path + (path.includes('?') ? '&' : '?') + 'c=' + cls.id
  const [curriculum, bell, attendance, quietReady] = await Promise.all([curriculumReady(db), bellReady(db), attendanceReady(db), presentationReady(db)])
  const plan = curriculum ? await loadPlan(db, user, cls.id, day) : null
  const rows: any[] = plan?.plan ? JSON.parse(JSON.stringify(plan.rows)) : []
  const byId = new Map(rows.map(r => [r.id, r]))
  const todayRows = plan?.plan ? plan.standing!.today.map((e: any) => byId.get(e.id)).filter(Boolean) : []
  const [display] = await db.query('select version, published_at, draft->>\'title\' as title from classroom_lessons where classroom_id=$1', [cls.id])
  const [session] = bell ? await db.query('select id, deadline, closes_at, opens_at, snapshot from bell_sessions where classroom_id=$1 and instructional_date=$2', [cls.id, day]) : []
  const [counts] = session ? await db.query(`select count(*)::int as enrolled,
      count(a.id) filter (where a.status is not null)::int as submitted,
      count(a.id) filter (where a.status='late')::int as late,
      count(*) filter (where r.disposition<>'required')::int as excused
      ${attendance ? `, count(at.student_id) filter (where at.status='absent')::int as absent, count(at.student_id) filter (where at.status='late arrival')::int as tardy, count(at.student_id) filter (where at.status='present')::int as present` : ''}
    from bell_roster r left join bell_responses a on a.session_id=r.session_id and a.student_id=r.student_id
    ${attendance ? 'left join bell_attendance at on at.session_id=r.session_id and at.student_id=r.student_id' : ''}
    where r.session_id=$1`, [session.id]) : []
  const [cfu] = await db.query(`select count(*)::int as n from live_questions where classroom_id=$1 and status='open' and (expires_at is null or expires_at>now())`, [cls.id])
  const quiet = quietReady ? await classroomQuiet(db, cls.id) : false
  const phase = await currentPhase(db, cls.id)

  const published = todayRows.some((r: any) => statusOf(r) !== 'planned')
  const completed = todayRows.length > 0 && todayRows.every((r: any) => statusOf(r) === 'completed')
  const steps: [string, boolean][] = [
    ['Period selected', true], ['Review today’s lesson', todayRows.length > 0 || Boolean(display?.title)], ['Publish display & Bell Work', published || Boolean(session)],
    ['Monitor Bell Work', Boolean(counts && counts.submitted > 0)], ['Teach', Boolean(session && new Date() > new Date(session.deadline))], ['Mark lesson complete', completed]]

  return <div className="today-classroom stack">
    <AutoRefresh seconds={20} />
    <header className="page-head"><div><div className="kicker">Private teacher workspace · {day}</div><h1>Today’s Classroom</h1>
      <p className="muted">Every action on this page applies to <strong>{cls.name}</strong> only.</p></div>
      <Link className="btn ghost" href={href('/display/lesson')} target="_blank">Open projector ↗</Link></header>
    <nav className="row class-tabs" aria-label="Class period">{classes.map(c => <Link key={c.id} aria-current={c.id === cls.id ? 'page' : undefined} className={'btn' + (c.id === cls.id ? ' primary' : ' ghost')} href={`${base}?c=${c.id}`}>{c.name}</Link>)}</nav>
    <ol className="today-steps" aria-label="Daily workflow">{steps.map(([label, done], i) => <li key={label} className={done ? 'done' : ''}><span>{done ? '✓' : i + 1}</span>{label}</li>)}</ol>

    <div className="today-grid">
      <section className="panel stack today-main" aria-label="Today’s lesson">
        <h2>Today’s lesson</h2>
        {!curriculum ? <p className="notice warn">Class pacing needs migration 011 (pending approval). Use the <Link href={href('/teacher/lessons')}>Lesson Library</Link> to publish today’s display.</p>
          : !plan?.plan ? <p>No pacing plan for {cls.name} yet. <Link href={href('/teacher/pacing')}>Create one in Class Pacing</Link>, or publish from the <Link href={href('/teacher/lessons')}>Lesson Library</Link>.</p>
          : <TodayLesson key={cls.id + day} classroomId={cls.id} className={cls.name} day={day} today={todayRows} compact
              standing={JSON.parse(JSON.stringify(plan.standing))} displayVersion={display?.version ?? 0} />}
        <p className="small muted">Projector shows: {display?.published_at ? <strong>{display.title || 'published lesson'}</strong> : 'nothing published yet'} · <Link href={href('/teacher/pacing')}>Full pacing plan</Link> · <Link href={href('/teacher/lessons')}>Lesson Library</Link></p>
      </section>

      <section className="panel stack" aria-label="Bell Work">
        <h2>Bell Work</h2>
        {!bell ? <p className="notice warn">Live Bell Work needs migration 008.</p>
          : !session ? <p>No Bell Work session today. {cls.campaign_grade === '6th' ? '6th grade opens with Typing.com — no written Bell Work is expected.' : 'Publishing a lesson with written Bell Work opens it automatically.'}</p>
          : <>
            <p className="bell-q">{session.snapshot?.body?.bellWork || 'No written question in this lesson.'}</p>
            <BellCountdown deadline={new Date(session.deadline).toISOString()} opensAt={new Date(session.opens_at).toISOString()} closesAt={new Date(session.closes_at).toISOString()} serverNow={new Date().toISOString()} />
            <div className="today-counts" role="status">
              <span><strong>{counts.submitted}</strong> of {counts.enrolled - counts.excused} submitted</span>
              <span><strong>{counts.enrolled - counts.excused - counts.submitted}</strong> awaiting</span>
              <span><strong>{counts.late}</strong> late</span>
              {attendance && <span><strong>{counts.absent}</strong> absent · {counts.tardy} late arrival</span>}
            </div>
            <meter min={0} max={Math.max(1, counts.enrolled - counts.excused)} value={counts.submitted} aria-label="Bell Work completion" />
          </>}
        <div className="row"><Link className="btn" href={href('/teacher/bell-work')}>Live responses &amp; attendance</Link></div>
      </section>

      <section className="panel stack" aria-label="Classroom phase"><h2>Classroom phase</h2><ClassroomPhase key={cls.id} classroomId={cls.id} className={cls.name} phase={phase.phase} /></section>
      <section className="panel stack" aria-label="Mission Timer"><h2>Mission Timer</h2><MissionTimer classroomId={cls.id} mode="control" /></section>

      <section className="panel stack" aria-label="Classroom tools"><h2>Classroom tools</h2>
        <nav className="today-tools">
          <Link className="btn" href={href('/teacher/seating')}>Seating chart · award XP</Link>
          <Link className="btn" href={href('/teacher/seating?mode=help')}>Project help</Link>
          <Link className="btn" href={href('/teacher/bell-work#attendance')}>Attendance</Link>
          <Link className="btn" href={href('/teacher/cfu')}>{cfu.n ? `CFU · ${cfu.n} open` : 'Start a CFU'}</Link>
          <Link className="btn" href={href('/teacher/objectives')}>Verify objectives</Link>
          <Link className="btn" href={href('/teacher/broadcast')}>Broadcast Room</Link>
        </nav>
        {quietReady ? <form action={quietAction} className="row"><input type="hidden" name="classroom" value={cls.id} /><input type="hidden" name="quiet" value={String(!quiet)} />
          <button className="btn" aria-pressed={quiet}>{quiet ? 'End quiet mode' : 'Quiet mode'}</button><span className="small muted">{quiet ? 'Quiet mode is on for this class.' : 'Mutes narration, sound and celebrations; rewards continue.'}</span></form>
          : <p className="small muted">Quiet mode needs its migration.</p>}
      </section>
    </div>
  </div>
}
