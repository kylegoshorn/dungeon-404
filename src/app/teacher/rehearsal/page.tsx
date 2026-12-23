import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { schoolDate } from '@/lib/season/calendar'
import { rehearse } from '@/lib/rehearsal/server'
import { GameError } from '@/lib/game/engine'
import { rehearsalClock, CLOCK_MOMENTS } from '@/lib/rehearsal/clock'
import { ClockControls } from './clock-controls'
import './rehearsal.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Rehearsal' }
const time = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Indiana/Indianapolis' }) : '—'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const classes = await staffClassrooms(db, user)
  const classId = classes.some(c => String(c.id) === sp.c) ? sp.c! : String(classes[0]?.id ?? '')
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? '') ? sp.d! : schoolDate(new Date())
  const xp = Math.max(0, Math.floor(Number(sp.xp ?? 0) || 0))
  let r: Awaited<ReturnType<typeof rehearse>> | null = null, error: string | null = null
  if (classId) try { r = await rehearse(db, user, { classroomId: classId, date, xp }) } catch (e) { error = e instanceof GameError ? e.message : 'This rehearsal could not be prepared.' }
  const bell = r?.bell as { ok: boolean; reason?: string; type?: string; opensAt?: string; bell?: string; deadline?: string; closesAt?: string } | undefined
  const clock = rehearsalClock()?.read() ?? null
  return <div className="stack rehearsal">
    {clock && <ClockControls state={clock} date={schoolDate(new Date(clock.now))} classes={classes.map(c => ({ id: String(c.id), name: String(c.name) }))} selected={classId} moments={Object.entries(CLOCK_MOMENTS)} />}
    <h1>{clock ? 'Preview a school day' : 'Rehearsal'}</h1>
    <div className="rehearsal-banner" role="status"><strong>REHEARSAL · nothing is saved</strong> Read-only preview. Quarter dates, students, XP, grading, pacing, notifications and projectors are not changed or contacted.</div>
    <p className="muted">Pick any date and class to see what Dungeon 404 would do that day, without changing real quarter dates. For hands-on practice with fictional students (launching CFU, Bell Work, onboarding), use the local rehearsal sandbox described below.</p>
    <form className="row wrap rehearsal-form" method="get">
      <label>Class <select name="c" defaultValue={classId}>{classes.map(c => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
      <label>Instructional date <input type="date" name="d" defaultValue={date} required /></label>
      <label>Sample student XP <input type="number" name="xp" min={0} max={1000000} defaultValue={xp} /></label>
      <button className="btn primary">Rehearse this day</button>
    </form>
    {error && <p className="notice warn">{error}</p>}
    {r && <div className="rehearsal-grid">
      <section className="card stack"><h2>The day</h2>
        <p><strong>{r.weekday}</strong> · {r.classroom.name}</p>
        <p>{r.quarter ? <>{r.quarter.name} ({r.quarter.starts_on} → {r.quarter.ends_on}){r.quarter.contains ? '' : <strong> · outside this quarter</strong>}</> : 'No quarter is planned for this class yet.'}</p>
        <p>{r.instructional === null ? 'No pacing calendar yet.' : r.instructional ? `Instructional day ${r.dayNumber} of the quarter.` : r.holiday ? 'Day off (holiday or closure).' : 'Not an instructional day.'}</p>
      </section>
      <section className="card stack"><h2>{r.sixth ? 'Opening (Typing.com)' : 'Bell Work'}</h2>
        {r.sixth ? <p>6th grade opens with Typing.com; Bell Work is not used.</p>
          : bell?.ok ? <><p><strong>{bell.type === 'wednesday' ? 'Wednesday schedule' : bell.type === 'delay' ? 'Two-hour delay' : 'Standard schedule'}</strong></p>
              <p>Opens {time(bell.opensAt)} · bell {time(bell.bell)} · on time until {time(bell.deadline)} · closes {time(bell.closesAt)}</p></>
          : <p>No Bell Work: {bell?.reason}</p>}
      </section>
      <section className="card stack"><h2>Morning Setup · lesson</h2>
        {r.lesson ? <><p><strong>{r.lesson.label}</strong> <span className="chip">{r.lesson.source} version</span></p>
          {r.lesson.fields && <><p><strong>{r.lesson.fields.title}</strong></p>{r.lesson.fields.objective && <p>Objective: {r.lesson.fields.objective}</p>}
            {r.lesson.fields.opening && <p>Opening: {r.lesson.fields.opening}</p>}{r.lesson.fields.agenda && <p className="pre">Agenda: {r.lesson.fields.agenda}</p>}</>}
          <p className="small muted">The classroom display would show this lesson. Open <Link href="/teacher/display">Morning Setup</Link> on the real day to lock it in.</p></>
          : <p>No lesson is planned for this date.</p>}
      </section>
      <section className="card stack"><h2>CFU for this lesson</h2>
        {r.cfu.length ? r.cfu.map(l => <div key={l.lesson}><p><strong>{l.lesson}</strong></p><ol>{l.questions.map(q => <li key={q.order}>{q.prompt} <span className="dim">({q.kind})</span></li>)}</ol></div>)
          : <p>No CFU lesson is linked to this day's lesson.</p>}
        <p className="small muted">Preview only: nothing is launched, so no class or projector sees it.</p>
      </section>
      <section className="card stack"><h2>Student progression</h2>
        <p>A student with <strong>{r.progression.xp} XP</strong> would be <strong>level {r.progression.level}</strong>{r.progression.nextLevelAt !== null ? ` (next level at ${r.progression.nextLevelAt} XP)` : ' (maximum level)'}.</p>
        <p>Races unlock at level {r.progression.raceUnlockLevel}: {r.progression.raceUnlocked ? 'unlocked' : 'still locked'}. (Administrator setting.)</p>
      </section>
      <section className="card stack"><h2>Student onboarding</h2>
        <ol><li>On the class iPad the student opens <em>Create Your Crawler</em> (<code>/join</code>).</li><li>Enters first name, last initial, the six-character class code and a six-digit PIN (twice).</li><li>You approve the request in Enrollment; the iPad shows the approval.</li><li>The student signs in with first name, last initial and PIN, then creates their character (they may trade the starting crawler name once).</li></ol>
        <p className="small muted">To click through these screens with a fictional student, use the local sandbox.</p>
      </section>
    </div>}
    <section className="card stack"><h2>Hands-on rehearsal: the local sandbox</h2>
      <p>On a Mac with the project checked out, run <code>scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z</code> and open <code>http://127.0.0.1:3098</code>. It starts a separate copy of Dungeon 404 on your computer with fictional students, its own database and a clock set to the date you give, so you can launch CFU, run Bell Work, enroll a fictional student and award XP freely. Inside the sandbox this page also has a clock control: jump to a class, move forward, or pause, without restarting. For an iPad, start it with <code>LAN=1</code> and use the <code>https://</code> address it prints; a plain <code>http://</code> address cannot keep an iPad signed in. It refuses to start if a hosted database is configured, and it never touches the real site.</p>
    </section>
  </div>
}
