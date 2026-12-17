// Classroom display (projector). Grade-first, like the OASIS display: 6th / 7th / 8th tabs, the imported curriculum's
// instructional days in order (multi-day projects, makeup and flex days included), Previous / Next, and five
// permanent sections that never rearrange: Bell Work / Typing.com · Today's Plan · Success Looks Like · Standards ·
// Turn In. Browsing is read-only. Only public lesson fields (publicLesson allowlist) and the grade's top three by
// gamer tag are shown: never real names, grades, attendance, accommodations or private notes.
// `?c=<class>` (Settings → one period) keeps every existing "open projector" link working.
import Link from 'next/link'
import { cookies } from 'next/headers'
import { bellReady } from '@/lib/bell-work/server'
import { schoolDate } from '@/lib/bell-work/schedule'
import { projectorSession } from '@/lib/bell-work/projector-session'
import { MissionClock } from './mission-clock'
import { missionLines, progressPercent, hasWrittenPrompt, showTypingReminder } from './mission-model'
import { ProjectorFit } from './projector-fit'
import { worldForWeek } from '@/lib/worlds'
import { gradeTracking, trackRow, type TrackClass } from '@/lib/curriculum/grade-tracking'
import { broadcastReady } from '@/lib/broadcast'
import { ProjectorHallAvatar } from '@/components/projector-hall-avatar'
import { hallPassOf } from '@/lib/hall/pass-quips'
import { MissionTimer } from '@/components/mission-timer'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { lessonsReady } from '@/lib/classroom/lessons'
import { timerReady } from '@/lib/classroom/timer'
import { currentPhase } from '@/lib/classroom/phase'
import { curriculumReady } from '@/lib/curriculum/import'
import { lessonInput, publicLesson } from '@/lib/classroom/lesson-model'
import { gradeDisplay, gradeTopThree } from '@/lib/curriculum/grade-display'
import { sectionsOf, neighbors, rememberedKey, type Section } from '@/lib/curriculum/lesson-edit-model'
import { AutoRefresh } from '../refresh'
import { ProjectorClock, ProjectorOptions } from './controls'
import { DayNav } from './day-nav'
import '@/components/mission-timer.css'
import './projector.css'
import './mission.css'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Classroom display' }

const GRADES = ['6th', '7th', '8th']
/** Longer text gets a smaller step so it still fits; nothing is cut off. */
const fit = (t?: string | null) => { const n = (t ?? '').length; return n > 420 ? 'len-xl' : n > 240 ? 'len-l' : n > 120 ? 'len-m' : '' }
function Lines({ text }: { text?: string | null }) {
  const lines = (text ?? '').split(/\n+/).map(l => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean)
  return lines.length > 1 ? <ul>{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : <p>{lines[0]}</p>
}
const TONE: Record<Section['key'], string> = { opening: 'cyan', plan: 'green', success: 'gold', standards: 'purple', turnIn: 'red' }
function SectionCard({ s, extra }: { s: Section; extra?: React.ReactNode }) {
  const blank = !s.text.trim()
  return <section className={`lp-card gd-sec sec-${s.key} tone-${TONE[s.key]} ${fit(s.text)}${blank ? ' blank' : ''}`} aria-label={s.title}>
    <h2>{s.title}</h2>{blank ? <p className="gd-blank" aria-label="Nothing listed">—</p> : s.key === 'opening' ? <p className="lp-question">{s.text}</p> : <Lines text={s.text} />}
    {s.note && <p className="lp-sub">{s.note}</p>}{extra}
  </section>
}

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string; day?: string; p?: string; clean?: string; scale?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams, jar = await cookies()
  const classes = await staffClassrooms(db, user)
  if (!classes.length) return <p>No authorized classroom.</p>
  if (!await lessonsReady(db)) return <p className="notice">Lesson display unavailable · migration 007 requires approval.</p>
  const byId = classes.find(c => String(c.id) === sp.c)
  const grades = GRADES.filter(g => classes.some(c => c.campaign_grade === g))
  const grade = String(byId?.campaign_grade ?? (grades.includes(String(sp.grade)) ? sp.grade : jar.get('d404_grade')?.value && grades.includes(jar.get('d404_grade')!.value) ? jar.get('d404_grade')!.value : grades[0]))
  const savedPeriod = jar.get(`d404_dp_${grade}`)?.value
  const periodId = byId ? String(byId.id) : sp.p === 'all' || sp.grade ? null : savedPeriod && savedPeriod !== 'all' ? savedPeriod : null
  const today = schoolDate(new Date())
  const hallPass = hallPassOf(today)
  const clean = sp.clean === '1'
  const scale = [.85,1,1.15,1.3,1.5].includes(Number(sp.scale)) ? Number(sp.scale) : 1
  const pacing = await curriculumReady(db)
  const g = pacing ? await gradeDisplay(db, user, grade, { day: sp.day, remembered: rememberedKey(jar.get(`d404_day_${grade}`)?.value, today), periodId, today }) : null
  const gradeClasses = classes.filter(c => c.campaign_grade === grade)
  const scope = g?.period ? gradeClasses.filter(c => String(c.id) === g.period!.id) : gradeClasses
  let lesson = g?.lesson as Record<string, any> | null | undefined
  if (!g) { const [row] = await db.query('select published from classroom_lessons where classroom_id=$1 and published is not null', [scope[0].id]); lesson = row?.published }

  // Bell Work clock and Mission Timer: the shown period's, or in whole-grade view the grade period whose window is open now.
  const now = new Date()
  const ids = scope.map(c => String(c.id))
  const sessions = (await bellReady(db)) ? await db.query(`select classroom_id, opens_at, deadline, closes_at, snapshot, snapshot->'body'->>'bellWork' as q from bell_sessions where classroom_id in (select (jsonb_array_elements_text($1::jsonb))::uuid) and instructional_date=$2 order by opens_at`, [JSON.stringify(ids), today]) : []
  const bell = g?.period ? sessions[0] : projectorSession(sessions as Array<(typeof sessions)[number] & {opens_at:Date|string;deadline:Date|string;closes_at:Date|string}>,now)
  const timers = !clean && (await timerReady(db)) ? await db.query("select classroom_id from mission_timers where classroom_id in (select (jsonb_array_elements_text($1::jsonb))::uuid) and state<>'idle'", [JSON.stringify(ids)]) : []
  if (clean) {
    // Present only today's saved lesson; never silently preview a different workbook day.
    const chosen = bell?.classroom_id ?? scope.find(c => g?.classes.some(p => p.id === String(c.id) && p.publishedToday))?.id ?? scope[0]?.id
    const [saved] = chosen ? await db.query("select published from classroom_lessons where classroom_id=$1 and published_at >= ($2::date::timestamp at time zone 'America/Indiana/Indianapolis')",[chosen,today]) : []
    const frozen = bell ?? sessions.find(s => String(s.classroom_id) === String(chosen)) ?? sessions[0]
    const parsed = frozen ? lessonInput.safeParse(frozen.snapshot) : null
    // Today's display edits remain visible; the assigned opening is still the session snapshot.
    const original=parsed?.success?publicLesson(parsed.data):null
    lesson = saved?.published ? (original ? {...saved.published,bellWork:original.bellWork,openingMode:original.openingMode} : saved.published) : original
  }
  const phase = scope.length === 1 ? (await currentPhase(db, String(scope[0].id))).phase : null
  const top = await gradeTopThree(db, gradeClasses.filter(c => c.rankings_enabled).map(c => String(c.id)))
  // Real grade-wide progress: identical plans and completion confirmed in every period. No fabricated percentages.
  const tracking:TrackClass[] = pacing ? await Promise.all(gradeClasses.map(async c=>{
    const [plan]=await db.query('select version from pacing_plans where classroom_id=$1',[c.id])
    const rows=plan?await db.query('select *,planned_date::text as planned_date from pacing_entries where classroom_id=$1 order by position',[c.id]):[]
    return {id:String(c.id),label:String(c.name),grade,version:Number(plan?.version??0),rows:rows.map(trackRow),planned:!!plan,flex:0,overflow:0}
  })): []
  const progress=gradeTracking(tracking,today)[0]
  const [song]=await broadcastReady(db)?await db.query("select b.song_title,b.artist from broadcast_songs b join seasons s on s.id=b.season_id where s.status='active' and b.status in ('open','published') order by (b.status='open') desc,coalesce(b.opened_at,b.published_at) desc limit 1"):[]


  const href = (day?: string | null) => (g?.period ? `/display/lesson?c=${g.period.id}` : `/display/lesson?grade=${grade}`) + (day ? `&day=${encodeURIComponent(day)}` : '')
  const nb = g ? neighbors(g.items, g.selected) : null
  const nav = <DayNav grade={grade} grades={grades} today={today} selected={g?.selected ?? null} options={(g?.items ?? []).map(i => ({ key: i.key, label: i.label }))}
    dayHref={Object.fromEntries((g?.items ?? []).map(i => [i.key, href(i.key)]))} prev={nb?.prev ? href(nb.prev.key) : null} next={nb?.next ? href(nb.next.key) : null}
    period={g?.period?.id ?? null} wholeHref={`/display/lesson?grade=${grade}&p=all${g?.selected ? '&day=' + encodeURIComponent(g.selected) : ''}`}
    periods={(g?.classes ?? gradeClasses.map(c => ({ id: String(c.id), label: c.period ? `Period ${c.period}` : String(c.name), plannedKey: null, plannedLabel: null }))).map(c => ({
      id: c.id, label: c.label, href: `/display/lesson?c=${c.id}`,
      note: c.plannedKey && g?.selected && c.plannedKey !== g.selected ? ` · today’s plan: ${c.plannedLabel}` : c.plannedLabel ? ' · on pace' : '' }))} />
  const foot = <footer className="lp-foot"><span className="gd-links"><Link href={'/display?c=' + (scope[0]?.id ?? '')}>Dungeon display</Link><Link href={'/display/checkpoint?c=' + (scope[0]?.id ?? '')}>CFU projector</Link><Link href={'/display/timer?c=' + (scope[0]?.id ?? '')}>Mission Timer</Link></span><ProjectorOptions /></footer>

  if (!lesson) return <main className="lesson-projector lp gd"><AutoRefresh seconds={8} />{!clean && nav}
    <div className="lp-empty"><h1>Welcome to class</h1><p>{clean ? 'Waiting for today’s lesson to be locked in.' : pacing ? `Import the ${grade} grade pacing guide (Curriculum) to browse its days here, or type today’s display in Bell Work & Display.` : 'Today’s lesson will appear here.'}</p></div>{!clean && foot}</main>

  const sections = sectionsOf(lesson, grade, bell?.q ?? (clean ? null : g?.question) ?? null)
  const written = sections[0].title.startsWith('Bell Work') && !sections[0].note && hasWrittenPrompt(sections[0].text)
  const activePeriod=bell?gradeClasses.find(c=>String(c.id)===String(bell.classroom_id)):null
  const clock = bell && written && <MissionClock key={String(bell.classroom_id)+String(bell.deadline)} deadline={new Date(bell.deadline).toISOString()} opensAt={new Date(bell.opens_at).toISOString()} closesAt={new Date(bell.closes_at).toISOString()} serverNow={now.toISOString()} period={activePeriod?.period?'Period '+activePeriod.period:undefined} />
  const status = g?.source ? <span className="gd-status live">Published to students · {g.source.published.join(', ')}</span>
    : g ? <span className="gd-status preview">Preview · not published to student devices</span> : null
  const dayName = clean ? lesson.dayLabel : g?.source?.custom ? 'Today’s custom display' : g?.items.find(i => i.key === g.selected)?.label.split(' · ')[0]

  const week=Number(lesson.week),hasWeek=Number.isInteger(week)&&week>=1&&week<=9,world=worldForWeek(hasWeek?week:1)
  const mission=missionLines(sections[1].text)
  const percent=progress?.aligned?progressPercent(progress.completed,progress.total):null
  const todayLabel=dayName||lesson.dayLabel
  const prepared=clean||Boolean(g?.source)
  const hallMessage=hallPass.text
  const typing=showTypingReminder(grade)
  const hasAnnouncements=typing||!!song||!!lesson.announcements?.trim()
  return <ProjectorFit enabled={clean}><main className={`lesson-projector lp gd mission-projector${clean?' mission-compact':''}${phase ? ' phase-' + phase : ''}`} style={{'--lp-scale':clean?scale:undefined,'--world-accent':world.accent,'--world-glow':world.glow,'--world-scene':`url(${world.scene})`} as React.CSSProperties}><AutoRefresh seconds={8} />{!clean && nav}
    <header className="mission-hero">
      <div className="mission-brand"><span>THE OASIS PRESENTS</span><div className="mission-logo">DUNGEON <b>404</b></div><small>THE CLASSROOM CRAWL</small></div>
      <div className="mission-hero-body">
        <div><div className="mission-eyebrow">{hasWeek?`WORLD ${world.number} · ${world.name}`:'CLASSROOM CRAWL'} <span>／</span> {grade.toUpperCase()} GRADE MISSION BRIEFING {g?.period? ' · '+g.period.label:activePeriod?.period?' · PERIOD '+activePeriod.period:''}</div>
        <h1>{lesson.title}</h1>{todayLabel&&<div className="mission-day">{todayLabel}</div>}</div>
        <div className="mission-header-status">{!clean&&status}<ProjectorClock/></div>
      </div>
    </header>
    {lesson.location&&<p className="mission-location" role="note">LOCATION UPDATE · Today we meet in <strong>{lesson.location}</strong></p>}
    {phase==='cfu'&&<section className="lp-banner">Check for understanding · answer on your device</section>}
    <div className="mission-layout">
      <div className="mission-primary">
        <section className="mission-panel mission-agenda">
          <h2><span aria-hidden="true">◎</span> Today's Mission <span className="mission-stripes" aria-hidden="true">///</span></h2>
          {mission.length?<ol className={`mission-objectives${mission.length>3?' many':''}`}>{mission.map((line,i)=><li key={i} className={fit(line)}><span className="mission-step" aria-hidden="true">{String(i+1).padStart(2,'0')}</span><span>{line}</span></li>)}</ol>:<p className="mission-empty">Today's plan has not been provided.</p>}
          {lesson.objectives?.trim()&&<p className="mission-objective"><strong>Learning objective</strong> {lesson.objectives}</p>}
        </section>
        <section className={`mission-panel mission-opening ${fit(sections[0].text)}`}>
          {clock}
          <div className="mission-question"><h2><span aria-hidden="true">{written?'⌁':'⌨'}</span> {sections[0].title}</h2><p>{sections[0].text||'—'}</p>{sections[0].note&&<small>{sections[0].note}</small>}{written&&!clock&&<small>{prepared?'No active Bell Work countdown for this period.':'Preview only · countdown begins after publication.'}</small>}</div>
        </section>
        <div className="mission-details">{sections.slice(2).map(s=><SectionCard key={s.key} s={s}/>)}</div>
      </div>
      <aside className="mission-sidebar">
        <section className="mission-panel mission-hall"><h2><span aria-hidden="true">⌁</span> H.A.L.L. Monitor</h2><div className="mission-hall-body"><div className="gd-hall-art"><ProjectorHallAvatar mood={hallPass.mood}/></div><div className="mission-bubble"><p>{hallMessage}</p><small>Ask before you leave.</small></div></div></section>
        <section className="mission-panel mission-progress"><h2>▥ Progress {hasWeek&&<span>Week {week} of 9</span>}</h2>{percent!==null&&progress?.total?<><div className="mission-progress-label"><span>Quarter completion</span><strong>{percent}%</strong></div><div className="mission-meter" role="progressbar" aria-label="Quarter curriculum completion" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><div style={{width:percent+'%'}}/></div><p>{progress.completed} of {progress.total} activities taught</p></>:<p>Curriculum progress not available yet.</p>}{hasWeek&&<div className="mission-weeks" aria-label={`Lesson week ${week} of 9`}>{Array.from({length:9},(_,i)=><span key={i} className={i+1===week?'current':''}>{i+1}</span>)}</div>}</section>
        {hasAnnouncements&&<section className="mission-panel mission-announcements"><h2>◈ Announcements</h2>{typing&&<p><strong>⌨ Typing.com</strong><br/>3 minutes today · 15 minutes per full week</p>}{song&&<p><strong>♫ Weekly song</strong><br/>{String(song.song_title)} · {String(song.artist)}</p>}{lesson.announcements?.trim()&&<p className={fit(lesson.announcements)}>{lesson.announcements}</p>}</section>}
        {gradeClasses.some(c=>c.rankings_enabled)&&<section className="mission-panel mission-rank gd-top3"><h2>◇ {grade} Grade · Top 3</h2>{top.length?<ol>{top.map(r=><li key={r.rank+r.tag}><span className="gd-rank">#{r.rank}</span><span className="gd-tag">{r.tag}</span><span className="gd-xp">{r.xp.toLocaleString('en-US')} XP</span></li>)}</ol>:<p>No XP earned yet this season.</p>}</section>}
        {timers[0]&&<section className="lp-card tone-gold lp-timer"><h2>Mission Timer</h2><MissionTimer classroomId={String(timers[0].classroom_id)} mode="projector"/></section>}
      </aside>
    </div>
    <div className="mission-footer"><span aria-hidden="true">◆</span> BE READY · STAY FOCUSED · ASK FOR HELP AFTER TRYING FIRST <span aria-hidden="true">◆</span></div>
    {!clean&&foot}
  </main></ProjectorFit>
}
