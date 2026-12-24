'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { gradingAction } from '@/app/actions/grading'
import type { ImportPreview } from '@/lib/grading/gemini'
import type { GradeWeek } from '@/lib/grading/weeks'

type Cls = { id: string; name: string; grade: string; period: string }
type Review = { period: string; students: number; onTime: number; late: number; makeup: number; missing: number; excused: number; open: number; approved: number }
const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
type Batch = { id: string; label: string; week: number; created_at: string; rows: number; imported: number }

function download(base64: string, name: string) {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function GeminiWorkflow({ classes, seasons, policies, batches, weeks, current, review, initial }: { classes: Cls[]; seasons: { id: string; name: string; status: string }[]; policies: { id: string; label: string }[]; batches: Batch[]; weeks: GradeWeek[]; current: number | null; review: Review[]; initial: Record<string, string | undefined> }) {
  const router = useRouter(), [busy, start] = useTransition(), [msg, setMsg] = useState('')
  const grades: string[] = [...new Set(classes.map(c => c.grade).filter(g=>g==='7th'||g==='8th'))].sort()
  // Grade, season and week live in the address, so the counts below always describe exactly what will be exported.
  const grade = initial.grade ?? '', season = initial.season ?? '', week = initial.week ?? ''
  const go = (o: Record<string, string>) => start(() => router.push('/teacher/grading/batches?' + new URLSearchParams(Object.entries({ grade, season, week, policy, ...o }).filter(([, v]) => v))))
  const chosen = classes.filter(c => c.grade === grade).map(c => c.id)
  const [policy, setPolicy] = useState(initial.policy ?? policies[0]?.id ?? ''), [history, setHistory] = useState(true)
  const [made, setMade] = useState<{ batchId: string; label: string; fileName: string; prompt: string; rows: number; excludedOpen: number; base64: string } | null>(null)
  const [batch, setBatch] = useState((batches.find(b => b.label.startsWith(`Grade ${grade[0]} `) && String(b.week) === week) ?? batches[0])?.id ?? ''), [csv, setCsv] = useState(''), [preview, setPreview] = useState<ImportPreview | null>(null), [reviewed, setReviewed] = useState(false)

  const exportBatch = () => start(async () => {
    const r = await gradingAction('export', { classroomIds: chosen, seasonId: season, week: Number(week), policyId: policy, includeHistory: history })
    if (!r.ok) return setMsg(r.error)
    const m = r.result as NonNullable<typeof made>
    setMade(m); setBatch(m.batchId); setMsg(''); download(m.base64, m.fileName); router.refresh()
  })
  const doPreview = () => start(async () => { const r = await gradingAction('import-preview', { batchId: batch, csv }); if (!r.ok) { setPreview(null); return setMsg(r.error) } setPreview(r.result as ImportPreview); setMsg('') })
  const commit = () => start(async () => {
    const r = await gradingAction('import-commit', { batchId: batch, csv, hash: preview!.hash })
    if (!r.ok) return setMsg(r.error)
    const x = r.result as { imported: number; rejected: number; missing: number; flags: number }
    setMsg(`Imported ${x.imported} provisional suggestions (${x.flags} flagged, ${x.rejected} rejected, ${x.missing} missing). No grade has been approved yet.`)
    router.refresh()
  })
  const accept = () => start(async () => {
    const ids = preview!.valid.filter(v => !v.flag).map(v => v.dailyId)
    const r = await gradingAction('accept', { batchId: batch, dailyIds: ids })
    if (!r.ok) return setMsg(r.error)
    const x = r.result as { accepted: number; skipped: { dailyId: string; reason: string }[] }
    setMsg(`Approved ${x.accepted} unflagged daily evaluations. ${x.skipped.length} skipped (flagged, changed or already approved) for individual review in the Grading Center.`)
  })

  return <div className="stack">
    <section className="panel stack" aria-labelledby="exp-h"><h2 id="exp-h">1 · Choose the grade and week</h2>
      <div className="grading-grades" role="group" aria-label="Grade">{grades.map(g => <button key={g} type="button" className={'btn ' + (g === grade ? 'primary' : 'ghost')} aria-pressed={g === grade} disabled={busy} onClick={() => go({ grade: g, week: '' })}>Grade {g[0]}<small>{(n => n === 1 ? '1 period' : `all ${n} periods`)(classes.filter(c => c.grade === g).length)}</small></button>)}</div>
      <div className="grading-filters">
        <label>School week<select value={week} disabled={busy} onChange={e => go({ week: e.target.value })}>{!weeks.length && <option value="">No Bell Work yet</option>}{weeks.map(w => <option key={w.week} value={w.week}>Week {w.week} · {w.from === w.to ? day(w.from) : `${day(w.from)} – ${day(w.to)}`}{w.week === current ? ' (this week)' : ''}</option>)}</select></label>
        {seasons.length > 1 && <label>Season<select value={season} disabled={busy} onChange={e => go({ season: e.target.value, week: '' })}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}{s.status === 'active' ? ' (active)' : ''}</option>)}</select></label>}
        <label>Grading policy<select value={policy} onChange={e => setPolicy(e.target.value)}>{!policies.length && <option value="">No policy yet</option>}{policies.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      </div>
      <h2>2 · Review the week</h2>
      {review.length ? <div className="table-wrap"><table className="grading-review"><thead><tr><th>Period</th><th>Students</th><th>On time</th><th>Late</th><th>Makeup</th><th>Missing</th><th>Excused</th><th>Still open</th><th>Grades approved</th></tr></thead><tbody>{review.map(r => <tr key={r.period}><th scope="row">Period {r.period}</th><td>{r.students}</td><td>{r.onTime}</td><td>{r.late}</td><td>{r.makeup}</td><td>{r.missing}</td><td>{r.excused}</td><td>{r.open}</td><td>{r.approved}/{r.students}</td></tr>)}</tbody></table></div> : <p className="notice">No Bell Work was published for this grade{week ? ' that week' : ' yet'}. Unpublished lessons are never counted as missing.</p>}
      {review.some(r => r.open) && <p className="notice warn">Some Bell Work is still open. It is left out of the workbook; export again after it closes.</p>}
      <h2>3 · Download the workbook</h2>
      <label className="row"><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)} /> Include approved progress history</label>
      <div className="row"><button className="btn primary" disabled={busy || !chosen.length || !week || !policy || !season || !review.length} onClick={exportBatch}>Create batch and download workbook</button></div>
      {!policies.length && <p className="notice warn">Create a grading policy first: <Link href="/teacher/grading">open Review and approve</Link>. No point value or late penalty is assumed.</p>}
      {made && <div className="stack">
        <p className="notice">Batch <code>{made.batchId}</code> · {made.label} · {made.rows} daily rows{made.excludedOpen ? ` · ${made.excludedOpen} still-open activities left out` : ''}. <button className="btn xs" onClick={() => download(made.base64, made.fileName)}>Download {made.fileName} again</button></p>
        <h2>4 · Copy the Gemini prompt</h2>
        <label>Paste it into your school-approved Gemini account together with the workbook (step 5: you upload it yourself)<textarea readOnly value={made.prompt} rows={14} style={{ width: '100%' }} /></label>
        <div className="row"><button className="btn" onClick={() => void navigator.clipboard.writeText(made.prompt).then(() => setMsg('Prompt copied.'))}>Copy prompt</button></div>
      </div>}
    </section>

    <section className="panel stack" aria-labelledby="imp-h"><h2 id="imp-h">6 · Import Gemini’s suggested grades</h2>
      <label>Batch<select value={batch} onChange={e => { setBatch(e.target.value); setPreview(null) }}>{batches.map(b => <option key={b.id} value={b.id}>{new Date(b.created_at).toLocaleDateString()} · {b.label} · {b.imported}/{b.rows} imported</option>)}</select></label>
      <label>Paste Gemini's response (the red-flag report and CSV block), or choose the CSV file<textarea value={csv} onChange={e => { setCsv(e.target.value); setPreview(null) }} rows={8} style={{ width: '100%' }} /></label>
      <input type="file" accept=".csv,text/csv,text/plain" aria-label="Gemini CSV file" onChange={async e => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setPreview(null) } }} />
      <div className="row"><button className="btn" disabled={busy || !batch || !csv.trim()} onClick={doPreview}>Validate (nothing is saved)</button></div>
      {preview && <div className="stack">
        <h3>Red flags first ({preview.flags.length})</h3>
        {preview.flags.length ? <ul>{preview.flags.map(f => <li key={f.dailyId}><code>{f.dailyId}</code> · <strong>{f.flag}</strong>: {f.explanation || '(no explanation)'} · suggested {f.score}/{f.max}</li>)}</ul> : <p className="muted">No flags.</p>}
        <p className="muted small">Flags are prompts for your review, never proof of misconduct. Flagged rows are not bulk-approved.</p>
        <p><strong>{preview.valid.length}</strong> valid · <strong>{preview.rejected.length}</strong> rejected · <strong>{preview.missing.length}</strong> expected rows missing</p>
        {preview.rejected.length > 0 && <details open><summary>Rejected rows</summary><ul>{preview.rejected.map(r => <li key={`${r.line}-${r.dailyId}`}>Line {r.line} <code>{r.dailyId || '(blank)'}</code>: {r.reason}</li>)}</ul></details>}
        {preview.missing.length > 0 && <details><summary>Missing from Gemini's CSV (batch incomplete)</summary><p className="small">{preview.missing.join(', ')}</p></details>}
        {preview.weeklyMismatch.length > 0 && <p className="notice warn small">Gemini's weekly totals differ from the sum of its daily scores for {preview.weeklyMismatch.map(m => m.ref).join(', ')}. Dungeon 404 always recalculates totals locally.</p>}
        <div className="row"><button className="btn primary" disabled={busy || !preview.valid.length} onClick={commit}>Import {preview.valid.length} provisional suggestions</button></div>
        <label className="row"><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} /> I reviewed the unflagged suggestions and want to approve them as daily evaluations.</label>
        <div className="row"><button className="btn" disabled={busy || !reviewed} onClick={accept}>Approve unflagged suggestions</button></div>
      </div>}
    </section>
    <section className="panel stack" aria-labelledby="fin-h"><h2 id="fin-h">7–8 · Approve, then export to Canvas</h2>
      <p>Suggestions are never grades until you approve them.</p>
      <div className="row wrap"><Link className="btn" href={'/teacher/grading?' + new URLSearchParams({ grade, season, week, policy })}>7 · Review and approve Grade {grade[0]}</Link><Link className="btn" href={'/teacher/grading/canvas?' + new URLSearchParams({ season, week })}>8 · Canvas export</Link></div></section>
    {msg && <p className="notice" role="status">{msg}</p>}
  </div>
}
