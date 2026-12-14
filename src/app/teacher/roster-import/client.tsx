'use client'
// Roster import: upload → dry-run preview → per-row decisions → explicit approval → printable sign-in cards.
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { previewRosterAction, commitRosterAction } from '@/app/actions/intake'
import type { Plan, PlanRow, Receipt, SignInCard, Decision, RowStatus } from '@/lib/intake/roster'

const LABEL: Record<RowStatus, string> = { new: 'New', unchanged: 'Existing', transfer: 'Transfer', returning: 'Returning', ambiguous: 'Needs decision', outside: 'Outside your classes', error: 'Needs correction' }
const ORDER: RowStatus[] = ['error', 'ambiguous', 'outside', 'new', 'returning', 'transfer', 'unchanged']
const CHIP: Record<RowStatus, string> = { new: 'on', unchanged: '', transfer: 'on', returning: 'on', ambiguous: 'warn', outside: 'warn', error: 'warn' }
const DECISION: Record<Decision, string> = { skip: 'Skip this row', accept: 'Same student: keep record on file', create: 'Different student: create account' }

export function RosterImport() {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null), [importId, setImportId] = useState('')
  const [decisions, setDecisions] = useState<Record<string, Decision>>({})
  const [deactivate, setDeactivate] = useState(false), [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [retry, setRetry] = useState(false)
  const [done, setDone] = useState<{ receipt: Receipt; cards: SignInCard[]; replayed: boolean } | null>(null)
  const [filter, setFilter] = useState<RowStatus | 'all'>('all')
  const requestId = useRef<string>('')

  function reset() { setPlan(null); setImportId(''); setDecisions({}); setDeactivate(false); setConfirmed(false); setError(''); setRetry(false); setDone(null); setFilter('all') }
  async function preview() {
    if (!file) return
    reset(); setBusy(true)
    const form = new FormData(); form.set('file', file)
    const r = await previewRosterAction(form)
    if (r.ok) { setPlan(r.data.plan); setImportId(r.data.importId); requestId.current = crypto.randomUUID() } else setError(r.error)
    setBusy(false)
  }
  async function commit() {
    if (!plan || !confirmed) return
    setBusy(true); setError('')
    let r: Awaited<ReturnType<typeof commitRosterAction>>
    try { r = await commitRosterAction({ importId, requestId: requestId.current, decisions, deactivateMissing: deactivate, confirm: true }) }
    catch { r = { ok: false, error: 'Could not reach the server. Retry; the same request will not create students twice.', retry: true } }
    if (r.ok) { setDone(r.data); setRetry(false); router.refresh() }
    else { setError(r.error); setRetry(!!r.retry) }
    setBusy(false)
  }

  const rows = plan ? [...plan.rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.line - b.line) : []
  const shown = filter === 'all' ? rows : rows.filter(r => r.status === filter)
  const actionable = plan ? plan.counts.new + plan.counts.transfer + plan.counts.returning + Object.values(decisions).filter(d => d !== 'skip').length + plan.rows.filter(r => r.status === 'unchanged' && r.contactChanges.length).length : 0

  if (done) return <Done result={done} onAgain={() => { setFile(null); reset() }} />
  return (
    <div className="stack">
      <label className="stack" style={{ gap: '.3rem' }}>Roster file (.csv or .xlsx, up to 500 students)
        <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy || retry}
          onChange={e => { setFile(e.target.files?.[0] ?? null); reset() }} />
      </label>
      <div className="row"><span className="muted grow">{file?.name ?? 'Choose a roster to begin.'}</span>
        <button type="button" className="btn primary" disabled={!file || busy || retry} onClick={() => void preview()}>{busy && !plan ? 'Checking…' : 'Preview import'}</button></div>
      {error && <p className="notice err" role="alert">{error}</p>}
      {plan && <>
        <div className="row" role="group" aria-label="Filter preview rows" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
          <button type="button" className={`btn sm ${filter === 'all' ? 'primary' : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All {plan.rows.length}</button>
          {ORDER.filter(s => plan.counts[s]).map(s => <button key={s} type="button" className={`btn sm ${filter === s ? 'primary' : ''}`} aria-pressed={filter === s} onClick={() => setFilter(s)}>{LABEL[s]} {plan.counts[s]}</button>)}
        </div>
        {plan.counts.error > 0 && <p className="notice warn">{plan.counts.error} row{plan.counts.error === 1 ? '' : 's'} need correction and will be skipped. Fix the file and preview again to include them.</p>}
        <div className="table-wrap"><table>
          <thead><tr><th>Row</th><th>Student / ID</th><th>Class</th><th>Status</th><th>Decision</th></tr></thead>
          <tbody>{shown.map(r => <PreviewLine key={r.line} row={r} value={decisions[r.line] ?? 'skip'} disabled={busy} onChange={d => setDecisions(x => ({ ...x, [r.line]: d }))} />)}</tbody>
        </table></div>
        {plan.notInFile.length > 0 && <details>
          <summary>{plan.notInFile.length} active student{plan.notInFile.length === 1 ? '' : 's'} in these classes {plan.notInFile.length === 1 ? 'is' : 'are'} not in the file</summary>
          <ul>{plan.notInFile.map(m => <li key={m.userId}>{m.name} <span className="muted">· {m.crawlerName} · {m.studentId ?? 'no ID'} · {m.classroomName}</span></li>)}</ul>
          <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={deactivate} disabled={busy} onChange={e => setDeactivate(e.target.checked)} />
            <span>Also deactivate these students. Sign-in is turned off; XP, collections, awards and history are kept, and they can be restored later.</span></label>
        </details>}
        <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />
          <span>I reviewed every row. Create {plan.counts.new + Object.values(decisions).filter(d => d === 'create').length} new account(s), move {plan.counts.transfer}, restore {plan.counts.returning}{deactivate ? `, deactivate ${plan.notInFile.length}` : ''}.</span></label>
        <div><button type="button" className="btn primary" disabled={!confirmed || busy || (!actionable && !deactivate)} onClick={() => void commit()}>{busy ? 'Importing…' : retry ? 'Retry same import' : 'Approve and import'}</button></div>
        {!actionable && !deactivate && <p className="muted">Nothing to change: this roster matches what is already on file.</p>}
      </>}
    </div>
  )
}

function PreviewLine({ row, value, onChange, disabled }: { row: PlanRow; value: Decision; onChange: (d: Decision) => void; disabled: boolean }) {
  return (
    <tr>
      <td className="muted">{row.line}</td>
      <td><strong>{row.name || '—'}</strong><div className="muted" style={{ fontSize: '.8rem' }}>{row.studentId || 'no ID'}{row.crawlerName ? ` · ${row.crawlerName}` : ''}</div></td>
      <td>{row.classroomName ?? `${row.grade} · P${row.period}`}{row.existingClass && row.status === 'transfer' && <div className="muted" style={{ fontSize: '.8rem' }}>from {row.existingClass}</div>}</td>
      <td><span className={`chip ${CHIP[row.status]}`}>{LABEL[row.status]}</span><div className="muted" style={{ fontSize: '.8rem', maxWidth: 340 }}>{row.message}</div>
        {row.existingName && row.status === 'ambiguous' && <div className="muted" style={{ fontSize: '.8rem' }}>On file: {row.existingName}</div>}</td>
      <td>{row.options.length ? (
        <select aria-label={`Decision for row ${row.line}`} value={value} disabled={disabled} onChange={e => onChange(e.target.value as Decision)}>
          {row.options.map(o => <option key={o} value={o}>{DECISION[o]}</option>)}
        </select>) : <span className="muted">—</span>}</td>
    </tr>
  )
}

function Done({ result, onAgain }: { result: { receipt: Receipt; cards: SignInCard[]; replayed: boolean }; onAgain: () => void }) {
  const { receipt: r, cards } = result
  return (
    <div className="stack">
      <p className="notice ok" role="status"><strong>Import complete.</strong> {r.created} created · {r.transferred} transferred · {r.returned} returned · {r.unchanged} unchanged · {r.skipped} skipped{r.deactivated ? ` · ${r.deactivated} deactivated` : ''}.{result.replayed && ' This is the receipt of your earlier request; nothing was imported twice and codes are not shown again.'}</p>
      {cards.length > 0 && <>
        <p className="notice warn">Sign-in codes are shown only now and are never stored. Print the cards before leaving this page. A lost code can be reset from the student’s page.</p>
        <div className="row"><button type="button" className="btn primary" onClick={() => window.print()}>Print sign-in cards</button><button type="button" className="btn" onClick={onAgain}>Import another file</button></div>
        <div className="intake-cards" aria-label="Sign-in cards">
          {cards.map(c => (
            <div key={c.crawlerName} className="intake-card">
              <div className="kicker">Dungeon 404 · {c.classroom}</div>
              <strong>{c.name}</strong>
              <div>Crawler name: <code>{c.crawlerName}</code></div>
              <div>Sign-in code: <code>{c.code}</code></div>
              <div className="muted" style={{ fontSize: '.75rem' }}>Keep this card private. You can change your crawler name after you sign in.</div>
            </div>
          ))}
        </div>
      </>}
      {!cards.length && <div><button type="button" className="btn" onClick={onAgain}>Import another file</button></div>}
      <details><summary>Row-by-row receipt</summary><ul>{r.lines.map(l => <li key={l.line}>Row {l.line} · {l.studentId}: {l.outcome}</li>)}</ul></details>
    </div>
  )
}
