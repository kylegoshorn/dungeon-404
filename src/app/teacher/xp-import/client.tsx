'use client'
// Weekly XP CSV import (port of the OASIS WeeklyXpImport panel). Functional UI; visual design intentionally minimal.
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CSV_HEADER, MAX_CSV_BYTES, parseXpCsv, receiptCsv, type ImportReceipt, type SignedPreview } from '@/lib/xp-import/model'
import { previewWeeklyXpAction, postWeeklyXpAction, receiptAction, setIncludedAction, setStudentCodeAction } from '@/app/actions/weekly-xp'

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const receiptName = (r: ImportReceipt) => `Dungeon404_XP_Receipt_${r.week_start}_to_${r.week_end}.csv`

export function TemplateButtons({ codes }: { codes: string[] }) {
  return (
    <span className="row" style={{ gap: '.4rem' }}>
      <button type="button" className="btn" onClick={() => download('Dungeon404_Weekly_XP_Template.csv', CSV_HEADER + '\r\n')}>Download blank template</button>
      <button type="button" className="btn" disabled={!codes.length} onClick={() => download('Dungeon404_Weekly_XP_Template_with_IDs.csv', [CSV_HEADER, ...codes.map(c => `${c},0,,,`)].join('\r\n') + '\r\n')}>Template with my students’ IDs</button>
    </span>
  )
}

export function WeeklyXpImport() {
  const router = useRouter()
  const [csv, setCsv] = useState(''), [filename, setFilename] = useState('')
  const [signed, setSigned] = useState<SignedPreview | null>(null), [receipt, setReceipt] = useState<ImportReceipt | null>(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [retry, setRetry] = useState(false)
  const requestId = useRef<string | null>(null)
  const selection = useRef(0)
  const preview = receipt ?? signed?.preview

  async function choose(file?: File) {
    const version = ++selection.current
    setError(''); setSigned(null); setReceipt(null); setConfirmed(false); setRetry(false); requestId.current = null
    setFilename(file?.name ?? ''); setCsv('')
    if (!file) return
    if (file.size > MAX_CSV_BYTES) { setError('Choose a CSV smaller than 256 KB.'); return }
    try {
      const text = await file.text()
      if (version !== selection.current) return
      parseXpCsv(text) // instant format feedback; the server checks again
      setCsv(text)
    } catch (e) { if (version === selection.current) setError(e instanceof Error ? e.message : 'Could not read that CSV.') }
  }
  async function review() {
    setBusy(true); setError(''); setSigned(null); setReceipt(null); setConfirmed(false); setRetry(false); requestId.current = null
    const r = await previewWeeklyXpAction(csv)
    if (r.ok) { setSigned(r.data); requestId.current = crypto.randomUUID() } else setError(r.error)
    setBusy(false)
  }
  async function post() {
    if (!signed || !confirmed || !requestId.current) return
    setBusy(true); setError('')
    let r: Awaited<ReturnType<typeof postWeeklyXpAction>>
    try { r = await postWeeklyXpAction({ csv, ...signed, request_id: requestId.current, confirm: true }) }
    catch { r = { ok: false, error: 'Could not reach the server. Retry this same posting request; it will not post twice.', retry: true } }
    if (r.ok) { setReceipt(r.data); setSigned(null); setConfirmed(false); setRetry(false); router.refresh() }
    else {
      setError(r.error)
      if (r.retry) setRetry(true) // keep the same request id: a retry returns the original receipt if it did post
      else { setSigned(null); setConfirmed(false); setRetry(false) }
    }
    setBusy(false)
  }

  return (
    <div className="stack">
      <label className="stack" style={{ gap: '.3rem' }}>Weekly XP CSV
        <input type="file" accept=".csv,text/csv" disabled={busy || retry} onChange={e => void choose(e.target.files?.[0])} />
      </label>
      <div className="row">
        <span className="muted grow">{filename || 'Choose an ID-only CSV to begin.'}</span>
        <button type="button" className="btn primary" disabled={!csv || busy || retry} onClick={() => void review()}>{busy && !signed ? 'Checking…' : 'Preview import'}</button>
      </div>
      {error && <p className="notice err" role="alert">{error}</p>}
      {preview && <>
        {receipt
          ? <p className="notice ok" role="status"><strong>Import complete</strong> · {receipt.ready} student row{receipt.ready === 1 ? '' : 's'} posted; {receipt.skipped} skipped. Every posted balance was verified.{receipt.rewards && ` Rewards granted: ${receipt.rewards.achievements} achievements and ${receipt.rewards.boxes} loot boxes.`}{receipt.replayed && ' This is the receipt for your original posting; no points were added again.'}</p>
          : <p><strong>{preview.week_start} through {preview.week_end}</strong> · {preview.season} · {preview.rows.length} rows · {preview.ready} ready · {preview.skipped} skipped · {preview.conflicts} need review</p>}
        <div className="row" style={{ flexWrap: 'wrap', gap: '.5rem' }}>
          {([['Regular XP', preview.regular_xp], ['New keys', preview.new_keys], ['Key bonus XP', preview.key_bonus], [receipt ? 'Total XP added' : 'Total XP to add', preview.total_xp]] as const).map(([label, value]) => (
            <div key={label} className="panel" style={{ padding: '.5rem .8rem', minWidth: 130 }}><div className="muted" style={{ fontSize: '.8rem' }}>{label}</div><strong style={{ fontSize: '1.3rem' }}>{Number(value).toLocaleString()}</strong></div>
          ))}
        </div>
        {!receipt && preview.conflicts > 0 && <p className="notice warn" role="alert">{preview.conflicts} row{preview.conflicts === 1 ? '' : 's'} need review. Correct those rows and preview again before posting.</p>}
        {!receipt && !preview.ready && !preview.conflicts && <p className="notice ok" role="status">Nothing new to award. The file only contains already-posted awards, unchanged rows, or excluded/inactive accounts.</p>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Student / ID</th><th>Class</th><th>Regular XP</th><th>New keys / bonus</th><th>XP before / after</th><th>Status</th></tr></thead>
            <tbody>{preview.rows.map(row => (
              <tr key={row.oasis_id}>
                <td><strong>{row.name || 'Unmatched ID'}</strong><div className="muted" style={{ fontSize: '.8rem' }}>{row.oasis_id}</div></td>
                <td>{row.grade || '—'}<div className="muted" style={{ fontSize: '.8rem' }}>{row.period ? `Period ${row.period}` : ''}</div></td>
                <td>+{row.xp_to_add}<div className="muted" style={{ fontSize: '.8rem' }}>{row.requested_xp} in CSV</div></td>
                <td>{row.new_keys.join(', ') || '—'}<div className="muted" style={{ fontSize: '.8rem' }}>+{row.key_bonus} XP{row.owned_keys.length ? ` · already owned: ${row.owned_keys.join(', ')}` : ''}</div></td>
                <td>{row.before_xp ?? '—'} / {row.after_xp ?? '—'}</td>
                <td><span className={`chip ${row.status === 'ready' || row.status === 'posted' ? 'on' : row.status === 'review' ? 'warn' : ''}`}>{row.status.replaceAll('_', ' ')}</span><div className="muted" style={{ fontSize: '.8rem', maxWidth: 280 }}>{row.message}</div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {receipt
          ? <div><button type="button" className="btn primary" onClick={() => download(receiptName(receipt), receiptCsv(receipt))}>Download verified receipt</button></div>
          : signed && preview.ready > 0 && preview.conflicts === 0 && <>
            <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />
              <span>I reviewed the student matches, dates, regular XP and requested keys. The CSV’s XP amounts exclude key bonuses.</span></label>
            <div><button type="button" className="btn primary" disabled={!confirmed || busy} onClick={() => void post()}>{busy ? 'Posting…' : retry ? 'Retry same posting' : `Post ${preview.total_xp.toLocaleString()} XP & ${preview.new_keys} new key${preview.new_keys === 1 ? '' : 's'}`}</button></div>
          </>}
      </>}
    </div>
  )
}

export function ReceiptButton({ requestId }: { requestId: string }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState('')
  return (
    <span>
      <button type="button" className="btn" disabled={pending} onClick={() => start(async () => {
        const r = await receiptAction(requestId)
        if (r.ok) { setErr(''); download(receiptName(r.data), receiptCsv(r.data)) } else setErr(r.error)
      })}>Download receipt</button>
      {err && <span className="muted"> {err}</span>}
    </span>
  )
}

type RosterRow = { user_id: string; student_code: string; real_name: string; crawler_name: string; include_in_weekly_xp: boolean; active: boolean; class_name: string; xp: number }

export function Roster({ rows }: { rows: RosterRow[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [edit, setEdit] = useState<{ id: string; code: string } | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string, after?: () => void) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true })
    if (r.ok) after?.()
    router.refresh()
  })
  const bulk = (include: boolean) => run(() => setIncludedAction([...sel], include), include ? 'Included in weekly XP imports.' : 'Excluded from weekly XP imports. Accounts and history are kept.', () => setSel(new Set()))
  return (
    <div className="stack">
      <div className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
        <span className="muted">{sel.size} selected</span>
        <button className="btn" disabled={pending || !sel.size} onClick={() => bulk(false)}>Exclude from imports</button>
        <button className="btn" disabled={pending || !sel.size} onClick={() => bulk(true)}>Include in imports</button>
      </div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr>
            <th><input type="checkbox" style={{ minHeight: 0 }} aria-label="Select all" checked={rows.length > 0 && sel.size === rows.length} onChange={e => setSel(e.target.checked ? new Set(rows.map(r => r.user_id)) : new Set())} /></th>
            <th>Student ID</th><th>Student</th><th>Class</th><th>XP</th><th>Weekly imports</th>
          </tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.user_id}>
              <td><input type="checkbox" style={{ minHeight: 0 }} aria-label={`Select ${r.real_name}`} checked={sel.has(r.user_id)} onChange={() => setSel(s => { const n = new Set(s); if (n.has(r.user_id)) n.delete(r.user_id); else n.add(r.user_id); return n })} /></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {edit?.id === r.user_id ? (
                  <form className="row" style={{ gap: '.3rem' }} onSubmit={e => { e.preventDefault(); run(() => setStudentCodeAction(r.user_id, edit.code), `ID changed to ${edit.code.toUpperCase()}.`, () => setEdit(null)) }}>
                    <input aria-label="Student ID" value={edit.code} onChange={e => setEdit({ id: r.user_id, code: e.target.value })} style={{ width: '9rem' }} maxLength={15} />
                    <button className="btn" disabled={pending}>Save</button><button type="button" className="btn" onClick={() => setEdit(null)}>Cancel</button>
                  </form>
                ) : <><code>{r.student_code}</code> <button type="button" className="btn" style={{ minHeight: 0, padding: '.1rem .5rem' }} onClick={() => setEdit({ id: r.user_id, code: r.student_code })}>Edit</button></>}
              </td>
              <td>{r.real_name}<div className="muted" style={{ fontSize: '.8rem' }}>{r.crawler_name}{r.active ? '' : ' · inactive'}</div></td>
              <td>{r.class_name}</td>
              <td>{r.xp}</td>
              <td><span className={`chip ${r.include_in_weekly_xp ? 'on' : 'warn'}`}>{r.include_in_weekly_xp ? 'included' : 'excluded'}</span></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  )
}
