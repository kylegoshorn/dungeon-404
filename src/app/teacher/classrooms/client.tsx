'use client'
import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { archiveClassroomAction, newClassroomAction, templateAction, updateClassroomAction } from '@/app/actions/classrooms'
import type { ClassRow } from '@/lib/classroom/manage'

type Row = { grade: string; period: string; name: string }
const label = (g: string, p: string) => (p ? `${g.slice(0, 1)}.${p}` : '')

export function ClassroomManager({ classes, template }: { classes: ClassRow[]; template: { grade: string; period: string }[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [rows, setRows] = useState<Row[]>(template.map(t => ({ ...t, name: label(t.grade, t.period) })))
  const [editing, setEditing] = useState<string | null>(null), [draft, setDraft] = useState({ name: '', period: '' })
  const [one, setOne] = useState<Row>({ grade: '8th', period: '', name: '' })
  const act = (fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, ok: (d: unknown) => string) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok(r.data) } : { t: r.error ?? 'Not saved', err: true })
    if (r.ok) { setEditing(null); router.refresh() }
  })
  const active = classes.filter(c => c.active), archived = classes.filter(c => !c.active)
  const exists = (r: Row) => active.some(c => c.grade === r.grade && c.period.toLowerCase() === r.period.toLowerCase())

  const card = (c: ClassRow) => (
    <li key={c.id} className={`cm-class ${c.active ? '' : 'archived'}`}>
      <div className="cm-class-head">
        {editing === c.id ? <form className="row cm-edit" onSubmit={e => { e.preventDefault(); act(() => updateClassroomAction(c.id, draft), () => 'Class updated.') }}>
          <label>Name<input value={draft.name} maxLength={60} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          <label>Period<input value={draft.period} maxLength={4} style={{ width: '5rem' }} onChange={e => setDraft({ ...draft, period: e.target.value.replace(/[^0-9A-Za-z]/g, '') })} /></label>
          <button className="btn primary" disabled={pending}>Save</button><button type="button" className="btn ghost" onClick={() => setEditing(null)}>Cancel</button>
        </form> : <>
          <h3>{c.name}</h3>
          <span className="chip">{c.grade} · period {c.period}</span>
          {c.active ? <span className={`chip ${c.isOpen ? 'warn' : ''}`}>{c.isOpen ? 'Registration OPEN' : 'Registration locked'}</span> : <span className="chip">Archived</span>}
        </>}
      </div>
      <p className="dim cm-counts">{c.students} student{c.students === 1 ? '' : 's'} · {c.seated} seated{c.pending ? ` · ${c.pending} waiting for approval` : ''}</p>
      {editing !== c.id && <div className="row cm-actions">
        {c.active && <>
          <Link className="btn sm" href="/teacher/enrollment">Enrollment</Link>
          <Link className="btn sm" href={`/teacher/seating?c=${c.id}`}>Seating</Link>
          <Link className="btn sm" href={`/teacher/students?c=${c.id}`}>Students</Link>
        </>}
        <button type="button" className="btn sm ghost" disabled={pending} onClick={() => { setEditing(c.id); setDraft({ name: c.name, period: c.period }) }}>Rename / period</button>
        {c.active
          ? <button type="button" className="btn sm ghost" disabled={pending} onClick={() => { if (confirm(`Archive ${c.name}? It leaves daily tools and its registration locks. Students keep their accounts; you can restore it.`)) act(() => archiveClassroomAction(c.id, false), () => `${c.name} archived.`) }}>Archive</button>
          : <button type="button" className="btn sm" disabled={pending} onClick={() => act(() => archiveClassroomAction(c.id, true), () => `${c.name} restored.`)}>Restore</button>}
      </div>}
    </li>
  )

  return (
    <>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role={msg.err ? 'alert' : 'status'}>{msg.t}</p>}
      <section className="panel stack" aria-labelledby="cm-active">
        <h2 id="cm-active">Active classes ({active.length})</h2>
        {active.length ? <ul className="cm-list">{active.map(card)}</ul> : <p className="notice">No active classes yet. Use the six-class template below.</p>}
      </section>

      <section className="panel stack" aria-labelledby="cm-tpl">
        <h2 id="cm-tpl">Six-class template</h2>
        <p className="muted">Default: 8.1, 8.2, 7.3, 7.4, 6.5, 6.6. Change grades, periods or names, then create. Classes you already have (same grade and period) are skipped. New classes start with registration locked.</p>
        <table className="cm-tpl"><thead><tr><th>Grade</th><th>Period</th><th>Name</th><th /></tr></thead><tbody>
          {rows.map((r, i) => <tr key={i}>
            <td><select aria-label={`Grade for row ${i + 1}`} value={r.grade} onChange={e => setRows(rows.map((x, n) => n === i ? { ...x, grade: e.target.value, name: x.name === label(x.grade, x.period) ? label(e.target.value, x.period) : x.name } : x))}><option>8th</option><option>7th</option><option>6th</option></select></td>
            <td><input aria-label={`Period for row ${i + 1}`} value={r.period} maxLength={4} style={{ width: '4.5rem' }} onChange={e => { const p = e.target.value.replace(/[^0-9A-Za-z]/g, ''); setRows(rows.map((x, n) => n === i ? { ...x, period: p, name: x.name === label(x.grade, x.period) ? label(x.grade, p) : x.name } : x)) }} /></td>
            <td><input aria-label={`Name for row ${i + 1}`} value={r.name} maxLength={60} onChange={e => setRows(rows.map((x, n) => n === i ? { ...x, name: e.target.value } : x))} /></td>
            <td>{exists(r) ? <span className="chip">already have it</span> : <button type="button" className="btn xs ghost" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</button>}</td>
          </tr>)}
        </tbody></table>
        <div className="row">
          <button type="button" className="btn sm ghost" disabled={rows.length >= 12} onClick={() => setRows([...rows, { grade: '8th', period: '', name: '' }])}>Add a row</button>
          <span className="grow" />
          <button type="button" className="btn primary" disabled={pending || !rows.some(r => r.period && !exists(r))} onClick={() => act(() => templateAction(rows.filter(r => r.period)), d => { const x = d as { created: { name: string }[]; skipped: string[] }; return `Created ${x.created.length} class${x.created.length === 1 ? '' : 'es'}${x.created.length ? ` (${x.created.map(c => c.name).join(', ')})` : ''}.${x.skipped.length ? ` Skipped ${x.skipped.join(', ')} (already active).` : ''}` })}>Create missing classes</button>
        </div>
      </section>

      <details className="panel">
        <summary><strong>Create one class</strong></summary>
        <form className="row cm-edit" onSubmit={e => { e.preventDefault(); act(() => newClassroomAction({ ...one, name: one.name || label(one.grade, one.period) }), () => 'Class created. Registration is locked until you open it.') }}>
          <label>Grade<select value={one.grade} onChange={e => setOne({ ...one, grade: e.target.value })}><option>8th</option><option>7th</option><option>6th</option></select></label>
          <label>Period<input value={one.period} required maxLength={4} style={{ width: '5rem' }} onChange={e => setOne({ ...one, period: e.target.value.replace(/[^0-9A-Za-z]/g, '') })} /></label>
          <label>Name<input value={one.name} maxLength={60} placeholder={label(one.grade, one.period) || 'e.g. 8.1'} onChange={e => setOne({ ...one, name: e.target.value })} /></label>
          <button className="btn primary" disabled={pending || !one.period}>Create</button>
        </form>
      </details>

      {archived.length > 0 && <section className="panel stack" aria-labelledby="cm-arch">
        <h2 id="cm-arch">Archived classes ({archived.length})</h2>
        <ul className="cm-list">{archived.map(card)}</ul>
      </section>}
    </>
  )
}
