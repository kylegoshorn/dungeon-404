'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { exportKeyAction, weeklyExportAction } from '@/app/actions/bell-export'
import { geminiInstructions } from '@/lib/bell-work/gemini-instructions'
import type { PastExport, PeriodReview, SchoolWeek } from '@/lib/bell-work/weekly-export'

const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const span = (w: { from: string; to: string }) => w.from === w.to ? day(w.from) : `${day(w.from)} – ${day(w.to)}`
function download(base64: string, name: string) {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000)
}
type Made = Extract<Awaited<ReturnType<typeof weeklyExportAction>>, { ok: true }>['data']
const COLS = [['on time', 'On time'], ['late', 'Late'], ['makeup submitted', 'Makeup'], ['missing', 'Missing'], ['excused', 'Excused'], ['not required', 'Not required'], ['open', 'Still open']] as const

export function WeeklyExportView({ grades, grade, periods, weeks, week, thisWeek, review, past }: { grades: readonly string[]; grade: string; periods: Record<string, number>; weeks: SchoolWeek[]; week: SchoolWeek | null; thisWeek: string; review: PeriodReview[]; past: PastExport[] }) {
  const router = useRouter(), [busy, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null), [made, setMade] = useState<Made | null>(null), [scale, setScale] = useState('')
  const go = (o: Record<string, string>) => start(() => router.push('/teacher/grading/export?' + new URLSearchParams({ grade, ...(week ? { week: week.monday } : {}), ...o })))
  const total = (k: PeriodReview['counts'] extends Record<infer K, number> ? K : never) => review.reduce((n, r) => n + r.counts[k], 0)
  const lost = { ok: false as const, error: 'The connection dropped. Please try again.' }
  const make = () => start(async () => {
    const r = await weeklyExportAction(grade, week!.monday).catch(() => lost)
    if (!r.ok) return setMsg({ t: r.error, err: true })
    setMade(r.data); download(r.data.base64, r.data.fileName); setMsg({ t: `Downloaded ${r.data.fileName}: ${r.data.responses} responses from ${r.data.students} students.` }); router.refresh()
  })
  const again = (id: string) => start(async () => { const r = await exportKeyAction(id).catch(() => lost); if (r.ok) download(r.data.base64, r.data.fileName); else setMsg({ t: r.error, err: true }) })
  const prompt = week ? geminiInstructions({ grade, from: week.from, to: week.to, scale }) : ''
  const copy = () => navigator.clipboard.writeText(prompt).then(() => setMsg({ t: 'Gemini instructions copied.' }), () => setMsg({ t: 'Copying was blocked. Select the text and copy it yourself.', err: true }))

  return <div className="stack">
    <section className="panel stack" aria-labelledby="g-h"><h2 id="g-h">1 · Grade and week</h2>
      <div className="grading-grades" role="group" aria-label="Grade">{grades.map(g => <button key={g} type="button" className={'btn ' + (g === grade ? 'primary' : 'ghost')} aria-pressed={g === grade} disabled={busy} onClick={() => router.push('/teacher/grading/export?grade=' + g)}>Grade {g[0]}<small>{periods[g] === 1 ? '1 period' : `all ${periods[g]} periods`}</small></button>)}</div>
      {week && <div className="export-week"><label>School week<select value={week.monday} disabled={busy} onChange={e => go({ week: e.target.value })}>{weeks.map(w => <option key={w.monday} value={w.monday}>{span(w)}{w.monday === thisWeek ? ' (this week)' : ''} · {w.season}{w.instructional ? `, week ${w.instructional}` : ''}</option>)}</select></label></div>}
      {week && !weeks.some(w => w.monday === thisWeek) && <p className="notice">No Bell Work has been published this week yet, so another week is shown.</p>}
    </section>

    <section className="panel stack" aria-labelledby="r-h"><h2 id="r-h">2 · Review the submissions</h2>
      {review.length ? <div className="table-wrap"><table className="grading-review"><thead><tr><th>Period</th><th>Students</th><th>Lessons</th>{COLS.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
        <tbody>{review.map(r => <tr key={r.period + r.classroom}><th scope="row">Period {r.period}{/period/i.test(r.classroom) ? null : <span className="muted small"> {r.classroom}</span>}</th><td>{r.students}</td><td>{r.lessons}</td>{COLS.map(([k]) => <td key={k}>{r.counts[k]}</td>)}</tr>)}</tbody>
        {review.length > 1 && <tfoot><tr><th scope="row">All periods</th><td>{review.reduce((n, r) => n + r.students, 0)}</td><td></td>{COLS.map(([k]) => <td key={k}>{total(k)}</td>)}</tr></tfoot>}</table></div>
        : <p className="notice">No Bell Work has been published for Grade {grade[0]} yet. Unpublished lessons are never counted as missing.</p>}
      {total('open') > 0 && <p className="notice warn">{total('open')} answer{total('open') === 1 ? ' is' : 's are'} not due yet. Download again after the lesson closes.</p>}
    </section>

    <section className="panel stack" aria-labelledby="d-h"><h2 id="d-h">3 · Download the Excel workbook</h2>
      <p className="muted">Every period is included. Students appear as random references (S001, S002 …), never by name.</p>
      <div className="row wrap"><button className="btn primary big" disabled={busy || !review.length} onClick={make}>{busy ? 'Working…' : made ? 'Download again' : 'Download Excel workbook'}</button></div>
      {made && <div className="export-key"><div><strong>Private reference key</strong><p className="small muted">Shows which student each reference is. Keep it on your device. Never upload it to Gemini.</p></div>
        <button className="btn" onClick={() => download(made.keyBase64, made.keyFileName)}>Download private key</button></div>}
      {made && made.selfNamed.length > 0 && <p className="notice warn">Before you upload: {made.selfNamed.length === 1 ? 'one answer contains' : `${made.selfNamed.length} answers contain`} the student’s own name ({made.selfNamed.slice(0, 8).join('; ')}{made.selfNamed.length > 8 ? '; …' : ''}). Remove it in your copy of the workbook.</p>}
    </section>

    {week && <section className="panel stack" aria-labelledby="p-h"><h2 id="p-h">4 · Copy the Gemini instructions</h2>
      <label>Your scoring scale (optional; only added to the text below, never saved)<textarea value={scale} onChange={e => setScale(e.target.value)} rows={2} maxLength={2000} placeholder="Example: 0 to 4 points per answer. 4 = complete and correct, 2 = partly right, 1 = honest attempt." /></label>
      <label>Paste this into your school-approved Gemini together with the workbook<textarea readOnly value={prompt} rows={12} /></label>
      <div className="row"><button className="btn primary" onClick={() => void copy()}>Copy Gemini instructions</button></div>
    </section>}
    <p className={msg ? `notice ${msg.err ? 'err' : 'ok'}` : 'sr-only'} role="status">{msg?.t}</p>

    {past.length > 0 && <details className="panel"><summary>Earlier downloads: get a private key again</summary>
      <p className="small muted">References change with every download, so each workbook needs its own key.</p>
      <ul className="list">{past.map(p => <li key={p.id}><span>Grade {p.grade[0]} · {span(p)} <span className="muted small">downloaded {new Date(p.at).toLocaleString()}</span></span> <button className="btn sm" disabled={busy} onClick={() => again(p.id)}>Private key</button></li>)}</ul></details>}
    <p className="small muted">Sixth grade stays in Typing.com. Earlier grading records are under <Link href="/teacher/workspace/admin">Settings &amp; Administration</Link>.</p>
  </div>
}
