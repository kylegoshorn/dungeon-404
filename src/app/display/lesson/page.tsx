// Sprint 19 · Lesson projector. Built to be read from the back of the room: one focus per classroom phase,
// large type, and nothing private — only the published lesson's public fields (publicLesson allowlist),
// the Bell Work clock and the Mission Timer. Never grades, attendance, notes, accommodations or names.
import Link from 'next/link'
import { bellReady } from '@/lib/bell-work/server'
import { schoolDate } from '@/lib/bell-work/schedule'
import { BellCountdown } from '@/components/bell-countdown'
import { MissionTimer } from '@/components/mission-timer'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { lessonsReady } from '@/lib/classroom/lessons'
import { timerReady } from '@/lib/classroom/timer'
import { currentPhase, PHASE_LABEL, type Phase } from '@/lib/classroom/phase'
import { WORLDS } from '@/lib/worlds'
import { OPENING_LABEL, type OpeningMode } from '@/lib/curriculum/opening'
import { AutoRefresh } from '../refresh'
import { ProjectorClock, ProjectorOptions } from './controls'
import '@/components/mission-timer.css'
import './projector.css'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Lesson projector' }

/** Longer text gets a smaller step so it still fits; nothing is cut off. */
const fit = (t?: string | null) => { const n = (t ?? '').length; return n > 420 ? 'len-xl' : n > 240 ? 'len-l' : n > 120 ? 'len-m' : '' }
function Lines({ text }: { text?: string | null }) {
  const lines = (text ?? '').split(/\n+/).map(l => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean)
  return lines.length > 1 ? <ul>{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : <p>{lines[0]}</p>
}
function Card({ title, text, tone, hero = false }: { title: string; text?: string | null; tone: string; hero?: boolean }) {
  if (!text?.trim()) return null
  return <section className={`lp-card tone-${tone} ${fit(text)}${hero ? ' hero' : ''}`}><h2>{title}</h2><Lines text={text} /></section>
}

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireStaff(), db = await getDb(), cls = await pickClass(await staffClassrooms(db, user), (await searchParams).c)
  if (!cls) return <p>No authorized classroom.</p>
  if (!await lessonsReady(db)) return <p className="notice">Lesson display unavailable · migration 007 requires approval.</p>
  const [[row], phaseNow, bells, timers] = await Promise.all([
    db.query('select published from classroom_lessons where classroom_id=$1', [cls.id]), currentPhase(db, cls.id), bellReady(db), timerReady(db)])
  const [bell] = bells ? await db.query('select opens_at, deadline, closes_at, snapshot from bell_sessions where classroom_id=$1 and instructional_date=$2', [cls.id, schoolDate(new Date())]) : []
  const [timer] = timers ? await db.query("select state from mission_timers where classroom_id=$1 and state<>'idle'", [cls.id]) : []
  const l = row?.published as Record<string, any> | undefined
  const phase: Phase = phaseNow.phase
  const nav = <nav className="lp-nav"><strong>{cls.name}</strong><Link href={'/display?c=' + cls.id}>Dungeon display</Link><Link href={'/display/checkpoint?c=' + cls.id}>CFU projector</Link><Link href={'/display/timer?c=' + cls.id}>Mission Timer</Link></nav>
  if (!l) return <main className="lesson-projector lp"><AutoRefresh seconds={8} />{nav}<div className="lp-empty"><h1>Welcome to class</h1><p>Today’s lesson will appear here.</p></div><footer className="lp-foot"><span /><ProjectorOptions /></footer></main>

  const mode = (l.openingMode ?? 'written-required') as OpeningMode
  const written = mode === 'written-required' || mode === 'written-optional'
  const question = bell?.snapshot?.body?.bellWork ?? l.bellWork
  const world = WORLDS[(l.world ?? 1) - 1]?.name
  const clock = bell && <BellCountdown big deadline={String(new Date(bell.deadline).toISOString())} opensAt={new Date(bell.opens_at).toISOString()} closesAt={new Date(bell.closes_at).toISOString()} serverNow={new Date().toISOString()} />
  const opening = written
    ? <section className={`lp-card tone-cyan hero ${fit(question)}`}><h2>{mode === 'written-optional' ? 'Bell Work · optional' : 'Bell Work'}</h2><p className="lp-question">{question || 'No Bell Work question today.'}</p>{clock}</section>
    : <section className="lp-card tone-cyan hero"><h2>{mode === 'typing' ? 'Typing.com' : 'Opening'}</h2><p className="lp-question">{mode === 'typing' ? (l.typingReminder || 'Typing.com: three minutes. Log in and start your lesson.') : (l.opening || OPENING_LABEL[mode])}</p>{mode !== 'typing' && <p className="lp-sub">No written Bell Work today.</p>}</section>
  const reminders = <div className="lp-reminders">
    {written && l.typingReminder && <Card title="Typing.com" text={l.typingReminder} tone="cyan" />}
    <Card title="Assessments & assignments" text={l.assessments} tone="red" />
    <Card title="Announcements" text={l.announcements} tone="purple" />
    <Card title="Resources" text={l.resources} tone="green" />
    <Card title="Standards" text={l.standards} tone="gold" />
  </div>

  let body
  if (phase === 'before' || phase === 'bell-work') body = <div className="lp-layout opening">{opening}<div className="lp-side"><Card title="Learning objective" text={l.objectives} tone="gold" /><Card title="Today’s plan" text={l.agenda} tone="green" /></div></div>
  else if (phase === 'cleanup') body = <div className="lp-layout single"><section className="lp-card tone-gold hero"><h2>Cleanup</h2><ul className="lp-steps"><li>Save your work</li><li>Close tabs and log out</li><li>Return materials · push in your chair</li></ul></section>
    <div className="lp-row"><Card title="Exit ticket" text={l.exitTickets} tone="cyan" /><Card title="Assessments & assignments" text={l.assessments} tone="red" /><Card title="Announcements" text={l.announcements} tone="purple" /></div></div>
  else body = <div className="lp-layout working">
    {phase === 'cfu' && <section className="lp-banner">Check for understanding · answer on your device</section>}
    <div className="lp-row three"><Card title="Learning objective" text={l.objectives} tone="gold" /><Card title="Success looks like" text={l.successCriteria} tone="green" /><Card title="Today’s plan" text={l.agenda} tone="cyan" /></div>
    {phase === 'project' && <Card title="Project" text={l.projects} tone="purple" hero />}
    {phase === 'independent' && <Card title="Mini-Challenges" text={l.miniChallenges} tone="purple" />}
    {reminders}</div>

  return <main className={`lesson-projector lp phase-${phase}`}><AutoRefresh seconds={8} />{nav}
    <header className="lp-top"><div><div className="lp-eyebrow">OASIS · Grade {l.grade} · {world} · Week {l.week}{l.curriculumWorld && !String(l.curriculumWorld).includes(world ?? '\u0000') ? ` · ${l.curriculumWorld}` : ''}</div>
      <h1>{l.dayLabel || `Lesson ${l.lessonNumber}`}: {l.title}</h1></div>
      <div className="lp-status"><span className="lp-phase" aria-live="polite">{PHASE_LABEL[phase]}</span><ProjectorClock /></div></header>
    {l.location && <p className="lp-location" role="note">📍 Today we meet in: <strong>{l.location}</strong></p>}
    <div key={phase} className="lp-stage">{body}
      {timer && <section className="lp-card tone-gold lp-timer"><h2>Mission Timer</h2><MissionTimer classroomId={cls.id} mode="projector" /></section>}
      {phase !== 'before' && phase !== 'bell-work' && bell && written && Date.now() < new Date(bell.closes_at).getTime() && <div className="lp-bell-strip">Bell Work: {clock}</div>}</div>
    <footer className="lp-foot"><span className="lp-welcome">{phase === 'before' ? `Come in. Get settled. ${written ? 'Bell Work' : mode === 'typing' ? 'Typing.com' : 'The opening'} starts now.` : `Now: ${PHASE_LABEL[phase]}`}</span><ProjectorOptions /></footer>
  </main>
}
