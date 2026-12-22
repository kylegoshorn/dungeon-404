'use client'
// Student Enrollment workspace: per-class registration lock, join codes + QR, pending approvals, seats.
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { EnrollmentClass, PendingRegistration } from '@/lib/enrollment/registration'
import {
  approveRegistrationAction, assignSeatAction, lockAllRegistrationAction, lockRegistrationAction, openAllRegistrationAction,
  openRegistrationAction, regenerateCodeAction, rejectRegistrationAction, createClassroomAction,
} from '@/app/actions/registration'

export type ClassCard = Omit<EnrollmentClass, 'pending'> & { url: string; qr: string; freeSeats: number[]; pending: PendingRegistration[]; unseated: { id: string; name: string; crawler: string }[] }
const DURATIONS: [number, string][] = [[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [0, 'Until I lock it']]
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Indiana/Indianapolis' })

export function EnrollmentWorkspace({ classes, seatOrder }: { classes: ClassCard[]; seatOrder: number[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [projector, setProjector] = useState<ClassCard | null>(null)
  const [allMinutes, setAllMinutes] = useState(30)
  const seatLabel = (cell: number) => `Seat ${seatOrder.indexOf(cell) + 1}`
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: (r as { error: string }).error })
    router.refresh()
  })
  const openCount = classes.filter(c => c.isOpen).length
  const pendingCount = classes.reduce((n, c) => n + c.pending.length, 0)

  return (
    <div className="stack enroll">
      <section className="panel enroll-bar" aria-label="All classes">
        <div className="enroll-summary">
          <span className={`chip ${openCount ? 'warn' : 'ok'}`}>{openCount ? `${openCount} class${openCount === 1 ? '' : 'es'} open` : 'All classes locked'}</span>
          <span className="chip">{pendingCount} waiting for approval</span>
          <span className="chip">{classes.reduce((n, c) => n + c.students, 0)} enrolled</span>
        </div>
        <div className="row enroll-all">
          <button className="btn danger" disabled={pending || !openCount} onClick={() => act(lockAllRegistrationAction, 'Registration is locked in every class.')}>Lock all classes now</button>
          <label className="row">Open all for <select value={allMinutes} onChange={e => setAllMinutes(Number(e.target.value))}>{DURATIONS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></label>
          <button className="btn" disabled={pending} onClick={() => { const c = window.prompt('Open registration in EVERY class? Type OPEN ALL to confirm.'); if (c) act(() => openAllRegistrationAction(allMinutes, c), 'Registration is open in every class.') }}>Open all…</button>
        </div>
        {msg && <p className={`notice ${msg.ok ? 'ok' : 'err'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      </section>

      <CreateClass busy={pending} act={act} />
      {!classes.length && <p className="notice">You have no classes yet. Create one above.</p>}

      <div className="enroll-grid">
        {classes.map(c => <ClassPanel key={c.id} c={c} busy={pending} act={act} seatLabel={seatLabel} onProject={() => setProjector(c)} />)}
      </div>

      {projector && (
        <div className="enroll-projector" role="dialog" aria-modal="true" aria-label={`Join ${projector.name}`}>
          <div className="enroll-projector-card">
            <p className="kicker">Create Your Crawler · {projector.name}</p>
            <div className="enroll-qr big" dangerouslySetInnerHTML={{ __html: projector.qr }} />
            <p className="enroll-code-big" aria-label={`Class code ${projector.code.split('').join(' ')}`}>{projector.code}</p>
            <p>Open Dungeon 404 → <strong>Create Your Crawler</strong> → type this code.</p>
            {!projector.isOpen && <p className="notice warn">Registration is locked for this class. Open it before students scan.</p>}
            <button className="btn" onClick={() => setProjector(null)} autoFocus>Close</button>
          </div>
        </div>
      )}
    </div>
  )
}

function ClassPanel({ c, busy, act, seatLabel, onProject }: { c: ClassCard; busy: boolean; act: (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => void; seatLabel: (cell: number) => string; onProject: () => void }) {
  const [minutes, setMinutes] = useState(30)
  const [seatFor, setSeatFor] = useState<Record<string, string>>({})
  return (
    <section className={`panel enroll-class ${c.isOpen ? 'is-open' : ''}`} aria-labelledby={`ec-${c.id}`}>
      <header className="enroll-class-head">
        <div>
          <h2 id={`ec-${c.id}`}>{c.name}</h2>
          <p className="muted">{c.grade} grade · Period {c.period} · {c.students} enrolled · {c.seated} seated</p>
        </div>
        <span className={`chip ${c.isOpen ? 'warn' : 'ok'}`} role="status">{c.isOpen ? (c.openUntil ? `OPEN until ${time(c.openUntil)}` : 'OPEN') : 'LOCKED'}</span>
      </header>
      <div className="enroll-code-row">
        <div className="enroll-qr" dangerouslySetInnerHTML={{ __html: c.qr }} />
        <div className="stack" style={{ gap: '.4rem' }}>
          <span className="dim">Class code</span>
          <span className="enroll-code">{c.code}</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
            <button className="btn sm" onClick={onProject}>Show on projector</button>
            <button className="btn sm ghost" disabled={busy} onClick={() => { if (window.confirm(`Make a new code for ${c.name}? The current code ${c.code} stops working immediately.`)) act(() => regenerateCodeAction(c.id), `New code for ${c.name}. The old code no longer works.`) }}>New code</button>
          </div>
        </div>
      </div>
      <div className="row enroll-controls">
        {c.isOpen
          ? <button className="btn danger" disabled={busy} onClick={() => act(() => lockRegistrationAction(c.id), `${c.name} is locked.`)}>Lock registration</button>
          : <>
            <select aria-label={`How long ${c.name} stays open`} value={minutes} onChange={e => setMinutes(Number(e.target.value))}>{DURATIONS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select>
            <button className="btn primary" disabled={busy} onClick={() => act(() => openRegistrationAction(c.id, minutes), `${c.name} is open for registration.`)}>Open registration</button>
          </>}
      </div>

      <h3 className="enroll-sub">Waiting for approval <span className="chip">{c.pending.length}</span></h3>
      {!c.pending.length ? <p className="muted">No requests waiting.</p> : (
        <ul className="enroll-list">
          {c.pending.map(p => (
            <li key={p.id} className={p.pinConflict ? 'flag' : ''}>
              <div className="grow">
                <strong>{p.name}</strong> <span className="dim">· {time(p.createdAt)}</span>
                {p.sameName > 0 && <span className="chip warn" title="Another student in this class has the same first name and last initial">Same name as {p.sameName} student{p.sameName === 1 ? '' : 's'}</span>}
                {p.oldCode && <span className="chip">Used the previous code</span>}
                {p.pinConflict && <p className="notice warn enroll-flag">This PIN cannot be used: a student with the same name already uses it, or too many students share the name. Reject, then ask the student to register again with a different PIN.</p>}
              </div>
              <select aria-label={`Seat for ${p.name}`} value={seatFor[p.id] ?? ''} onChange={e => setSeatFor({ ...seatFor, [p.id]: e.target.value })} disabled={p.pinConflict}>
                <option value="">No seat yet</option>
                {c.freeSeats.map(s => <option key={s} value={s}>{seatLabel(s)}</option>)}
              </select>
              <button className="btn sm primary" disabled={busy || p.pinConflict} onClick={() => act(() => approveRegistrationAction(p.id, seatFor[p.id] ? Number(seatFor[p.id]) : null), `${p.name} approved.`)}>Approve</button>
              <button className="btn sm ghost" disabled={busy} onClick={() => { if (window.confirm(`Reject the request from ${p.name}?`)) act(() => rejectRegistrationAction(p.id), `${p.name} rejected.`) }}>Reject</button>
            </li>
          ))}
        </ul>
      )}

      {c.unseated.length > 0 && <>
        <h3 className="enroll-sub">Enrolled, no seat yet <span className="chip">{c.unseated.length}</span></h3>
        <ul className="enroll-list">
          {c.unseated.map(s => (
            <li key={s.id}>
              <div className="grow"><strong>{s.name}</strong> <span className="dim">· {s.crawler}</span></div>
              <select aria-label={`Seat for ${s.name}`} value={seatFor[s.id] ?? ''} onChange={e => setSeatFor({ ...seatFor, [s.id]: e.target.value })}>
                <option value="">Choose a seat</option>
                {c.freeSeats.map(n => <option key={n} value={n}>{seatLabel(n)}</option>)}
              </select>
              <button className="btn sm" disabled={busy || !seatFor[s.id]} onClick={() => act(() => assignSeatAction(c.id, s.id, Number(seatFor[s.id])), `${s.name} seated.`)}>Seat</button>
            </li>
          ))}
        </ul>
      </>}
      <p className="dim enroll-links"><a href={`/teacher/seating?c=${c.id}`}>Open the seating chart</a> · <a href="/teacher/students">Deactivate or move students</a></p>
    </section>
  )
}

function CreateClass({ busy, act }: { busy: boolean; act: (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => void }) {
  const [grade, setGrade] = useState('8th'), [period, setPeriod] = useState(''), [name, setName] = useState('')
  const label = period ? `${grade.slice(0, 1)}.${period}` : ''
  return (
    <details className="panel enroll-create">
      <summary><strong>Create a class</strong> <span className="dim">· registration starts locked</span></summary>
      <form className="row enroll-create-form" onSubmit={e => { e.preventDefault(); act(() => createClassroomAction({ name: name || label, grade, period }), `Class ${name || label} created. Registration is locked until you open it.`) }}>
        <label>Grade<select value={grade} onChange={e => setGrade(e.target.value)}><option value="8th">8th</option><option value="7th">7th</option><option value="6th">6th</option></select></label>
        <label>Period<input value={period} onChange={e => setPeriod(e.target.value.replace(/[^0-9A-Za-z]/g, '').slice(0, 4))} required placeholder="1" inputMode="numeric" style={{ width: '5rem' }} /></label>
        <label>Name<input value={name} onChange={e => setName(e.target.value.slice(0, 60))} placeholder={label || 'e.g. 8.1'} /></label>
        <button className="btn primary" disabled={busy || !period}>Create class</button>
      </form>
    </details>
  )
}
