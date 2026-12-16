import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { CSV_HEADER } from '@/lib/xp-import/model'
import { importReady, importHistory, importRoster } from '@/lib/xp-import/server'
import { WeeklyXpImport, TemplateButtons, ReceiptButton, Roster } from './client'


export async function XpImportView({searchParams, embedded = false}:{searchParams:Promise<{ p?: string }>; embedded?: boolean}) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  const head = (
    <div className="page-head"><div><div className="kicker">Teacher tool · OASIS Weekly XP // CSV Import</div><h1>Weekly XP Import</h1></div>
      <p className="muted" style={{ maxWidth: 560 }}>Upload one week of XP as a CSV that lists student IDs only, never names. Preview every match, then post it in one step. Posting is all-or-nothing and safe to retry, and it can’t add the same week twice. Each import keeps a downloadable receipt.</p></div>
  )
  if (!(await db.tx(q => importReady(q)))) {
    return <div className="stack">{head}<p className="notice warn">Weekly XP imports are not activated on this database yet. They need migration <code>004_weekly_xp_import.sql</code>, which is waiting for approval on the hosted database (see HANDOFF.md).</p></div>
  }
  const page = Math.max(1, Number.parseInt(sp.p ?? '1', 10) || 1)
  const history = await importHistory(db, user, page)
  const roster = await importRoster(db, user)
  const scope = user.role === 'admin' ? null : roster.map(r => r.user_id as string)
  const ledger = await db.query<Record<string, unknown>>(`select e.delta, e.resulting_xp, e.reason, e.created_at, e.undone_at, s.real_name, s.student_code
    from xp_events e join students s on s.user_id = e.student_id
    where e.category = 'weekly_import' and ($1::uuid[] is null or e.student_id = any($1::uuid[])) order by e.created_at desc, e.id desc limit 50`, [scope])

  return (
    <div className="stack">
      {!embedded && head}
      <section className="panel" aria-labelledby="imp-h">
        <div className="panel-title"><h2 id="imp-h">Import a week</h2><TemplateButtons codes={roster.filter(r => r.active && r.include_in_weekly_xp).map(r => r.student_code as string)} /></div>
        <details style={{ marginBottom: '.6rem' }}>
          <summary>CSV format and key awards</summary>
          <p><code>{CSV_HEADER}</code></p>
          <p className="muted">One row per student ID (the <code>oasis_id</code> column; <code>student_code</code> is also accepted). Regular XP is a whole number from 0 to 500, and every row uses the same week (YYYY-MM-DD, one to seven days). Columns can be in any order. The keys column is optional: leave it blank, or use copper, jade or crystal, separated by semicolons.</p>
          <p className="muted">Keep key bonuses out of the XP column. Each newly earned key adds its configured bonus once per season, plus its loot box. The import checks existing keys, weeks already posted, overlapping weeks (including hand-entered “Weekly XP YYYY-MM-DD to YYYY-MM-DD” awards), archived accounts and excluded students automatically. Rows that don’t match a student in your classes block posting until you fix them.</p>
        </details>
        <WeeklyXpImport />
      </section>

      <section className="panel" aria-labelledby="hist-h">
        <div className="panel-title"><h2 id="hist-h">Import history</h2><span className="muted">{history.total} import{history.total === 1 ? '' : 's'}{user.role === 'admin' ? ' (all staff)' : ''}</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Week</th><th>Posted</th><th>By</th><th>Students</th><th>Regular XP</th><th>New keys</th><th>Total XP</th><th></th></tr></thead>
            <tbody>
              {history.rows.map(h => (
                <tr key={h.request_id}>
                  <td>{h.receipt.week_start} → {h.receipt.week_end}<div className="muted" style={{ fontSize: '.8rem' }}>{h.receipt.season}</div></td>
                  <td className="muted">{new Date(h.created_at).toLocaleString()}</td>
                  <td>{h.teacher}</td>
                  <td>{h.receipt.ready} posted · {h.receipt.skipped} skipped</td>
                  <td>{h.receipt.regular_xp}</td>
                  <td>{h.receipt.new_keys}</td>
                  <td>{h.receipt.total_xp}</td>
                  <td><ReceiptButton requestId={h.request_id} /></td>
                </tr>
              ))}
              {!history.rows.length && <tr><td colSpan={8} className="muted">Completed imports will appear here. Earlier dated weekly XP awards are still checked when you preview a file.</td></tr>}
            </tbody>
          </table>
        </div>
        {history.pages > 1 && (
          <div className="row" style={{ marginTop: '.5rem' }}>
            {history.page > 1 && <Link className="btn" href={{ pathname: embedded ? '/teacher/xp' : '/teacher/xp-import', query: embedded ? { tab: 'upload', p: String(history.page - 1) } : { p: String(history.page - 1) } }}>← Newer</Link>}
            <span className="muted">Page {history.page} of {history.pages}</span>
            {history.page < history.pages && <Link className="btn" href={{ pathname: embedded ? '/teacher/xp' : '/teacher/xp-import', query: embedded ? { tab: 'upload', p: String(history.page + 1) } : { p: String(history.page + 1) } }}>Older →</Link>}
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="ledger-h">
        <div className="panel-title"><h2 id="ledger-h">Recent imported XP (ledger)</h2><span className="muted">Each student’s full history is on their student page; corrections use Undo there.</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>When</th><th>Student</th><th>XP</th><th>Balance</th><th>Reason</th></tr></thead>
            <tbody>
              {ledger.map((e, i) => (
                <tr key={i}>
                  <td className="muted">{new Date(e.created_at as string).toLocaleString()}</td>
                  <td>{String(e.real_name)} <span className="muted">({String(e.student_code)})</span></td>
                  <td>+{String(e.delta)}{e.undone_at ? <span className="chip warn">undone</span> : null}</td>
                  <td>{String(e.resulting_xp)}</td>
                  <td>{String(e.reason ?? '')}</td>
                </tr>
              ))}
              {!ledger.length && <tr><td colSpan={5} className="muted">No imported XP yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel private" aria-labelledby="roster-h">
        <div className="panel-title"><h2 id="roster-h">Student IDs and inclusion</h2></div>
        <p className="muted" style={{ fontSize: '.85rem' }}>Each student has one stable ID, which the CSV uses instead of names. Demo students have fictional IDs from NEMS-9001 up. To match your own roster export, change an ID here; IDs are unique and every change is audited. Excluded students are skipped on import, and their accounts and history are kept.</p>
        <Roster rows={roster as never} />
      </section>
    </div>
  )
}
