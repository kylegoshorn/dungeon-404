'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { securityAction } from '@/app/actions/security'
import type { SecurityRow } from '@/lib/security/accounts'

type Code = { id: string; name: string; crawler: string; code: string }
type Teacher = { id: string; name: string; username: string; mustChange: boolean }

export function SecurityClient({ rows, lockMinutes, admin, teachers }: { rows: SecurityRow[]; lockMinutes: number; admin: boolean; teachers: Teacher[] }) {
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
  const short = rows.filter(r => r.shortCode)
  return <div className="stack">
    {err && <p className="notice err" role="alert">{err}</p>}
    {msg && <p className="notice ok" role="status">{msg}</p>}
    {codes.length > 0 && <section className="panel print-codes">
      <div className="panel-title"><h2>New access codes</h2><button className="btn sm no-print" onClick={() => window.print()}>Print</button><button className="btn sm ghost no-print" onClick={() => setCodes([])}>Done (hide codes)</button></div>
      <p className="dim no-print">Shown once. Only a secure hash is stored, so write them down or print this list before leaving the page.</p>
      <div className="table-wrap"><table><thead><tr><th>Student</th><th>Crawler name</th><th>New code</th></tr></thead><tbody>{codes.map(c => <tr key={c.id}><td>{c.name}</td><td className="mono">{c.crawler}</td><td className="mono"><strong>{c.code}</strong></td></tr>)}</tbody></table></div>
    </section>}
    <section className="panel no-print">
      <div className="panel-title"><h2>Access codes and lockouts</h2><span className="dim">{short.length} legacy short code{short.length === 1 ? '' : 's'} seen at sign-in</span></div>
      <div className="row">
        <button className="btn sm ghost" onClick={() => setChosen(short.map(r => r.id))}>Select legacy short codes</button>
        <button className="btn sm ghost" onClick={() => setChosen([])}>Clear selection</button>
        <button className="btn sm primary" disabled={pending || !chosen.length} onClick={() => { if (confirm(`Replace ${chosen.length} access code(s)? The old codes stop working immediately.`)) call('replace-codes', { studentIds: chosen }, r => { setCodes(r as Code[]); setChosen([]) }) }}>Generate new 6-digit codes ({chosen.length})</button>
      </div>
      <div className="table-wrap"><table><thead><tr><th></th><th>Student</th><th>Crawler name</th><th>Code</th><th>Sign-in</th><th></th></tr></thead><tbody>
        {rows.map(r => <tr key={r.id}>
          <td><input type="checkbox" aria-label={`Select ${r.name}`} checked={chosen.includes(r.id)} onChange={e => setChosen(e.target.checked ? [...chosen, r.id] : chosen.filter(x => x !== r.id))} /></td>
          <td>{r.name}</td><td className="mono">{r.crawler}</td>
          <td>{r.shortCode ? <span className="chip warn">Legacy short code</span> : <span className="dim">OK or not yet seen</span>}</td>
          <td>{r.locked ? <span className="chip warn">Locked ({r.attempts} tries in {lockMinutes} min)</span> : <span className="dim">{r.attempts ? `${r.attempts} recent tries` : 'Normal'}</span>}</td>
          <td>{r.attempts > 0 && <button className="btn xs" disabled={pending} onClick={() => { const reason = prompt(`Why clear the sign-in lockout for ${r.name}? (recorded in the audit log)`); if (reason) call('clear-lockout', { studentId: r.id, reason }, () => setMsg(`Lockout cleared for ${r.name}.`)) }}>Clear lockout</button>}</td>
        </tr>)}
      </tbody></table></div>
      <p className="dim">Lockouts expire on their own after {lockMinutes} minutes. Clearing one does not reveal or change the student’s code.</p>
    </section>
    {admin && <section className="panel no-print">
      <div className="panel-title"><h2>Teacher account recovery (administrator)</h2></div>
      <p className="dim">Confirm the teacher’s identity in person or through the district before resetting. The teacher receives a one-time temporary password and must choose a new one at next sign-in. Their sessions are signed out.</p>
      {temp && <p className="notice ok" role="status">Temporary password for <strong>{temp.username}</strong>: <code className="mono">{temp.temporaryPassword}</code> (shown once).</p>}
      <div className="table-wrap"><table><tbody>{teachers.map(t => <tr key={t.id}><td>{t.name}</td><td className="mono">{t.username}</td><td>{t.mustChange ? <span className="chip warn">Must change password</span> : null}</td>
        <td><button className="btn xs" disabled={pending} onClick={() => { const reason = prompt(`Reset ${t.name}'s password? Enter the reason and how identity was confirmed (audited).`); if (reason) call('recover-teacher', { teacherId: t.id, reason }, r => setTemp(r as { username: string; temporaryPassword: string })) }}>Reset password</button></td></tr>)}</tbody></table></div>
    </section>}
  </div>
}
