'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { helpRecordAction, helpUndoAction, helpExemptAction, helpOverrideAction } from '@/app/actions/teacher'

type Row = { id: string; name: string; crawler: string; lastId: string | null; note: string; exemptAll: boolean; used: number; exempt: number; counted: number; freeLeft: number; deduction: number; computed: number; overridden: boolean }

export function HelpTracker({ classroomId, projects, projectId, roster, freeHelps }: { classroomId: string; projects: { id: string; title: string; floor_number: number }[]; projectId: string; roster: Row[]; freeHelps: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [edit, setEdit] = useState<string | null>(null)
  const [ov, setOv] = useState({ deduction: '', exemptAll: false, note: '' })
  const [q, setQ] = useState('')
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); router.refresh() })
  const list = roster.filter(r => !q || r.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="stack">
      <div className="row">
        <label>Project <select value={projectId} onChange={e => router.push(`/teacher/help?c=${classroomId}&p=${e.target.value}`)}>{projects.map(p => <option key={p.id} value={p.id}>Floor {p.floor_number}: {p.title}</option>)}</select></label>
        <input type="search" placeholder="Search…" aria-label="Search students" value={q} onChange={e => setQ(e.target.value)} />
        <span className="spacer" /><span className="chip">Total deductions: {roster.reduce((a, r) => a + r.deduction, 0)}</span>
      </div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <div className="panel private table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Helps</th><th>Free left</th><th>Deduction</th><th>Record</th><th>Adjust</th></tr></thead>
          <tbody>{list.map(r => (
            <tr key={r.id}>
              <td><strong>{r.name}</strong>{r.note ? <div className="dim">{r.note}</div> : null}</td>
              <td className="mono">{r.counted}{r.exempt ? <span className="dim"> (+{r.exempt} exempt)</span> : null}</td>
              <td><span className={`chip ${r.freeLeft === 0 ? 'warn' : ''}`}>{r.freeLeft}/{freeHelps}</span></td>
              <td className="mono" style={{ color: r.deduction ? 'var(--danger)' : undefined }}>{r.deduction ? `−${r.deduction}` : '0'}{r.overridden ? ' (override)' : ''}{r.exemptAll ? ' (exempt)' : ''}</td>
              <td><div className="row" style={{ gap: '.3rem' }}>
                <button className="btn xs primary" disabled={pending} onClick={() => run(() => helpRecordAction(r.id, projectId, crypto.randomUUID()), `Help recorded for ${r.name}`)}>+ Help</button>
                <button className="btn xs" disabled={pending} onClick={() => run(() => helpRecordAction(r.id, projectId, crypto.randomUUID(), true), `Exempt help recorded for ${r.name}`)} title="Record without counting (e.g., technical issue)">+ Exempt</button>
                {r.lastId && <button className="btn xs ghost" disabled={pending} onClick={() => run(() => helpUndoAction(r.lastId!), 'Last help undone')}>Undo</button>}
                {r.lastId && <button className="btn xs ghost" disabled={pending} onClick={() => run(() => helpExemptAction(r.lastId!, true), 'Last help marked exempt')}>Exempt last</button>}
              </div></td>
              <td>{edit === r.id ? (
                <div className="row" style={{ gap: '.3rem' }}>
                  <input aria-label="Deduction override" inputMode="numeric" placeholder="auto" value={ov.deduction} onChange={e => setOv({ ...ov, deduction: e.target.value.replace(/\D/g, '') })} style={{ width: 70 }} />
                  <label className="row" style={{ gap: '.2rem' }}><input type="checkbox" checked={ov.exemptAll} onChange={e => setOv({ ...ov, exemptAll: e.target.checked })} style={{ minHeight: 0 }} />Exempt all</label>
                  <input aria-label="Note" placeholder="Private note" maxLength={200} value={ov.note} onChange={e => setOv({ ...ov, note: e.target.value })} />
                  <button className="btn xs primary" onClick={() => { run(() => helpOverrideAction(r.id, projectId, ov.deduction === '' ? null : Number(ov.deduction), ov.exemptAll, ov.note), 'Override saved'); setEdit(null) }}>Save</button>
                  <button className="btn xs ghost" onClick={() => setEdit(null)}>Cancel</button>
                </div>) : <button className="btn xs ghost" onClick={() => { setEdit(r.id); setOv({ deduction: r.overridden ? String(r.deduction) : '', exemptAll: r.exemptAll, note: r.note }) }}>Override…</button>}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="dim">Every action is recorded in the audit history. Apply deductions in Canvas, the official gradebook.</p>
    </div>
  )
}
