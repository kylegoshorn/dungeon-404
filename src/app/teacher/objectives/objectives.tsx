'use client'
import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { saveObjectiveAction, deleteObjectiveAction, objectiveStatusAction } from '@/app/actions/teacher'
import { worldForWeek } from '@/lib/worlds'

type Obj = { id: string; floor_number: number; title: string; category: string; game_label: string; description: string; due_on: string | null; optional: boolean; done: number }
const CATS: [string, string][] = [['Project', 'Boss Encounter'], ['Mini-challenge', 'Side Quest'], ['Quiz', 'Corporate Evaluation'], ['Bell work', 'Daily Briefing'], ['Typing practice', 'Keyboard Training'], ['Participation', 'Crowd Engagement'], ['Other', 'Miscellaneous Task']]
const blank = { id: '', floor: 1, title: '', category: 'Mini-challenge', gameLabel: 'Side Quest', description: '', dueOn: '', optional: false }

export function Objectives({ classroomId, grade, objectives, selected, roster, progress }: { classroomId: string; grade: string; objectives: Obj[]; selected: Obj | null; roster: { id: string; name: string; crawler: string }[]; progress: Record<string, string> }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [form, setForm] = useState<typeof blank | null>(null)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [floor, setFloor] = useState(0)
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string, after?: () => void) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); if (r.ok) { after?.(); router.refresh() } })
  const edit = (o: Obj) => setForm({ id: o.id, floor: o.floor_number, title: o.title, category: o.category, gameLabel: o.game_label, description: o.description, dueOn: o.due_on ?? '', optional: o.optional })
  const list = objectives.filter(o => !floor || o.floor_number === floor)
  const status = (ids: string[], s: 'complete' | 'excused' | 'clear') => selected && ids.length > 0 && run(() => objectiveStatusAction(selected.id, ids, s), `${ids.length} updated`)
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', alignItems: 'start' }}>
      <section className="panel stack">
        <div className="panel-title"><h2>Objectives</h2>
          <div className="row"><select aria-label="Week filter" value={floor} onChange={e => setFloor(Number(e.target.value))}><option value={0}>All weeks</option>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>{worldForWeek(i + 1).name} · Week {i + 1}</option>)}</select>
            <button className="btn sm primary" onClick={() => setForm({ ...blank, floor: floor || 1 })}>New</button></div></div>
        {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
        {form && (
          <form className="panel stack" onSubmit={e => { e.preventDefault(); run(() => saveObjectiveAction({ id: form.id || undefined, grade, floor: form.floor, title: form.title, category: form.category, gameLabel: form.gameLabel, description: form.description, dueOn: form.dueOn || null, optional: form.optional }), 'Saved', () => setForm(null)) }}>
            <div className="row">
              <label>Week <select value={form.floor} onChange={e => setForm({ ...form, floor: Number(e.target.value) })}>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>Week {i + 1} · {worldForWeek(i + 1).name}</option>)}</select></label>
              <label>Category <select value={form.category} onChange={e => { const c = CATS.find(x => x[0] === e.target.value)!; setForm({ ...form, category: c[0], gameLabel: form.gameLabel && !CATS.some(x => x[1] === form.gameLabel) ? form.gameLabel : c[1] }) }}>{CATS.map(([c]) => <option key={c}>{c}</option>)}</select></label>
              <label>Due <input type="date" value={form.dueOn} onChange={e => setForm({ ...form, dueOn: e.target.value })} /></label>
            </div>
            <label>Academic title <input required minLength={2} maxLength={120} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} style={{ width: '100%' }} /></label>
            <label>Game label <input maxLength={80} value={form.gameLabel} onChange={e => setForm({ ...form, gameLabel: e.target.value })} style={{ width: '100%' }} /></label>
            <label>Description <textarea maxLength={600} rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} style={{ width: '100%' }} /></label>
            <label className="row"><input type="checkbox" checked={form.optional} onChange={e => setForm({ ...form, optional: e.target.checked })} style={{ minHeight: 0 }} /> Optional side quest</label>
            <div className="row"><button className="btn primary" disabled={pending}>Save</button><button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
              {form.id && <button type="button" className="btn danger" onClick={() => confirm('Delete this objective and its verification records?') && run(() => deleteObjectiveAction(form.id), 'Deleted', () => setForm(null))}>Delete</button>}</div>
          </form>)}
        <table><tbody>{list.map(o => (
          <tr key={o.id} style={{ background: selected?.id === o.id ? '#2a2210' : undefined }}>
            <td className="mono dim">Wk {o.floor_number}</td>
            <td><Link href={`/teacher/objectives?c=${classroomId}&o=${o.id}`} style={{ color: 'inherit' }}><strong>{o.title}</strong></Link><div className="dim">{o.category} · {o.game_label}{o.due_on ? ` · due ${o.due_on}` : ''}{o.optional ? ' · optional' : ''}</div></td>
            <td className="mono">{o.done}/{roster.length || '—'}</td>
            <td><button className="btn xs ghost" onClick={() => edit(o)}>Edit</button></td>
          </tr>))}</tbody></table>
      </section>
      <section className="panel stack">
        {!selected ? <p className="muted">Select an objective to verify completion.</p> : <>
          <div className="panel-title"><h2>Verify: {selected.title}</h2></div>
          <div className="row">
            <button className="btn sm term" disabled={pending || roster.every(r => progress[r.id])} onClick={() => status(roster.filter(r => !progress[r.id]).map(r => r.id), 'complete')}>Mark everyone else complete ({roster.filter(r => !progress[r.id]).length})</button>
            <button className="btn sm ghost" disabled={pending || !roster.some(r => progress[r.id])} onClick={() => confirm('Clear all verification for this objective?') && status(roster.map(r => r.id), 'clear')}>Clear all</button>
          </div>
          <table><tbody>{roster.map(r => (
            <tr key={r.id}><td>{r.name} <span className="dim mono">{r.crawler}</span></td>
              <td><div className="row" style={{ gap: '.3rem' }}>
                <button className="btn xs" aria-pressed={progress[r.id] === 'complete'} disabled={pending} onClick={() => status([r.id], progress[r.id] === 'complete' ? 'clear' : 'complete')}>Complete</button>
                <button className="btn xs" aria-pressed={progress[r.id] === 'excused'} disabled={pending} onClick={() => status([r.id], progress[r.id] === 'excused' ? 'clear' : 'excused')}>Excused</button>
              </div></td></tr>))}</tbody></table>
        </>}
      </section>
    </div>
  )
}
