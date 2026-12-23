'use client'
import { Fragment, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { transferStudentsAction, setStudentsActiveAction, studentHistoryAction, restartOnboardingAction, moderateCrawlerNameAction } from '@/app/actions/students'

type Student = { id: string; code: string | null; name: string; crawler: string; classroomId: string; classroom: string; active: boolean; xp: number; level: number; lifetime: number; onboarding: string; lastSession: string | null }
type History = { enrollments: { started_at: string; ended_at: string | null; reason: string; end_reason: string | null; classroom: string; season: string | null }[]; xpEvents: number }

/** Teacher correction of a public crawler name. The student signs in with the new name, or with first name, last initial and PIN as before. */
export function CrawlerNameTool({ id, crawler }: { id: string; crawler: string }) {
  const router = useRouter(), [name, setName] = useState(''), [note, setNote] = useState<{ t: string; err?: boolean } | null>(null), [pending, go] = useTransition()
  const run = (input: { name?: string; again?: boolean }) => go(async () => {
    const r = await moderateCrawlerNameAction(id, input)
    setNote(r.ok ? { t: `Now ${(r.data as { name: string }).name}.${input.again ? ' The student can choose again on their next visit.' : ''}` } : { t: r.error, err: true })
    if (r.ok) { setName(''); router.refresh() }
  })
  return <details className="name-tool"><summary className="btn xs ghost">Crawler name</summary><div className="panel stack" style={{ gap: '.4rem', padding: '.6rem', minWidth: 240 }}>
    <span>Classmates see <strong>{crawler}</strong>.</span>
    <label>New name<input value={name} maxLength={20} autoComplete="off" onChange={e => setName(e.target.value)} /></label>
    <button className="btn xs" disabled={pending || name.trim().length < 3} onClick={() => run({ name })}>Save this name</button>
    <button className="btn xs" disabled={pending} onClick={() => run({})}>Use a generated name</button>
    <button className="btn xs" disabled={pending} onClick={() => run({ again: true })}>Generated name, and let them choose again</button>
    {note && <p className={`notice ${note.err ? 'err' : 'ok'}`} role={note.err ? 'alert' : 'status'}>{note.t}</p>}
  </div></details>
}

export function StudentTable({ rows, classes }: { rows: Student[]; classes: { id: string; name: string }[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [target, setTarget] = useState(''), [phrase, setPhrase] = useState('')
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [open, setOpen] = useState<string | null>(null), [hist, setHist] = useState<History | null>(null)
  const chosen = rows.filter(r => sel.has(r.id))
  const act = (fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, ok: string) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Failed', err: true })
    if (r.ok) { setSel(new Set()); setPhrase(''); router.refresh() }
  })
  const toggle = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const showHistory = (id: string) => start(async () => {
    if (open === id) { setOpen(null); return }
    const r = await studentHistoryAction(id)
    if (r.ok) { setHist(r.data as History); setOpen(id) } else setMsg({ t: r.error, err: true })
  })
  const active = chosen.filter(r => r.active), inactive = chosen.filter(r => !r.active)

  return (
    <section className="panel" aria-labelledby="sm-h">
      <div className="panel-title"><h2 id="sm-h">{rows.length} student{rows.length === 1 ? '' : 's'}</h2><span className="muted">{chosen.length} selected</span></div>
      {chosen.length > 0 && <div className="stack" style={{ gap: '.4rem', marginBottom: '.6rem' }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
          <select aria-label="Transfer to class" value={target} onChange={e => setTarget(e.target.value)}><option value="">Transfer to…</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <button className="btn sm" disabled={pending || !target} onClick={() => confirm(`Move ${chosen.length} student(s) to ${classes.find(c => c.id === target)?.name}? Their seats are freed; everything else stays.`) && act(() => transferStudentsAction(chosen.map(r => r.id), target), 'Transferred. Enrollment history updated.')}>Transfer</button>
          {inactive.length > 0 && <button className="btn sm" disabled={pending} onClick={() => act(() => setStudentsActiveAction(inactive.map(r => r.id), true, ''), `Restored ${inactive.length}`)}>Restore {inactive.length}</button>}
        </div>
        {active.length > 0 && <div className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
          {active.length > 1 && <input aria-label="Confirmation phrase" placeholder={`Type DEACTIVATE ${active.length}`} value={phrase} onChange={e => setPhrase(e.target.value)} />}
          <button className="btn sm danger" disabled={pending || (active.length > 1 && phrase.trim().toUpperCase() !== `DEACTIVATE ${active.length}`)}
            onClick={() => (active.length > 1 || confirm(`Deactivate ${active[0].name}? Sign-in turns off; all records are kept.`)) && act(() => setStudentsActiveAction(active.map(r => r.id), false, phrase), `Deactivated ${active.length}. Nothing was deleted.`)}>Deactivate {active.length}</button>
        </div>}
      </div>}
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role={msg.err ? 'alert' : 'status'}>{msg.t}</p>}
      <div className="table-wrap"><table>
        <thead><tr><th><input type="checkbox" aria-label="Select all" style={{ minHeight: 0 }} checked={rows.length > 0 && sel.size === rows.length} onChange={e => setSel(e.target.checked ? new Set(rows.map(r => r.id)) : new Set())} /></th><th>Student</th><th>ID</th><th>Class</th><th>Status</th><th>Level / XP</th><th></th></tr></thead>
        <tbody>{rows.map(r => <Fragment key={r.id}>
          <tr>
            <td><input type="checkbox" aria-label={`Select ${r.name}`} style={{ minHeight: 0 }} checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>
            <td><Link href={`/teacher/student/${r.id}`}><strong>{r.name}</strong></Link><div className="muted" style={{ fontSize: '.8rem' }}>{r.crawler}</div></td>
            <td className="muted">{r.code ?? '—'}</td>
            <td>{r.classroom}</td>
            <td><span className={`chip ${r.active ? 'on' : 'warn'}`}>{r.active ? 'Active' : 'Deactivated'}</span>{r.onboarding === 'pending' && <span className="chip">orientation pending</span>}
              <div className="muted" style={{ fontSize: '.75rem' }}>{r.lastSession ? `last sign-in ${new Date(r.lastSession).toLocaleDateString()}` : 'not signed in yet'}</div></td>
            <td>L{r.level} · {r.xp} XP<div className="muted" style={{ fontSize: '.75rem' }}>{r.lifetime} lifetime</div></td>
            <td><div className="row" style={{ gap: '.3rem' }}>
              <button className="btn xs ghost" aria-expanded={open === r.id} disabled={pending} onClick={() => showHistory(r.id)}>History</button>
              <button className="btn xs ghost" disabled={pending} onClick={() => act(() => restartOnboardingAction(r.id), 'Orientation will show on their next visit.')}>Replay orientation</button>
              <CrawlerNameTool id={r.id} crawler={r.crawler} />
            </div></td>
          </tr>
          {open === r.id && hist && <tr><td /><td colSpan={6}>
            <strong>Enrollment history</strong> <span className="muted">· {hist.xpEvents} XP events on record</span>
            <ul>{hist.enrollments.map((e, i) => <li key={i}>{e.classroom}: {new Date(e.started_at).toLocaleDateString()} → {e.ended_at ? new Date(e.ended_at).toLocaleDateString() : 'now'} <span className="muted">({e.reason}{e.end_reason ? `, ended: ${e.end_reason}` : ''}{e.season ? ` · ${e.season}` : ''})</span></li>)}
              {!hist.enrollments.length && <li className="muted">No enrollment history recorded (migration 060 not applied).</li>}</ul>
          </td></tr>}
        </Fragment>)}</tbody>
      </table></div>
      {!rows.length && <p className="muted">No students match these filters.</p>}
    </section>
  )
}
