'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { networkRecoveryAction, securityAction } from '@/app/actions/security'
import type { NetworkRow, SecurityRow } from '@/lib/security/accounts'

type Code = { id: string; name: string; crawler: string; code: string }
type Teacher = { id: string; name: string; username: string; mustChange: boolean }

export function SecurityClient({ rows, lockMinutes, admin, teachers, networks = [], networkLock }: { rows: SecurityRow[]; lockMinutes: number; admin: boolean; teachers: Teacher[]; networks?: NetworkRow[]; networkLock?: { max: number; minutes: number; watch: number } }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState(''), [err, setErr] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [codes, setCodes] = useState<Code[]>([])
  const [temp, setTemp] = useState<{ username: string; temporaryPassword: string } | null>(null)
  const call = (action: string, payload: Record<string, unknown>, done: (r: unknown) => void) => start(async () => {
    setErr(''); setMsg('')
    const r = await securityAction(action, payload)
    if (!r.ok) { setErr(r.error); return }
    done(r.result); router.refresh()
  })
  // P2-H: every real account whose PIN is not KNOWN to be six digits needs a replacement before classroom launch.
  // "unknown" is treated like "legacy-short" (never inferred from the hash). Demo accounts are fictional and excluded.
  const needs = rows.filter(r => r.pin === 'legacy-short' || r.pin === 'unknown')
  const replace = () => {
    const n = chosen.length
    if (!confirm(`Replace ${n} student PIN${n === 1 ? ' with a new 6-digit PIN' : 's with new 6-digit PINs'}?\n\nThe old PIN${n === 1 ? ' stops' : 's stop'} working immediately and ${n === 1 ? 'that student is' : 'those students are'} signed out on every device. XP, characters, grades and work are not changed. The new PINs are shown once on this page.`)) return
    call('replace-codes', { studentIds: chosen, confirm: true }, r => { setCodes(r as Code[]); setChosen([]) })
  }
  return <div className="stack">
    {err && <p className="notice err" role="alert">{err}</p>}
    {msg && <p className="notice ok" role="status">{msg}</p>}
    {codes.length > 0 && <section className="panel print-codes">
      <div className="panel-title"><h2>New student PINs</h2><button className="btn sm no-print" onClick={() => window.print()}>Print</button><button className="btn sm ghost no-print" onClick={() => setCodes([])}>Done (hide codes)</button></div>
      <p className="dim no-print">Shown once. Only a secure hash is stored, so write them down or print this list before leaving the page.</p>
      <div className="table-wrap"><table><thead><tr><th>Student</th><th>Crawler name</th><th>New PIN</th></tr></thead><tbody>{codes.map(c => <tr key={c.id}><td>{c.name}</td><td className="mono">{c.crawler}</td><td className="mono"><strong>{c.code}</strong></td></tr>)}</tbody></table></div>
    </section>}
    <section className="panel no-print">
      <div className="panel-title"><h2>Student PINs and lockouts</h2><span className={needs.length ? 'chip warn' : 'chip ok'} data-testid="pin-readiness">{needs.length ? `${needs.length} PIN${needs.length === 1 ? ' needs' : 's need'} replacing` : 'Every PIN is six digits'}</span></div>
      <p className="dim">Student PINs must be exactly six digits before classroom launch. “Needs replacing” means a 4–5 digit PIN was seen at sign-in, or the length is not known yet (never guessed from the stored hash).</p>
      <div className="row">
        <button className="btn sm ghost" onClick={() => setChosen(needs.map(r => r.id))}>Select PINs needing replacement ({needs.length})</button>
        <button className="btn sm ghost" onClick={() => setChosen([])}>Clear selection</button>
        <button className="btn sm primary" disabled={pending || !chosen.length} onClick={replace}>{chosen.length === 1 ? 'Replace with a new 6-digit PIN (1)' : `Replace with new 6-digit PINs (${chosen.length})`}</button>
      </div>
      <div className="table-wrap"><table><thead><tr><th></th><th>Student</th><th>Crawler name</th><th>PIN</th><th>Sign-in</th><th></th></tr></thead><tbody>
        {rows.map(r => <tr key={r.id}>
          <td><input type="checkbox" aria-label={`Select ${r.name}`} checked={chosen.includes(r.id)} onChange={e => setChosen(e.target.checked ? [...chosen, r.id] : chosen.filter(x => x !== r.id))} /></td>
          <td>{r.name}</td><td className="mono">{r.crawler}</td>
          <td><PinChip status={r.pin} /></td>
          <td>{r.locked ? <span className="chip warn">Locked ({r.attempts} tries in {lockMinutes} min)</span> : <span className="dim">{r.attempts ? `${r.attempts} recent tries` : 'Normal'}</span>}</td>
          <td>{r.attempts > 0 && <button className="btn xs" disabled={pending} onClick={() => { const reason = prompt(`Why clear the sign-in lockout for ${r.name}? (recorded in the audit log)`); if (reason) call('clear-lockout', { studentId: r.id, reason }, () => setMsg(`Lockout cleared for ${r.name}.`)) }}>Clear lockout</button>}</td>
        </tr>)}
      </tbody></table></div>
      <p className="dim">Lockouts expire on their own after {lockMinutes} minutes. Clearing one does not reveal or change the student’s code.</p>
    </section>
    {admin && networkLock && <NetworkRecovery networks={networks} lock={networkLock} />}
    {admin && <section className="panel no-print">
      <div className="panel-title"><h2>Teacher account recovery (administrator)</h2></div>
      <p className="dim">Confirm the teacher’s identity in person or through the district before resetting. The teacher receives a one-time temporary password and must choose a new one at next sign-in. Their sessions are signed out.</p>
      {temp && <p className="notice ok" role="status">Temporary password for <strong>{temp.username}</strong>: <code className="mono">{temp.temporaryPassword}</code> (shown once).</p>}
      <div className="table-wrap"><table><tbody>{teachers.map(t => <tr key={t.id}><td>{t.name}</td><td className="mono">{t.username}</td><td>{t.mustChange ? <span className="chip warn">Must change password</span> : null}</td>
        <td><button className="btn xs" disabled={pending} onClick={() => { const reason = prompt(`Reset ${t.name}'s password? Enter the reason and how identity was confirmed (audited).`); if (reason) call('recover-teacher', { teacherId: t.id, reason }, r => setTemp(r as { username: string; temporaryPassword: string })) }}>Reset password</button></td></tr>)}</tbody></table></div>
    </section>}
  </div>
}

function PinChip({ status }: { status: SecurityRow['pin'] }) {
  if (status === 'six-digit') return <span className="chip ok">Six digits</span>
  if (status === 'legacy-short') return <span className="chip warn">Legacy 4–5 digits</span>
  if (status === 'demo') return <span className="dim">Fictional demo</span>
  return <span className="chip warn" title="Set before the six-digit policy and not yet confirmed at sign-in">Unknown length</span>
}

/** P2-G: one network at a time, with a required reason and an explicit confirmation. Administrators only. */
function NetworkRecovery({ networks, lock }: { networks: NetworkRow[]; lock: { max: number; minutes: number; watch: number } }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState<string | null>(null)
  const [reason, setReason] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [msg, setMsg] = useState(''), [err, setErr] = useState('')
  const label = (n: NetworkRow) => `${n.network}${networks.filter(x => x.network === n.network).length > 1 ? ` (${networks.filter(x => x.network === n.network).indexOf(n) + 1})` : ''}`
  const choose = (ref: string | null) => { setOpen(ref); setReason(''); setConfirmed(false); setErr('') }
  const submit = (n: NetworkRow) => start(async () => {
    setErr(''); setMsg('')
    const r = await networkRecoveryAction({ ref: n.ref, reason, confirm: confirmed, expected: n.failures })
    if (!r.ok) { setErr(r.error); if (/changed since the page loaded|no counted sign-in failures now/.test(r.error)) { choose(null); router.refresh() } return }
    const out = r.result as { cleared: number; result: string }
    setMsg(out.cleared ? `Cleared ${out.cleared} counted failure${out.cleared === 1 ? '' : 's'} for network ${label(n)}. Recorded in the audit log.` : `Network ${label(n)} had no counted failures left. Recorded in the audit log.`)
    choose(null); router.refresh()
  })
  const ok = reason.trim().length >= 5 && reason.trim().length <= 200 && confirmed
  return <section className="panel no-print net-recovery" aria-labelledby="net-recovery-title">
    <div className="panel-title"><h2 id="net-recovery-title">Network sign-in recovery (administrator)</h2><span className="dim">Limit {lock.max} failures per network in {lock.minutes} min</span></div>
    <p className="dim">When a whole classroom network is locked out, clear that one network’s counted failures. In-progress sign-ins, individual student lockouts, staff lockouts and other networks are not changed, and the limit stays on. Networks are shown masked.</p>
    {err && <p className="notice err" role="alert">{err}</p>}
    {msg && <p className="notice ok" role="status">{msg}</p>}
    {networks.length === 0 ? <p className="dim">No network has {lock.watch} or more counted failures right now.</p> :
    <div className="table-wrap"><table><thead><tr><th>Network</th><th>Counted failures</th><th>State</th><th>Estimated recovery</th><th></th></tr></thead><tbody>
      {networks.map(n => <tr key={n.ref}>
        <td className="mono">{label(n)}</td>
        <td>{n.failures} / {lock.max}</td>
        <td>{n.locked ? <span className="chip warn">Locked</span> : <span className="dim">Near limit</span>}</td>
        <td>{n.recoversInMinutes ? `About ${n.recoversInMinutes} min` : <span className="dim">Not locked</span>}</td>
        <td>{open === n.ref ? <button className="btn sm ghost" disabled={pending} onClick={() => choose(null)}>Cancel</button> : <button className="btn sm" disabled={pending} onClick={() => choose(n.ref)}>Clear…</button>}</td>
      </tr>)}
    </tbody></table></div>}
    {networks.filter(n => n.ref === open).map(n => <form key={n.ref} className="net-recovery-form" onSubmit={e => { e.preventDefault(); if (ok) submit(n) }}>
      <label>Reason (required, recorded in the audit log)
        <textarea value={reason} maxLength={200} rows={2} required minLength={5} onChange={e => setReason(e.target.value)} placeholder="e.g. Period 3 class shares one school network; verified with the teacher" /></label>
      <label className="row"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> I confirm clearing {n.failures} counted failure{n.failures === 1 ? '' : 's'} for network <span className="mono">{label(n)}</span> only.</label>
      <div className="row"><button className="btn sm primary" disabled={pending || !ok}>Clear this network</button><button type="button" className="btn sm ghost" disabled={pending} onClick={() => choose(null)}>Cancel</button></div>
    </form>)}
  </section>
}
