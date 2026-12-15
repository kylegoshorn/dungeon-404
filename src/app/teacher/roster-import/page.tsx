import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { intakeReady, recentImports, TEMPLATE_HEADER, MINIMAL_TEMPLATE_HEADER, type Receipt } from '@/lib/intake/roster'
import { identityMinimized } from '@/lib/identity'
import { RosterImport } from './client'
import './intake.css'

export const metadata = { title: 'Roster Import' }

export default async function RosterImportPage() {
  const user = await requireStaff()
  const db = await getDb()
  const head = (
    <div className="page-head"><div><div className="kicker">Teacher tool · New crawler intake</div><h1>Roster Import</h1></div>
      <p className="muted" style={{ maxWidth: 600 }}>Upload a CSV or Excel roster. Nothing changes until you review the preview and approve it. Students are matched only by their school ID, never by name, and importing the same roster twice changes nothing.</p></div>
  )
  if (!(await intakeReady(db))) {
    return <div className="stack">{head}<p className="notice warn">Roster import is not activated on this database yet. It needs migration <code>060_crawler_intake.sql</code>, which is waiting for review (see docs/MIGRATION_REHEARSAL.md).</p></div>
  }
  const classes = await staffClassrooms(db, user)
  const history = await recentImports(db, user)
  const minimal = await identityMinimized(db)
  return (
    <div className="stack">
      {head}
      <section className="panel" aria-labelledby="ri-h">
        <div className="panel-title"><h2 id="ri-h">Import a roster</h2><a className="btn" href="/teacher/roster-import/template" download>Download template</a></div>
        <details style={{ marginBottom: '.6rem' }}>
          <summary>Columns and matching rules</summary>
          <p><code>{minimal ? MINIMAL_TEMPLATE_HEADER : TEMPLATE_HEADER}</code></p>
          {minimal ? <ul className="muted">
            <li>Dungeon 404 stores only a student&apos;s <strong>first name</strong> and <strong>last initial</strong> (one letter, no period). Files with school IDs, full last names, e-mail addresses or Canvas IDs are refused: keep those in your own local Canvas mapping.</li>
            <li><strong>grade</strong> 6, 7 or 8 and <strong>period</strong> must match one of your classes: {classes.map(c => `${c.grade} P${c.period}`).join(', ') || 'none yet'}.</li>
            <li><strong>dungeon_id</strong> is optional: the internal ID printed on each sign-in card. Include it to re-import or move an existing student. Without it, every row is a new student.</li>
            <li>Students are never matched by name. A row whose first name and initial match an enrolled student is shown for your decision; the default is to skip.</li>
            <li>Students in your classes who are missing from the file are listed. They are only deactivated if you tick that box, and deactivation keeps all of their history.</li>
          </ul> : <ul className="muted">
            <li><strong>student_id</strong> is the stable school ID (NEMS-12345, or just the digits). It is how a student is recognized every quarter.</li>
            <li><strong>grade</strong> 6, 7 or 8 and <strong>period</strong> must match one of your classes: {classes.map(c => `${c.grade} P${c.period}`).join(', ') || 'none yet'}.</li>
            <li><strong>school_email</strong> and <strong>canvas_user_id</strong> are optional and stay private to staff.</li>
            <li>A name that matches someone with a different ID is never merged. You decide row by row; the default is to skip.</li>
            <li>Students in your classes who are missing from the file are listed. They are only deactivated if you tick that box, and deactivation keeps all of their history.</li>
          </ul>}
        </details>
        <RosterImport />
      </section>
      <section className="panel" aria-labelledby="rh-h">
        <div className="panel-title"><h2 id="rh-h">Import receipts</h2><span className="muted">{user.role === 'admin' ? 'All staff' : 'Your imports'}</span></div>
        <div className="table-wrap"><table>
          <thead><tr><th>Committed</th><th>File</th><th>Created</th><th>Transferred</th><th>Returned</th><th>Unchanged</th><th>Skipped</th><th>Deactivated</th></tr></thead>
          <tbody>
            {history.map(h => { const r = h.receipt as Receipt; return (
              <tr key={h.id}><td className="muted">{new Date(h.committed_at).toLocaleString()}</td><td>{h.file_name || '—'}</td><td>{r.created}</td><td>{r.transferred}</td><td>{r.returned}</td><td>{r.unchanged}</td><td>{r.skipped}</td><td>{r.deactivated}</td></tr>
            ) })}
            {!history.length && <tr><td colSpan={8} className="muted">Committed imports will appear here. Sign-in codes are never stored; print the cards right after importing.</td></tr>}
          </tbody>
        </table></div>
      </section>
    </div>
  )
}
