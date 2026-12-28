'use client'
import { useState } from 'react'
import type { CalendarData } from '@/lib/calendar/academic'
import { useCalendarPlan } from './use-plan'

type Sem = { id: string | null; name: string; start: string; end: string }
export function Semesters({ data }: { data: CalendarData }) {
  return <details className="ac-more"><summary>Semesters ({data.semesters.length})</summary><Editor key={JSON.stringify(data.semesters)} saved={data.semesters} /></details>
}
function Editor({ saved }: { saved: Sem[] }) {
  const [rows, setRows] = useState<Sem[]>(saved), plan = useCalendarPlan(), dirty = JSON.stringify(rows) !== JSON.stringify(saved)
  const set = (i: number, patch: Partial<Sem>) => { plan.clear(); setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r))) }
  const input = () => ({ semesters: [...saved.filter(s => !rows.some(r => r.id === s.id)).map(s => ({ id: s.id, remove: true })), ...rows.filter(r => !saved.some(s => s.id === r.id && JSON.stringify(s) === JSON.stringify(r)))] })
  return <div className="stack">
    {rows.map((r, i) => <div key={r.id ?? `new${i}`} className="ac-range"><label>Name<input value={r.name} maxLength={60} onChange={e => set(i, { name: e.target.value })} /></label>
      <label>Starts<input type="date" value={r.start} onChange={e => set(i, { start: e.target.value })} /></label><label>Ends<input type="date" value={r.end} onChange={e => set(i, { end: e.target.value })} /></label>
      <button type="button" className="btn ghost" aria-label={`Remove ${r.name || 'semester'}`} onClick={() => { plan.clear(); setRows(rows.filter((_, n) => n !== i)) }}>Remove</button></div>)}
    {plan.msg && <p className={`notice ${plan.msg.err ? 'err' : 'ok'}`} role={plan.msg.err ? 'alert' : 'status'}>{plan.msg.t}</p>}
    <div className="row"><button type="button" className="btn ghost" disabled={rows.length >= 6} onClick={() => setRows([...rows, { id: null, name: rows.length ? 'Spring Semester' : 'Fall Semester', start: '', end: '' }])}>Add a semester</button>
      {plan.plan ? <button type="button" className="btn primary" disabled={plan.busy} onClick={() => plan.save('Semesters saved.')}>Save {plan.plan.semesters} semester change{plan.plan.semesters === 1 ? '' : 's'}</button>
        : <button type="button" className="btn" disabled={!dirty || plan.busy} onClick={() => plan.preview(input())}>Check semesters</button>}</div>
  </div>
}
