import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { schoolDate, validDate } from '@/lib/season/calendar'
import * as et from '@/lib/east-time/core'
import { EtForm } from './et-form'
import '../../east-time/east-time.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'East Time Teams' }
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']] as const
const STATUS: Record<string, string> = {
  pending: 'Queued for the next Apps Script run', claimed: 'Handed to Apps Script, waiting for its result', sent: 'Send request accepted by Gmail (inbox delivery is not confirmed)',
  failed: 'Failed — not sent', uncertain: 'Uncertain — check your Gmail Sent folder', simulated: 'Simulated — nothing sent',
}

export default async function EastTimeAdmin({ searchParams }: { searchParams: Promise<{ team?: string; date?: string }> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  if (!(await et.eastTimeReady(db))) return <main className="stack"><h1>East Time Teams</h1><p className="notice warn">East Time needs migration 014 (<code>014_east_time.sql</code>), which is not applied on this database. It is separate from Phase 2 and needs its own approval.</p></main>
  await et.expireClaims(db)
  const teams = await et.viewableTeams(db, user)
  const team = teams.find(t => t.id === sp.team) ?? teams.find(t => t.active) ?? teams[0]
  const today = schoolDate(new Date())
  const date = sp.date && validDate(sp.date) ? sp.date : today
  const mail = await et.mailConfig(db)
  const keyReady = await et.hasMailKey(db)
  const owner = team?.owner_id ?? user.id
  const teachers = await db.query<{ id: string; display_name: string; email: string; user_id: string | null; username: string | null; active: boolean | null; must: boolean | null }>(
    `select e.id, e.display_name, e.email, e.user_id, u.username, u.active, (to_jsonb(u)->>'must_change_password')::boolean as must
     from east_time_teachers e left join app_users u on u.id = e.user_id where e.owner_id = $1 order by e.display_name`, [owner])
  const assigned = team ? Object.fromEntries((await db.query<{ subject: string; teacher_id: string }>('select subject, teacher_id from east_time_team_teachers where team_id = $1', [team.id])).map(r => [r.subject, r.teacher_id])) : {}
  const day = team ? await et.teamDay(db, user, team.id, date) : null
  const candidates = team ? await db.query<{ user_id: string; real_name: string; crawler_name: string; classroom: string }>(
    `select s.user_id, s.real_name, s.crawler_name, c.name as classroom from students s join classrooms c on c.id = s.classroom_id join app_users u on u.id = s.user_id and u.active
     where ($1 or c.teacher_id = $2) and not exists (select 1 from east_time_members m where m.team_id = $3 and m.user_id = s.user_id and m.active)
     order by c.name, s.real_name limit 400`, [user.role === 'admin', owner, team.id]) : []
  const members = team ? await db.query<{ user_id: string; first_name: string; last_initial: string; username: string; cs: boolean }>(
    `select m.user_id, m.first_name, m.last_initial, u.username, exists (select 1 from students s where s.user_id = m.user_id) as cs
     from east_time_members m join app_users u on u.id = m.user_id where m.team_id = $1 and m.active order by lower(m.first_name), m.last_initial`, [team.id]) : []
  const notes = team ? await db.query<{ id: string; report_date: string; status: string; recipients: string[]; error: string | null; attempts: number; quota_remaining: number | null; finished_at: string | null }>(
    'select id, report_date::text, status, recipients, error, attempts, quota_remaining, finished_at::text from east_time_notifications where team_id = $1 order by report_date desc limit 15', [team.id]) : []
  const portal = team ? `/east-time/portal?team=${team.id}&date=${date}` : '/east-time/portal'
  return (
    <main className="stack">
      <h1>East Time Teams</h1>
      <p className="dim">Study-hall accountability reports. Self-reported by students. No XP, grades, attendance or Bell Work. Core teachers get a read-only portal and one short daily email per team.</p>

      <section className="panel stack">
        <h2>Teams</h2>
        <div className="row">{teams.map(t => <Link key={t.id} href={`/teacher/east-time?team=${t.id}`} className={`btn sm ${t.id === team?.id ? 'primary' : 'ghost'}`}>{t.name}{t.active ? '' : ' (inactive)'}</Link>)}</div>
        <EtForm kind="team.create" className="row"><label>New team<input name="name" required maxLength={60} placeholder="Team Stanford" /></label><button className="btn sm">Create team</button></EtForm>
      </section>

      {team && day && <>
        <section className="panel stack">
          <h2>{team.name} · {et.longDate(date)}</h2>
          <form className="row" method="get"><input type="hidden" name="team" value={team.id} /><label>Date <input type="date" name="date" defaultValue={date} /></label><button className="btn sm ghost">Show</button></form>
          <div className="et-stats">
            <div className="et-stat"><strong>{day.enrolled}</strong>Enrolled</div>
            <div className="et-stat"><strong>{day.submitted}</strong>Submitted</div>
            <div className="et-stat"><strong>{day.enrolled - day.submitted}</strong>No report</div>
          </div>
          {!day.instructional && <p className="notice">Not an East Time day for this team.</p>}
          <p><strong>Submitted:</strong> {day.reports.map(r => `${r.first_name} ${r.last_initial}.`).join(', ') || '—'}</p>
          <p><strong>No report:</strong> {day.missing.map(m => `${m.first_name} ${m.last_initial}.`).join(', ') || '—'}</p>
          <p><Link className="btn sm" href={portal}>Read full responses and history in the portal →</Link></p>
        </section>

        <section className="panel stack">
          <h2>Daily email notification</h2>
          <p className="dim">One email per team per instructional day to the four core teachers (plus an optional copy to you): counts and a sign-in link only — no student names or answers.</p>
          <div className="row">
            <EtForm kind="notify.simulate" team={team.id} className="row"><input type="hidden" name="date" value={date} /><button className="btn sm ghost">Simulate for {date}</button></EtForm>
            <EtForm kind="notify.queue" team={team.id} className="row" confirm="Queue a real email for the next Apps Script run?"><input type="hidden" name="date" value={date} /><button className="btn sm" disabled={!mail.enabled || user.isDemo}>Send for {date}</button></EtForm>
          </div>
          <table className="et-table"><thead><tr><th>Date</th><th>Status</th><th>Recipients</th><th></th></tr></thead><tbody>
            {notes.map(n => <tr key={n.id}><td>{n.report_date}</td><td>{STATUS[n.status] ?? n.status}{n.error && <div className="dim">{n.error}</div>}{n.quota_remaining != null && <div className="dim">MailApp quota left: {n.quota_remaining}</div>}<div className="dim">Attempts: {n.attempts}</div></td><td>{n.recipients.length}</td>
              <td>{n.status === 'failed' && <EtForm kind="notify.retry"><input type="hidden" name="id" value={n.id} /><button className="btn sm">Retry</button></EtForm>}
                {n.status === 'uncertain' && <div className="row"><EtForm kind="notify.was-sent"><input type="hidden" name="id" value={n.id} /><button className="btn sm ghost">It was sent</button></EtForm><EtForm kind="notify.not-sent"><input type="hidden" name="id" value={n.id} /><button className="btn sm ghost">It was not sent</button></EtForm></div>}</td></tr>)}
            {!notes.length && <tr><td colSpan={4} className="dim">No notifications yet.</td></tr>}
          </tbody></table>
        </section>

        <section className="panel stack">
          <h2>Team settings</h2>
          <EtForm kind="team.update" team={team.id}>
            <label>Team name<input name="name" defaultValue={team.name} maxLength={60} required /></label>
            <fieldset><legend>Instructional weekdays</legend><div className="row">{DAYS.map(([n, l]) => <label key={n} className="et-choice"><input type="checkbox" name="weekdays" value={n} defaultChecked={team.weekdays.includes(n)} /> {l}</label>)}</div></fieldset>
            <label>Holidays and cancelled days <span className="dim">(YYYY-MM-DD, separated by commas)</span><textarea name="holidays" rows={2} defaultValue={team.holidays.join(', ')} /></label>
            <div className="row">
              <label>Report deadline<input type="time" name="deadline" defaultValue={team.report_deadline} required /></label>
              <label>Daily email time<input type="time" name="notifyTime" defaultValue={team.notify_time} required /></label>
            </div>
            <label className="et-choice"><input type="checkbox" name="copyOwner" defaultChecked={team.copy_owner} /> Send me a copy of the daily email</label>
            <label className="et-choice"><input type="checkbox" name="emailEnabled" defaultChecked={team.email_enabled} /> Daily email on for this team</label>
            <label className="et-choice"><input type="checkbox" name="active" defaultChecked={team.active} /> Team active</label>
            <button className="btn sm">Save settings</button>
          </EtForm>
        </section>

        <section className="panel stack">
          <h2>Core teachers</h2>
          <EtForm kind="team.assign" team={team.id}>
            {et.CORE_SUBJECTS.map(s => <label key={s}>{s}<select name={`t:${s}`} defaultValue={assigned[s] ?? ''}><option value="">— not assigned —</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.display_name} · {t.email}</option>)}</select></label>)}
            <button className="btn sm">Save assignments</button>
          </EtForm>
          <h3>Teacher accounts</h3>
          <table className="et-table"><thead><tr><th>Teacher</th><th>Portal account</th><th></th></tr></thead><tbody>
            {teachers.map(t => <tr key={t.id}><td>{t.display_name}<div className="dim">{t.email}</div></td>
              <td>{t.user_id ? <>{t.username} · {t.active ? 'active' : 'disabled'}{t.must ? ' · must change password' : ''}</> : <span className="dim">none</span>}</td>
              <td><div className="row">{!t.user_id ? <EtForm kind="account.create"><input type="hidden" name="teacher" value={t.id} /><button className="btn sm">Create account</button></EtForm> : <>
                <EtForm kind="account.reset" confirm="Issue a new temporary password and sign this teacher out?"><input type="hidden" name="teacher" value={t.id} /><button className="btn sm ghost">Reset password</button></EtForm>
                <EtForm kind={t.active ? 'account.disable' : 'account.enable'}><input type="hidden" name="teacher" value={t.id} /><button className="btn sm ghost">{t.active ? 'Disable' : 'Enable'}</button></EtForm></>}</div></td></tr>)}
            {!teachers.length && <tr><td colSpan={3} className="dim">Add the team’s core teachers below.</td></tr>}
          </tbody></table>
          <EtForm kind="teacher.save" className="row"><label>Name<input name="name" required maxLength={80} placeholder="Ms. Rivera" /></label><label>School email<input name="email" type="email" required maxLength={120} placeholder={`name@${mail.allowed_domain ?? 'school.org'}`} /></label><button className="btn sm">Add teacher</button></EtForm>
        </section>

        <section className="panel stack">
          <h2>East Time roster ({members.length})</h2>
          <table className="et-table"><thead><tr><th>Student</th><th>Sign-in</th><th></th></tr></thead><tbody>
            {members.map(m => <tr key={m.user_id}><td>{m.first_name} {m.last_initial}.</td><td>{m.cs ? 'Computer Science account' : <>East Time only · <code>{m.username}</code></>}</td>
              <td><EtForm kind="member.remove" team={team.id} confirm="Remove this student from East Time? Past reports are kept."><input type="hidden" name="student" value={m.user_id} /><button className="btn sm ghost">Remove</button></EtForm></td></tr>)}
          </tbody></table>
          <EtForm kind="member.existing" team={team.id} className="row">
            <label>Add a Computer Science student<select name="student" required defaultValue=""><option value="" disabled>Choose…</option>{candidates.map(c => <option key={c.user_id} value={c.user_id}>{c.classroom} · {c.real_name} ({c.crawler_name})</option>)}</select></label>
            <label>First name <span className="dim">(if needed)</span><input name="firstName" maxLength={40} /></label><label>Last initial<input name="lastInitial" maxLength={2} size={2} /></label>
            <button className="btn sm">Add</button>
          </EtForm>
          <EtForm kind="member.new" team={team.id} className="row">
            <label>New East Time-only student · first name<input name="firstName" required maxLength={40} /></label><label>Last initial<input name="lastInitial" required maxLength={2} size={2} /></label>
            <button className="btn sm">Create account</button>
          </EtForm>
        </section>
      </>}

      <section className="panel stack">
        <h2>Email connection (school Google Apps Script)</h2>
        <p>Status: <strong>{mail.enabled ? 'Sending ON' : 'Sending OFF'}</strong> · District approval recorded: {mail.district_approved ? 'yes' : 'no'} · Approved domain: {mail.allowed_domain ?? '—'} · Connection key: {keyReady ? 'set' : 'not set'}</p>
        <p className="dim">Setup instructions: <code>docs/EAST_TIME.md</code> and <code>apps-script/EastTimeMailer.gs</code>. Emails are sent by MailApp from your own school account; nothing is sent from Dungeon 404 itself.</p>
        <EtForm kind="mail.settings">
          <label>Approved school email domain<input name="domain" defaultValue={mail.allowed_domain ?? ''} placeholder="myschool.org" maxLength={80} /></label>
          <label className="et-choice"><input type="checkbox" name="approved" defaultChecked={mail.district_approved} /> The district authorized this Apps Script MailApp use</label>
          <label>Approval note <span className="dim">(who approved, when)</span><input name="note" defaultValue={mail.approved_note ?? ''} maxLength={200} /></label>
          <label className="et-choice"><input type="checkbox" name="enabled" defaultChecked={mail.enabled} disabled={user.isDemo} /> Live sending on {user.isDemo && <span className="dim">(not available in the demonstration)</span>}</label>
          <button className="btn sm">Save mail settings</button>
        </EtForm>
        <EtForm kind="mail.key" confirm="Create a new connection key? The old key stops working immediately."><button className="btn sm ghost">{keyReady ? 'Replace connection key' : 'Create connection key'}</button></EtForm>
      </section>
    </main>
  )
}
