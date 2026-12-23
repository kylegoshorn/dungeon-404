'use client'
import { useState, useTransition } from 'react'
import { gradingAction } from '@/app/actions/grading'
import type { CanvasPreviewRow } from '@/lib/grading/canvas'

type Preview = { assignment: string; pointsPossible: number | null; rows: CanvasPreviewRow[]; counts: Record<string, number>; hash: string }

export function CanvasExport({ seasons, initial = {} }: { seasons: { id: string; name: string; status: string }[]; initial?: { season?: string; week?: string } }) {
  const [busy, start] = useTransition(), [msg, setMsg] = useState('')
  const [csv, setCsv] = useState(''), [columns, setColumns] = useState<string[]>([]), [assignment, setAssignment] = useState('')
  const [season, setSeason] = useState(initial.season ?? seasons[0]?.id ?? ''), [week, setWeek] = useState(initial.week ?? ''), [ex, setEx] = useState(false), [preview, setPreview] = useState<Preview | null>(null)
  const input = { csv, assignment, seasonId: season, week: Number(week), excusedAsEX: ex }
  const load = async (text: string) => {
    setCsv(text); setPreview(null); setAssignment('')
    const r = await gradingAction('canvas-columns', { csv: text })
    if (r.ok) { setColumns(r.result as string[]); setMsg('') } else { setColumns([]); setMsg(r.error) }
  }
  const doPreview = () => start(async () => { const r = await gradingAction('canvas-preview', input); if (r.ok) { setPreview(r.result as Preview); setMsg('') } else { setPreview(null); setMsg(r.error) } })
  const doExport = () => start(async () => {
    const r = await gradingAction('canvas-export', { ...input, hash: preview!.hash })
    if (!r.ok) return setMsg(r.error)
    const x = r.result as { csv: string; fileName: string }
    const url = URL.createObjectURL(new Blob([x.csv], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = x.fileName; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000)
    setMsg(`Downloaded ${x.fileName}. Review it, then import it into Canvas yourself.`)
  })
  const shown = preview?.rows.filter(r => r.status !== 'not a student row') ?? []
  return <div className="stack">
    <section className="panel stack">
      <label>Canvas gradebook CSV<input type="file" accept=".csv,text/csv" onChange={async e => { const f = e.target.files?.[0]; if (f) await load(await f.text()) }} /></label>
      <div className="grading-filters">
        <label>Assignment column<select value={assignment} onChange={e => { setAssignment(e.target.value); setPreview(null) }}><option value="">Choose…</option>{columns.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Season<select value={season} onChange={e => { setSeason(e.target.value); setPreview(null) }}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}{s.status === 'active' ? ' (active)' : ''}</option>)}</select></label>
        <label>Instructional week<select value={week} onChange={e => { setWeek(e.target.value); setPreview(null) }}><option value="">Choose…</option>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}</select></label>
        <label className="row"><input type="checkbox" checked={ex} onChange={e => { setEx(e.target.checked); setPreview(null) }} /> Write EX when every activity that week was excused</label>
      </div>
      <div className="row"><button className="btn" disabled={busy || !csv || !assignment || !week} onClick={doPreview}>Preview changes</button></div>
    </section>
    {preview && <section className="panel stack">
      <h2>Preview · {preview.assignment}</h2>
      <p>Points possible in Canvas: <strong>{preview.pointsPossible ?? 'not found'}</strong> · {Object.entries(preview.counts).filter(([k]) => k !== 'not a student row').map(([k, v]) => `${v} ${k}`).join(' · ')}</p>
      <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Line</th><th>Canvas ID</th><th>Section</th><th>Status</th><th>Current</th><th>New</th><th>Note</th></tr></thead>
        <tbody>{shown.map(r => <tr key={r.line}><td>{r.line}</td><td>{r.canvasId}</td><td>{r.section}</td><td><span className={`chip ${r.status === 'update' ? 'on' : ['unmatched', 'ambiguous', 'points mismatch', 'needs re-approval'].includes(r.status) ? 'warn' : ''}`}>{r.status}</span></td><td>{r.current}</td><td>{r.next}</td><td className="small">{r.note}</td></tr>)}</tbody></table></div>
      <p className="muted small">Unmatched, ambiguous, mismatched and unapproved rows keep their current Canvas value. Names are shown in Canvas only, not here.</p>
      <div className="row"><button className="btn primary" disabled={busy || !(preview.counts.update || preview.counts.excused)} onClick={doExport}>Download Canvas CSV</button></div>
    </section>}
    {msg && <p className="notice" role="status">{msg}</p>}
  </div>
}
