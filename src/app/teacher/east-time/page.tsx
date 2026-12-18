import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { schoolDate, validDate } from '@/lib/season/calendar'
import * as et from '@/lib/east-time/core'
import { EtForm } from './et-form'
import { EastDisplay } from '@/components/east-display'
import { Report } from '../../east-time/report'
import '../../east-time/east-time.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'East Time Teams' }
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']] as const
const STATUS: Record<string, string> = {
  pending: 'Queued for the next Apps Script run', claimed: 'Handed to Apps Script, waiting for its result', sent: 'Send request accepted by Gmail (inbox delivery is not confirmed)',
  failed: 'Failed — not sent', uncertain: 'Uncertain — check your Gmail Sent folder', simulated: 'Simulated — nothing sent',
}

const TABS = [['today', 'Today'], ['display', 'Display'], ['history', 'History'], ['manage', 'Manage']] as const
const SECTIONS = [['roster', 'Roster'], ['teachers', 'Core teachers & accounts'], ['team', 'Team settings'], ['email', 'Email settings']] as const
type Tab = (typeof TABS)[number][0]
type Section = (typeof SECTIONS)[number][0]
type SP = { team?: string; date?: string; tab?: string; section?: string; from?: string; to?: string; student?: string; progress?: string; subject?: string; q?: string }
// Earlier links (?tab=roster|teachers|settings) open the matching Manage section.
const LEGACY: Record<string, Section> = { roster: 'roster', teachers: 'teachers', settings: 'team' }
const daysBefore = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10)

export default async function EastTimeAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  if (!(await et.eastTimeReady(db))) return <main className="stack"><h1>East Time</h1><p className="notice warn">East Time needs migration 014 (<code>014_east_time.sql</code>), which is not applied on this database.</p></main>
  await et.expireClaims(db)
  const teams = await et.viewableTeams(db, user)
  const team = teams.find(t => t.id === sp.team) ?? teams.find(t => t.active) ?? teams[0]
  const tab: Tab = sp.tab && LEGACY[sp.tab] ? 'manage' : TABS.some(([k]) => k === sp.tab) ? sp.tab as Tab : 'today'
  const section: Section = sp.tab && LEGACY[sp.tab] ? LEGACY[sp.tab] : SECTIONS.some(([k]) => k === sp.section) ? sp.section as Section : 'roster'

  if (tab === 'display' && !team) {
    const date = schoolDate(new Date())
    return <main className="stack et-workspace"><nav className="subnav"><Link href="/teacher/east-time">Today</Link><Link href="/teacher/east-time?tab=display" aria-current="page">Display</Link></nav><EastDisplay storageKey={`d404.east-display.v1:${user.id}:preview`} projectorStorageKey={'d404.projector.v1:'+user.id} projectorTeamId={null} teamName="Team Stanford" date={date} instructional={et.isoWeekday(date) <= 5} projectorHref="/display/east-time" /></main>
  }
  // No team yet: one simple onboarding step instead of every setting at once.
  if (!team) return (
    <main className="stack et-workspace">
      <header className="page-head"><div><div className="kicker">East Time</div><h1>Create your first team</h1>
        <p className="muted">East Time is a short daily study-hall report. Students say what they worked on; the team’s core teachers read the reports in a read-only portal. It is separate from Bell Work, attendance, grades and XP.</p></div></header>
      <Link className="btn ghost" href="/teacher/east-time?tab=display">Preview East Time projector</Link>
      <section className="panel stack et-onboard">
        <ol className="onboard-steps"><li><strong>Name the team</strong> (for example, Team Stanford).</li><li>Add students to the roster.</li><li>Add the four core teachers and create their portal accounts.</li></ol>
        <EtForm kind="team.create" className="row"><label>Team name<input name="name" required maxLength={60} placeholder="Team Stanford" /></label><button className="btn primary">Create team</button></EtForm>
      </section>
    </main>)

  const today = schoolDate(new Date())
  const date = sp.date && validDate(sp.date) ? sp.date : today
  const link = (t: Tab | Section, extra = '') => `/teacher/east-time?team=${team.id}${t === 'today' ? '' : SECTIONS.some(([k]) => k === t) ? `&tab=manage&section=${t}` : `&tab=${t}`}${extra}`
  const owner = team.owner_id

  return (
    <main className="stack et-workspace">
      <header className="page-head"><div><div className="kicker">East Time · study-hall reports</div><h1>{team.name}{team.active ? '' : ' (inactive)'}</h1></div>
        {teams.length > 1 && <nav className="row" aria-label="Team">{teams.map(t => <Link key={t.id} href={`/teacher/east-time?team=${t.id}${tab === 'today' ? '' : `&tab=${tab}`}`} aria-current={t.id === team.id ? 'page' : undefined} className={`btn sm ${t.id === team.id ? 'primary' : 'ghost'}`}>{t.name}</Link>)}</nav>}
      </header>
      <nav className="subnav" aria-label="East Time sections">{TABS.map(([k, l]) => <Link key={k} href={link(k)} aria-current={k === tab ? 'page' : undefined}>{l}</Link>)}</nav>
      {tab === 'today' && <TodayTab user={user} team={team} date={date} link={link} />}
      {tab === 'display' && <EastDisplay storageKey={`d404.east-display.v1:${user.id}:${team.id}`} projectorStorageKey={'d404.projector.v1:'+user.id} projectorTeamId={team.id} teamName={team.name} date={date} instructional={team.active && et.isInstructional(team, date)} projectorHref={`/display/east-time?team=${team.id}&date=${date}`} />}
      {tab === 'history' && <HistoryTab user={user} team={team} sp={sp} today={today} />}
      {tab === 'manage' && <>
        <nav className="subnav sub2" aria-label="Manage East Time">{SECTIONS.map(([k, l]) => <Link key={k} href={link(k)} aria-current={k === section ? 'page' : undefined}>{l}</Link>)}</nav>
        {section === 'roster' && <RosterTab user={user} team={team} owner={owner} />}
        {section === 'teachers' && <TeachersTab team={team} owner={owner} />}
        {section === 'team' && <TeamSettings team={team} />}
        {section === 'email' && <EmailSettings user={user} team={team} />}
      </>}
    </main>
  )
}

type U = Awaited<ReturnType<typeof requireStaff>>

async function TodayTab({ user, team, date, link }: { user: U; team: et.Team; date: string; link: (t: Tab | Section, extra?: string) => string }) {
  const db = await getDb()
  const day = await et.teamDay(db, user, team.id, date)
  const [note] = await db.query<{ status: string }>('select status from east_time_notifications where team_id = $1 and report_date = $2 order by created_at desc limit 1', [team.id, date])
  const mail = await et.mailConfig(db)
  return <>
    <section className="panel stack">
      <form className="row" method="get"><input type="hidden" name="team" value={team.id} /><label>Date <input type="date" name="date" defaultValue={date} /></label><button className="btn sm ghost">Show</button>
        <span className="muted">{et.longDate(date)}</span></form>
      {!day.instructional && <p className="notice">Not an East Time day for this team.</p>}
      <div className="et-stats" role="status">
        <div className="et-stat"><strong>{day.enrolled}</strong>Enrolled</div>
        <div className="et-stat"><strong>{day.submitted}</strong>Submitted</div>
        <div className="et-stat"><strong>{day.enrolled - day.submitted}</strong>Missing</div>
      </div>
      {day.enrolled === 0 && <p>No students yet. <Link href={link('roster')}>Add students in Manage → Roster →</Link></p>}
    </section>
    <section className="stack" aria-label="Student reports">
      <h2>What students accomplished</h2>
      {day.reports.length ? <table className="et-table et-glance"><thead><tr><th>Student</th><th>Accomplished</th><th>Progress</th><th>Help</th></tr></thead><tbody>
        {day.reports.map(r => <tr key={r.id}><td>{r.first_name} {r.last_initial}.</td><td className="et-pre">{r.accomplishments}</td><td>{r.progress}</td><td>{r.needed_assistance ? r.assistance : '—'}</td></tr>)}
      </tbody></table> : <p className="muted">No reports for this date yet.</p>}
      {day.reports.length > 0 && <details className="more"><summary>Full responses ({day.reports.length})</summary><div className="stack">{day.reports.map(r => <Report key={r.id} r={r} />)}</div></details>}
      {day.missing.length > 0 && <p><strong>Missing:</strong> {day.missing.map(m => `${m.first_name} ${m.last_initial}.`).join(', ')}</p>}
    </section>
    <section className="panel stack">
      <h2>Daily notification</h2>
      <p>{note ? STATUS[note.status] ?? note.status : 'Nothing queued for this date.'} · Email sending is <strong>{mail.enabled ? 'on' : 'off'}</strong>.</p>
      <div className="row">
        <EtForm kind="notify.simulate" team={team.id} className="row"><input type="hidden" name="date" value={date} /><button className="btn sm ghost">Simulate today’s email</button></EtForm>
        <Link className="btn sm ghost" href={link('email')}>Email settings and history</Link>
      </div>
    </section>
  </>
}

async function RosterTab({ user, team, owner }: { user: U; team: et.Team; owner: string }) {
  const db = await getDb()
  const candidates = await db.query<{ user_id: string; real_name: string; crawler_name: string; classroom: string }>(
    `select s.user_id, s.real_name, s.crawler_name, c.name as classroom from students s join classrooms c on c.id = s.classroom_id join app_users u on u.id = s.user_id and u.active
     where ($1 or c.teacher_id = $2) and not exists (select 1 from east_time_members m where m.team_id = $3 and m.user_id = s.user_id and m.active)
     order by c.name, s.real_name limit 400`, [user.role === 'admin', owner, team.id])
  const members = await db.query<{ user_id: string; first_name: string; last_initial: string; username: string; cs: boolean }>(
    `select m.user_id, m.first_name, m.last_initial, u.username, exists (select 1 from students s where s.user_id = m.user_id) as cs
     from east_time_members m join app_users u on u.id = m.user_id where m.team_id = $1 and m.active order by lower(m.first_name), m.last_initial`, [team.id])
  return <>
    <section className="panel stack">
      <h2>Roster ({members.length})</h2>
      {members.length ? <table className="et-table"><thead><tr><th>Student</th><th>Sign-in</th><th></th></tr></thead><tbody>
        {members.map(m => <tr key={m.user_id}><td>{m.first_name} {m.last_initial}.</td><td>{m.cs ? 'Computer Science account' : <>East Time only · sign-in name <code>{m.username}</code> · account ID <code className="dim">{m.user_id}</code></>}</td>
          <td><div className="row">{!m.cs && <EtForm kind="member.code" team={team.id} confirm="Issue a new access code? The student's old code stops working."><input type="hidden" name="student" value={m.user_id} /><button className="btn sm ghost">New access code</button></EtForm>}<EtForm kind="member.remove" team={team.id} confirm="Remove this student from East Time? Past reports are kept."><input type="hidden" name="student" value={m.user_id} /><button className="btn sm ghost">Remove</button></EtForm></div></td></tr>)}
      </tbody></table> : <p className="muted">No students yet. Add them below.</p>}
      <p className="small muted">East Time-only students sign in on the main page with their sign-in name and access code. Computer Science students’ access codes are managed in Student Accounts.</p>
    </section>
    <section className="panel stack">
      <h2>Add a student</h2>
      <EtForm kind="member.existing" team={team.id} className="row">
        <label>Computer Science student<select name="student" required defaultValue=""><option value="" disabled>Choose…</option>{candidates.map(c => <option key={c.user_id} value={c.user_id}>{c.classroom} · {c.real_name} ({c.crawler_name})</option>)}</select></label>
        <label>First name <span className="dim">(if needed)</span><input name="firstName" maxLength={40} /></label><label>Last initial<input name="lastInitial" maxLength={2} size={2} /></label>
        <button className="btn sm">Add</button>
      </EtForm>
      <details><summary>Create an East Time-only student</summary>
        <EtForm kind="member.new" team={team.id} className="row">
          <label>First name<input name="firstName" required maxLength={40} /></label><label>Last initial<input name="lastInitial" required maxLength={2} size={2} /></label>
          <button className="btn sm">Create account</button>
        </EtForm></details>
    </section>
  </>
}

async function TeachersTab({ team, owner }: { team: et.Team; owner: string }) {
  const db = await getDb()
  const mail = await et.mailConfig(db)
  const teachers = await db.query<{ id: string; display_name: string; email: string; user_id: string | null; username: string | null; active: boolean | null; must: boolean | null }>(
    `select e.id, e.display_name, e.email, e.user_id, u.username, u.active, (to_jsonb(u)->>'must_change_password')::boolean as must
     from east_time_teachers e left join app_users u on u.id = e.user_id where e.owner_id = $1 order by e.display_name`, [owner])
  const assigned = Object.fromEntries((await db.query<{ subject: string; teacher_id: string }>('select subject, teacher_id from east_time_team_teachers where team_id = $1', [team.id])).map(r => [r.subject, r.teacher_id]))
  return <>
    <section className="panel stack">
      <h2>Core teachers</h2>
      <p className="small muted">Core teachers have read-only access to this team’s reports. They keep using their own announcement slide.</p>
      <EtForm kind="team.assign" team={team.id}>
        <div className="et-assign">{et.CORE_SUBJECTS.map(s => <label key={s}>{s}<select name={`t:${s}`} defaultValue={assigned[s] ?? ''}><option value="">— not assigned —</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select></label>)}</div>
        <button className="btn sm">Save assignments</button>
      </EtForm>
    </section>
    <section className="panel stack">
      <h2>Portal accounts</h2>
      <table className="et-table"><thead><tr><th>Teacher</th><th>Account</th><th></th></tr></thead><tbody>
        {teachers.map(t => <tr key={t.id}><td>{t.display_name}<div className="dim">{t.email}</div></td>
          <td>{t.user_id ? <>{t.username} · {t.active ? 'active' : 'disabled'}{t.must ? ' · must change password' : ''}</> : <span className="dim">none</span>}</td>
          <td><div className="row">{!t.user_id ? <EtForm kind="account.create"><input type="hidden" name="teacher" value={t.id} /><button className="btn sm">Create account</button></EtForm> : <>
            <EtForm kind="account.reset" confirm="Issue a new temporary password and sign this teacher out?"><input type="hidden" name="teacher" value={t.id} /><button className="btn sm ghost">Reset password</button></EtForm>
            <EtForm kind={t.active ? 'account.disable' : 'account.enable'}><input type="hidden" name="teacher" value={t.id} /><button className="btn sm ghost">{t.active ? 'Disable' : 'Enable'}</button></EtForm></>}</div></td></tr>)}
        {!teachers.length && <tr><td colSpan={3} className="dim">Add the team’s core teachers below.</td></tr>}
      </tbody></table>
      <EtForm kind="teacher.save" className="row"><label>Name<input name="name" required maxLength={80} placeholder="Ms. Rivera" /></label><label>School email<input name="email" type="email" required maxLength={120} placeholder={`name@${mail.allowed_domain ?? 'school.org'}`} /></label><button className="btn sm">Add teacher</button></EtForm>
    </section>
  </>
}

async function HistoryTab({ user, team, sp, today }: { user: U; team: et.Team; sp: SP; today: string }) {
  const db = await getDb()
  const to = sp.to && validDate(sp.to) ? sp.to : today
  const from = sp.from && validDate(sp.from) ? sp.from : daysBefore(to, 13)
  const members = await db.query<{ user_id: string; first_name: string; last_initial: string }>('select user_id, first_name, last_initial from east_time_members where team_id = $1 order by lower(first_name), last_initial', [team.id])
  const rows = await et.teamHistory(db, user, team.id, from, to, { student: sp.student, progress: sp.progress, subject: sp.subject, q: sp.q })
  return <section className="stack">
    <form className="row panel" method="get"><input type="hidden" name="team" value={team.id} /><input type="hidden" name="tab" value="history" />
      <label>From<input type="date" name="from" defaultValue={from} /></label><label>To<input type="date" name="to" defaultValue={to} /></label>
      <label>Student<select name="student" defaultValue={sp.student ?? ''}><option value="">All students</option>{members.map(m => <option key={m.user_id} value={m.user_id}>{m.first_name} {m.last_initial}.</option>)}</select></label>
      <label>Search<input type="search" name="q" defaultValue={sp.q ?? ''} maxLength={40} placeholder="Student name" /></label>
      <label>Subject<select name="subject" defaultValue={sp.subject ?? ''}><option value="">All</option>{et.SUBJECTS.map(x => <option key={x}>{x}</option>)}</select></label>
      <label>Progress<select name="progress" defaultValue={sp.progress ?? ''}><option value="">All</option>{et.PROGRESS.map(p => <option key={p}>{p}</option>)}</select></label>
      <button className="btn sm">Show reports</button></form>
    <p className="muted">{rows.length} report{rows.length === 1 ? '' : 's'}{rows.length === 300 ? ' (first 300; narrow the dates)' : ''}</p>
    {rows.map((r, i) => <div key={r.id}>{(i === 0 || rows[i - 1].report_date !== r.report_date) && <h3>{et.longDate(r.report_date)}</h3>}<Report r={r} /></div>)}
  </section>
}

function TeamSettings({ team }: { team: et.Team }) {
  return <>
    <section className="panel stack">
      <h2>Team</h2>
      <EtForm kind="team.update" team={team.id}>
        <label>Team name<input name="name" defaultValue={team.name} maxLength={60} required /></label>
        <fieldset><legend>Instructional days</legend><div className="row">{DAYS.map(([n, l]) => <label key={n} className="et-choice"><input type="checkbox" name="weekdays" value={n} defaultChecked={team.weekdays.includes(n)} /> {l}</label>)}</div></fieldset>
        <label>Holidays and cancelled days <span className="dim">(YYYY-MM-DD, separated by commas)</span><textarea name="holidays" rows={2} defaultValue={team.holidays.join(', ')} /></label>
        <div className="row">
          <label>Report deadline<input type="time" name="deadline" defaultValue={team.report_deadline} required /></label>
          <label>Daily email time<input type="time" name="notifyTime" defaultValue={team.notify_time} required /></label>
        </div>
        <label className="et-choice"><input type="checkbox" name="copyOwner" defaultChecked={team.copy_owner} /> Send me a copy of the daily email</label>
        <label className="et-choice"><input type="checkbox" name="emailEnabled" defaultChecked={team.email_enabled} /> Daily email on for this team</label>
        <label className="et-choice"><input type="checkbox" name="active" defaultChecked={team.active} /> Team active</label>
        <button className="btn sm">Save team settings</button>
      </EtForm>
      <details><summary>Create another team</summary>
        <EtForm kind="team.create" className="row"><label>New team name<input name="name" required maxLength={60} /></label><button className="btn sm">Create team</button></EtForm></details>
    </section>

  </>
}

async function EmailSettings({ user, team }: { user: U; team: et.Team }) {
  const db = await getDb()
  const mail = await et.mailConfig(db)
  const keyReady = await et.hasMailKey(db)
  const [{ count: recipientCount }] = await db.query<{ count: number }>(
    "select count(distinct lower(e.email))::int as count from east_time_team_teachers tt join east_time_teachers e on e.id = tt.teacher_id where tt.team_id = $1 and right(lower(e.email),length($2)+1) = '@' || $2", [team.id, mail.allowed_domain ?? ''])
  const preview = et.notificationText(team, schoolDate(new Date()), { enrolled: 25, submitted: 22 }, 'https://dungeon-404.vercel.app', 'Mr. Goshorn')
  const notes = await db.query<{ id: string; report_date: string; status: string; recipients: string[]; error: string | null; attempts: number; quota_remaining: number | null }>(
    'select id, report_date::text, status, recipients, error, attempts, quota_remaining from east_time_notifications where team_id = $1 order by report_date desc limit 15', [team.id])
  return <>
    <section className="panel stack">
      <h2>Daily email automation</h2>
      <p>Sending <strong>{mail.enabled ? 'ON' : 'OFF'}</strong> · team email {team.email_enabled ? 'on' : 'off'} · {recipientCount} approved staff recipient{recipientCount === 1 ? '' : 's'}</p>
      <p className="dim">Scheduled for {team.notify_time.slice(0, 5)} Eastern on the team's instructional days. The school Apps Script checks every 15 minutes after setup; send time is approximate.</p>
      {user.isDemo && <p className="notice warn">This is a demonstration account. Use the sample preview; live sending requires a real teacher account.</p>}
      <details open={!mail.enabled || !keyReady || !team.email_enabled || recipientCount === 0}><summary><strong>Setup checklist</strong></summary>
        <ol className="onboard-steps">
          <li>Record district approval and the school domain below, and save with live sending off. {mail.district_approved && mail.allowed_domain ? '✓' : ''}</li>
          <li><Link href={`/teacher/east-time?team=${team.id}&tab=manage&section=teachers`}>Assign the core teachers</Link> who should receive the report. ({recipientCount} approved staff)</li>
          <li><Link href={`/teacher/east-time?team=${team.id}&tab=manage&section=team`}>Set the daily email time and holidays</Link>, and turn this team's daily email on.</li>
          <li>Create a connection key below. {keyReady ? '✓ Key exists' : 'Not yet created'}</li>
          <li><a href="https://script.google.com/" target="_blank" rel="noreferrer">Open Google Apps Script in your school account</a>, create a project, and paste the <a href="/east-time-mailer.txt" target="_blank" rel="noreferrer">updated mailer script</a> into Code.gs.</li>
          <li>In Project Settings → Script properties, set <code>D404_URL</code> to <code>https://dungeon-404.vercel.app</code> and <code>D404_KEY</code> to the private connection key.</li>
          <li>Run <code>installEastTimeTrigger</code> once and authorize it. It verifies the connection and installs the automatic check without sending an email.</li>
          <li>Return here and turn live sending on only when everything is ready. The notification history below shows the first send result.</li>
        </ol>
      </details>
      <div className="stack">
        <p className="dim">One email per team per instructional day. No student names or answers are included; authorized staff access the reports through the secure link. Sent by MailApp from your school Google account.</p>
        <EtForm kind="mail.settings">
          <label>Approved school email domain<input name="domain" defaultValue={mail.allowed_domain ?? ''} placeholder="myschool.org" maxLength={80} /></label>
          <label className="et-choice"><input type="checkbox" name="approved" defaultChecked={mail.district_approved} /> The district authorized this Apps Script MailApp use</label>
          <label>Approval note <span className="dim">(who approved, when)</span><input name="note" defaultValue={mail.approved_note ?? ''} maxLength={200} /></label>
          <label className="et-choice"><input type="checkbox" name="enabled" defaultChecked={mail.enabled} disabled={user.isDemo} /> Live sending on {user.isDemo && <span className="dim">(not available in the demonstration)</span>}</label>
          <button className="btn sm">Save mail settings</button>
        </EtForm>
        <EtForm kind="mail.key" confirm="Create a new connection key? The old key stops working immediately."><button className="btn sm ghost">{keyReady ? 'Replace connection key' : 'Create connection key'}</button></EtForm>
      </div>
    </section>

    <section className="panel stack">
      <h2>Email design preview</h2>
      <p className="dim">Sample data only · no email will be sent.</p>
      <div className="dim">Subject: {preview.subject}</div>
      <iframe title="Sample East Time email" srcDoc={preview.htmlBody} sandbox="" tabIndex={-1} style={{ width: '100%', maxWidth: 660, height: 610, border: '1px solid #7c7067', borderRadius: 8, background: '#f5f2ed', pointerEvents: 'none' }} />
      <details><summary>Plain text version</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{preview.body}</pre></details>
    </section>

    <details className="panel">
      <summary><strong>Notification history</strong> ({notes.length})</summary>
      <div className="stack">
        <EtForm kind="notify.queue" team={team.id} className="row" confirm="Queue a real email for the next Apps Script run?"><label>Send for date<input type="date" name="date" defaultValue={schoolDate(new Date())} /></label><button className="btn sm" disabled={!mail.enabled || user.isDemo}>Queue email</button></EtForm>
        <table className="et-table"><thead><tr><th>Date</th><th>Status</th><th>Recipients</th><th></th></tr></thead><tbody>
          {notes.map(n => <tr key={n.id}><td>{n.report_date}</td><td>{STATUS[n.status] ?? n.status}{n.error && <div className="dim">{n.error}</div>}{n.quota_remaining != null && <div className="dim">MailApp quota left: {n.quota_remaining}</div>}<div className="dim">Attempts: {n.attempts}</div></td><td>{n.recipients.length}</td>
            <td>{n.status === 'failed' && <EtForm kind="notify.retry"><input type="hidden" name="id" value={n.id} /><button className="btn sm">Retry</button></EtForm>}
              {n.status === 'uncertain' && <div className="row"><EtForm kind="notify.was-sent"><input type="hidden" name="id" value={n.id} /><button className="btn sm ghost">It was sent</button></EtForm><EtForm kind="notify.not-sent"><input type="hidden" name="id" value={n.id} /><button className="btn sm ghost">It was not sent</button></EtForm></div>}</td></tr>)}
          {!notes.length && <tr><td colSpan={4} className="dim">No notifications yet.</td></tr>}
        </tbody></table>
      </div>
    </details>
  </>
}
