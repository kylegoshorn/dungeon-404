import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { logout } from '@/app/actions/auth'
import { mustChangePassword } from '@/lib/security/accounts'
import { schoolDate, validDate } from '@/lib/season/calendar'
import { eastTimeReady, viewableTeams, teamDay, studentHistory, longDate, formatSchoolTime, safeNext, SUBJECTS, PROGRESS, type ReportRow } from '@/lib/east-time/core'
import '../east-time.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'East Time Team Portal', robots: { index: false } }
type SP = { team?: string; date?: string; q?: string; subject?: string; progress?: string; student?: string; password?: string }

function Report({ r, open }: { r: ReportRow; open?: boolean }) {
  return (
    <details className="et-report panel" open={open}>
      <summary><strong>{r.first_name} {r.last_initial}.</strong> · {r.subjects.join(', ')} · <em>{r.progress}</em> · <span className="dim">submitted {formatSchoolTime(r.submitted_at)}</span></summary>
      <dl className="et-review">
        <dt>Subjects</dt><dd>{r.subjects.join(', ')}</dd>
        <dt>Assignments</dt><dd className="et-pre">{r.assignments}</dd>
        <dt>Accomplishments</dt><dd className="et-pre">{r.accomplishments}</dd>
        <dt>Progress</dt><dd>{r.progress}</dd>
        <dt>Needed assistance?</dt><dd>{r.needed_assistance ? 'Yes' : 'No'}</dd>
        <dt>Requested and received?</dt><dd>{r.assistance}</dd>
        <dt>Work remaining</dt><dd className="et-pre">{r.remaining}</dd>
        <dt>Server timestamp</dt><dd>{formatSchoolTime(r.submitted_at)} (Indianapolis time)</dd>
      </dl>
    </details>
  )
}

export default async function Portal({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const user = await getSessionUser()
  if (!user) {
    const want = safeNext(sp.team ? `/east-time/portal?team=${sp.team}${sp.date ? `&date=${sp.date}` : ''}` : '/east-time/portal')
    redirect(`/east-time/login${want ? `?next=${encodeURIComponent(want)}` : ''}`)
  }
  if (user.role === 'student') redirect('/east-time')
  const db = await getDb()
  if (await mustChangePassword(db, user.id)) redirect('/account')
  const ready = await eastTimeReady(db)
  const teams = ready ? await viewableTeams(db, user) : []
  const team = teams.find(t => t.id === sp.team) ?? teams.find(t => t.active) ?? teams[0]
  const date = sp.date && validDate(sp.date) ? sp.date : schoolDate(new Date())
  const day = team ? await teamDay(db, user, team.id, date) : null
  const needle = (sp.q ?? '').trim().toLowerCase().slice(0, 40)
  const shown = (day?.reports ?? []).filter(r => (!needle || `${r.first_name} ${r.last_initial}`.toLowerCase().includes(needle))
    && (!sp.subject || r.subjects.includes(sp.subject)) && (!sp.progress || r.progress === sp.progress))
  const missing = (day?.missing ?? []).filter(m => !needle || `${m.first_name} ${m.last_initial}`.toLowerCase().includes(needle))
  const history = team && sp.student && /^[0-9a-f-]{36}$/i.test(sp.student) ? await studentHistory(db, user, team.id, sp.student) : null
  const base = team ? `/east-time/portal?team=${team.id}` : '/east-time/portal'
  return (
    <main className="et-main stack">
      <header className="et-head">
        <div><p className="dim">East Time Team Portal · read-only</p><h1>{team?.name ?? 'East Time'}</h1></div>
        <div className="row">
          {user.role !== 'team_teacher' && <Link href="/teacher/east-time" className="btn sm ghost">Manage teams</Link>}
          <Link href="/account" className="btn sm ghost">Password</Link>
          <form action={logout}><button className="btn sm ghost">Sign out</button></form>
        </div>
      </header>
      {sp.password === 'changed' && <p className="notice ok">Password changed.</p>}
      {!ready && <p className="notice warn">East Time is not set up on this server yet.</p>}
      {ready && !team && <p className="notice">You are not assigned to an East Time team yet.</p>}
      {team && day && <>
        <p className="notice" role="note"><strong>Self-reported.</strong> Everything below was written by students about their own East Time work and has not been checked by a teacher. A missing report does not mean the student was absent or did no work.</p>
        <form className="et-filters panel" method="get">
          {teams.length > 1 && <label>Team<select name="team" defaultValue={team.id}>{teams.map(t => <option key={t.id} value={t.id}>{t.name}{t.active ? '' : ' (inactive)'}</option>)}</select></label>}
          {teams.length <= 1 && <input type="hidden" name="team" value={team.id} />}
          <label>Date<input type="date" name="date" defaultValue={date} /></label>
          <label>Search<input name="q" defaultValue={sp.q ?? ''} maxLength={40} placeholder="First name" /></label>
          <label>Subject<select name="subject" defaultValue={sp.subject ?? ''}><option value="">All</option>{SUBJECTS.map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Progress<select name="progress" defaultValue={sp.progress ?? ''}><option value="">All</option>{PROGRESS.map(s => <option key={s}>{s}</option>)}</select></label>
          <button className="btn sm">Show</button>
        </form>
        <h2>{longDate(date)}{!day.instructional && <span className="dim"> · not an East Time day</span>}</h2>
        <div className="et-stats">
          <div className="et-stat"><strong>{day.enrolled}</strong>Students enrolled</div>
          <div className="et-stat"><strong>{day.submitted}</strong>Reports submitted</div>
          <div className="et-stat"><strong>{day.enrolled - day.submitted}</strong>No report submitted</div>
        </div>
        {history ? <section className="stack">
          <p><Link href={`${base}&date=${date}`}>← Back to {longDate(date)}</Link></p>
          <h2>Previous reports · {history[0] ? `${history[0].first_name} ${history[0].last_initial}.` : 'student'}</h2>
          {history.length ? history.map((r, i) => <div key={r.id}><h3>{longDate(r.report_date)}</h3><Report r={r} open={i === 0} /></div>) : <p className="dim">No reports yet.</p>}
        </section> : <>
          <section className="stack">
            <h2>Reports ({shown.length})</h2>
            {shown.length ? shown.map(r => <div key={r.id} className="stack"><Report r={r} /><Link className="dim" href={`${base}&date=${date}&student=${r.user_id}`}>Previous reports for {r.first_name} {r.last_initial}.</Link></div>) : <p className="dim">No reports match.</p>}
          </section>
          <section className="stack">
            <h2>No report submitted ({missing.length})</h2>
            {missing.length ? <ul>{missing.map(m => <li key={m.user_id}>{m.first_name} {m.last_initial}. · <Link className="dim" href={`${base}&date=${date}&student=${m.user_id}`}>previous reports</Link></li>)}</ul> : <p className="dim">Everyone submitted.</p>}
          </section>
        </>}
      </>}
    </main>
  )
}
