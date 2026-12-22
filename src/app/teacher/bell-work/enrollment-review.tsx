'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { bellAction } from '@/app/actions/bell-work'

type Row = { student_id: string; name: string; reason: string }

/** Roster changes since this session was prepared. Every change is a reviewed teacher decision. */
export function EnrollmentReview({ sessionId, joined, departed }: { sessionId: string; joined: Row[]; departed: Row[] }) {
  const router = useRouter(), [busy, start] = useTransition(), [message, setMessage] = useState('')
  const [add, setAdd] = useState<Record<string, 'skip' | 'required' | 'not required'>>({})
  const [release, setRelease] = useState<string[]>([])
  // After the last change is applied the refreshed lists are empty; keep the teacher's confirmation on screen.
  if (!joined.length && !departed.length) return message ? <p className="notice" role="status">{message}</p> : null
  const chosen = Object.entries(add).filter(([, v]) => v !== 'skip').map(([id, disposition]) => ({ id, disposition }))
  const apply = () => start(async () => {
    const r = await bellAction('enrollment', { sessionId, add: chosen, release })
    setMessage(r.ok ? `Saved: ${r.result.added} added, ${r.result.released} marked not required.` : r.error)
    if (r.ok) { setAdd({}); setRelease([]); router.refresh() }
  })
  return <section className="panel stack" aria-labelledby="enroll-review">
    <h2 id="enroll-review">Roster changes since preparation</h2>
    <p className="muted">This session's roster was saved when Bell Work was prepared. Nothing changes until you decide. Responses and attendance already recorded are never altered.</p>
    {joined.length > 0 && <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Joined the class</th><th>Decision</th></tr></thead><tbody>
      {joined.map(r => <tr key={r.student_id}><td>{r.name}</td><td><select aria-label={`Decision for ${r.name}`} value={add[r.student_id] ?? 'skip'} onChange={e => setAdd({ ...add, [r.student_id]: e.target.value as 'skip' })}>
        <option value="skip">Leave off this session</option><option value="required">Add · required (same deadline)</option><option value="not required">Add · not required</option></select></td></tr>)}
    </tbody></table></div>}
    {departed.length > 0 && <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Left after preparation (no response)</th><th>Reason</th><th>Mark not required</th></tr></thead><tbody>
      {departed.map(r => <tr key={r.student_id}><td>{r.name}</td><td>{r.reason}</td><td><input type="checkbox" aria-label={`Mark ${r.name} not required`} checked={release.includes(r.student_id)} onChange={e => setRelease(e.target.checked ? [...release, r.student_id] : release.filter(x => x !== r.student_id))} /></td></tr>)}
    </tbody></table></div>}
    <div className="row"><button className="btn primary" disabled={busy || (!chosen.length && !release.length)} onClick={apply}>Apply reviewed changes</button></div>
    {message && <p className="notice" role="status">{message}</p>}
  </section>
}
