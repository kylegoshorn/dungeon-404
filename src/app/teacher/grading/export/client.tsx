'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { gradingAction } from '@/app/actions/grading'
import type { ImportPreview } from '@/lib/grading/gemini'

type Cls = { id: string; name: string; grade: string; period: string }
type Batch = { id: string; label: string; week: number; created_at: string; rows: number; imported: number }

function download(base64: string, name: string) {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function GeminiWorkflow({ classes, seasons, policies, batches, initial }: { classes: Cls[]; seasons: { id: string; name: string; status: string }[]; policies: { id: string; label: string }[]; batches: Batch[]; initial: Record<string, string | undefined> }) {
  const router = useRouter(), [busy, start] = useTransition(), [msg, setMsg] = useState('')
  const grades = [...new Set(classes.map(c => c.grade))]
  const [grade, setGrade] = useState(classes.find(c => c.id === initial.c)?.grade ?? grades[0] ?? '')
  const [chosen, setChosen] = useState<string[]>(initial.c ? [initial.c] : classes.filter(c => c.grade === grade).map(c => c.id))
  const [season, setSeason] = useState(initial.season ?? seasons[0]?.id ?? ''), [week, setWeek] = useState(initial.week ?? ''), [policy, setPolicy] = useState(initial.policy ?? policies[0]?.id ?? ''), [history, setHistory] = useState(true)
  const [made, setMade] = useState<{ batchId: string; label: string; fileName: string; prompt: string; rows: number; excludedOpen: number; base64: string } | null>(null)
  const [batch, setBatch] = useState(batches[0]?.id ?? ''), [csv, setCsv] = useState(''), [preview, setPreview] = useState<ImportPreview | null>(null), [reviewed, setReviewed] = useState(false)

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
    <section className="panel stack" aria-labelledby="exp-h"><h2 id="exp-h">1 · Export the weekly workbook</h2>
      <div className="grading-filters">
        <label>Grade<select value={grade} onChange={e => { setGrade(e.target.value); setChosen(classes.filter(c => c.grade === e.target.value).map(c => c.id)) }}>{grades.map(g => <option key={g}>{g}</option>)}</select></label>
        <fieldset><legend>Class periods</legend>{classes.filter(c => c.grade === grade).map(c => <label key={c.id} className="row"><input type="checkbox" checked={chosen.includes(c.id)} onChange={e => setChosen(e.target.checked ? [...chosen, c.id] : chosen.filter(x => x !== c.id))} /> {c.name} · P{c.period}</label>)}</fieldset>
        <label>Season<select value={season} onChange={e => setSeason(e.target.value)}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}{s.status === 'active' ? ' (active)' : ''}</option>)}</select></label>
        <label>Instructional week<select value={week} onChange={e => setWeek(e.target.value)}><option value="">Choose…</option>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}</select></label>
        <label>Grading policy<select value={policy} onChange={e => setPolicy(e.target.value)}>{policies.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label className="row"><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)} /> Include approved progress history</label>
      </div>
      <div className="row"><button className="btn primary" disabled={busy || !chosen.length || !week || !policy || !season} onClick={exportBatch}>Create batch and download workbook</button></div>
      {!policies.length && <p className="notice warn">Create a grading policy in the Grading Center first.</p>}
      {made && <div className="stack">
        <p className="notice">Batch <code>{made.batchId}</code> · {made.label} · {made.rows} daily rows{made.excludedOpen ? ` · ${made.excludedOpen} still-open activities left out` : ''}. <button className="btn xs" onClick={() => download(made.base64, made.fileName)}>Download {made.fileName} again</button></p>
        <label>2 · Prompt to paste into Gemini with the workbook<textarea readOnly value={made.prompt} rows={14} style={{ width: '100%' }} /></label>
        <div className="row"><button className="btn" onClick={() => void navigator.clipboard.writeText(made.prompt).then(() => setMsg('Prompt copied.'))}>Copy prompt</button></div>
      </div>}
    </section>

    <section className="panel stack" aria-labelledby="imp-h"><h2 id="imp-h">3–4 · Review Gemini's red flags, then import its CSV</h2>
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
        <div className="row"><button className="btn" disabled={busy || !reviewed} onClick={accept}>5 · Approve unflagged suggestions</button><a className="btn ghost" href="/teacher/grading">Adjust individually in the Grading Center</a></div>
      </div>}
    </section>
    {msg && <p className="notice" role="status">{msg}</p>}
  </div>
}
