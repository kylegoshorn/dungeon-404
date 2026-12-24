'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { resetAttributesAction } from '@/app/actions/ascension'
import { correctRaceAction, awardXpAction, undoXpAction, keycardAction, achievementAction, resetIdentityAction, grantItemAction, grantBoxAction, resetCodeAction, setStudentActiveAction, moveStudentAction } from '@/app/actions/teacher'

type R = { ok: true } | { ok: false; error: string }

function useAct() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const act = (fn: () => Promise<R | { ok: boolean; error?: string }>, ok: string) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok } : { t: (r as { error: string }).error, err: true }); if (r.ok) router.refresh()
  })
  return { pending, msg, act }
}

export function StudentTools({ student, earned, achievements, loot, classes, quick, reasons }: {
  student: { id: string; name: string; classroomId: string; active: boolean; keys: Record<'copper' | 'jade' | 'crystal', boolean> }
  earned: string[]; achievements: { id: string; name: string; rarity: string; trigger: string; category: string }[]
  loot: { id: string; kind: string; name: string; rarity: string }[]; classes: { id: string; name: string }[]; quick: number[]; reasons: string[]
}) {
  const { pending, msg, act } = useAct()
  const [amt, setAmt] = useState('')
  const [reason, setReason] = useState(reasons[0] ?? '')
  const [ach, setAch] = useState('')
  const [note, setNote] = useState('')
  const [item, setItem] = useState('')
  const [code, setCode] = useState('')
  const [move, setMove] = useState(student.classroomId)
  const id = student.id
  const xp = (n: number) => act(() => awardXpAction({ studentIds: [id], delta: n, reason, requestId: crypto.randomUUID() }), `${n > 0 ? '+' : ''}${n} XP recorded`)
  const earnedSet = new Set(earned)
  return (
    <section className="panel">
      <div className="panel-title"><h2>Teacher tools</h2></div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}>
        <div className="stack">
          <strong>XP</strong>
          <div className="row">{quick.map(n => <button key={n} className="btn sm term" disabled={pending} onClick={() => xp(n)}>+{n}</button>)}</div>
          <div className="row">
            <input aria-label="XP amount" inputMode="numeric" placeholder="± amount" value={amt} onChange={e => setAmt(e.target.value.replace(/[^\d-]/g, ''))} style={{ width: 100 }} />
            <select aria-label="Reason" value={reason} onChange={e => setReason(e.target.value)}>{reasons.map(r => <option key={r}>{r}</option>)}<option value="Correction">Correction</option></select>
            <button className="btn sm" disabled={pending || !Number(amt)} onClick={() => { xp(Math.trunc(Number(amt))); setAmt('') }}>Apply</button>
          </div>
          <strong>Keycards</strong>
          <div className="row">{(['copper', 'jade', 'crystal'] as const).map(k => <button key={k} className={`btn sm keychip ${k}`} aria-pressed={student.keys[k]} disabled={pending} onClick={() => act(() => keycardAction(id, k, !student.keys[k]), `${k} keycard ${student.keys[k] ? 'removed' : 'awarded'}`)}>{k}</button>)}</div>
          <p className="dim">Each keycard gives its one-time +100 XP bonus once per season, like OASIS keys.</p>
        </div>
        <div className="stack">
          <strong>Achievements</strong>
          <select aria-label="Achievement" value={ach} onChange={e => setAch(e.target.value)}>
            <option value="">Choose an achievement…</option>
            {achievements.map(a => <option key={a.id} value={a.id}>{earnedSet.has(a.id) ? '✔ ' : ''}{a.name} · {a.category}{a.trigger !== 'teacher' ? ' (auto)' : ''}</option>)}
          </select>
          <input aria-label="Note (optional)" placeholder="Note (optional, private)" maxLength={200} value={note} onChange={e => setNote(e.target.value)} />
          <div className="row">
            <button className="btn sm primary" disabled={!ach || pending || earnedSet.has(ach)} onClick={() => act(() => achievementAction([id], ach, true, note), 'Achievement awarded')}>Award</button>
            <button className="btn sm danger" disabled={!ach || pending || !earnedSet.has(ach)} onClick={() => confirm('Revoke this achievement?') && act(() => achievementAction([id], ach, false), 'Achievement revoked')}>Revoke</button>
          </div>
          <strong>Grant a collectible or box</strong>
          <select aria-label="Collectible" value={item} onChange={e => setItem(e.target.value)}><option value="">Choose…</option>{loot.map(l => <option key={l.id} value={l.id}>{l.kind}: {l.name} ({l.rarity})</option>)}</select>
          <div className="row">
            <button className="btn sm" disabled={!item || pending} onClick={() => act(() => grantItemAction(id, item), 'Collectible granted')}>Grant item</button>
            <button className="btn sm" disabled={pending} onClick={() => act(() => grantBoxAction([id], 'box-standard', 'Teacher reward'), 'Standard box granted')}>Grant standard box</button>
          </div>
        </div>
        <div className="stack">
          <strong>Class change</strong>
          <div className="row">
            <button className="btn sm" disabled={pending} onClick={() => act(() => resetIdentityAction(id, 'cooldown'), 'Change cooldown cleared')}>Allow change now</button>
            <button className="btn sm" disabled={pending} onClick={() => confirm('Clear the class so the student can choose again?') && act(() => resetIdentityAction(id, 'class'), 'Class reset')}>Reset class</button>
          </div>
          <strong>Account (fictional demo student)</strong>
          <div className="row">
            <input aria-label="New six-digit PIN" inputMode="numeric" placeholder="New 6-digit PIN" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} style={{ width: 180 }} />
            <button className="btn sm" disabled={pending || code.length !== 6} onClick={() => { act(() => resetCodeAction(id, code), 'PIN changed; old sessions signed out'); setCode('') }}>Set PIN</button>
          </div>
          <div className="row">
            <select aria-label="Move to class" value={move} onChange={e => setMove(e.target.value)}>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <button className="btn sm" disabled={pending || move === student.classroomId} onClick={() => act(() => moveStudentAction(id, move), 'Moved to new class')}>Move</button>
          </div>
          <button className={`btn sm ${student.active ? 'danger' : 'term'}`} disabled={pending} onClick={() => confirm(student.active ? 'Deactivate this account? Their data is kept.' : 'Reactivate this account?') && act(() => setStudentActiveAction(id, !student.active), student.active ? 'Deactivated' : 'Reactivated')}>{student.active ? 'Deactivate account' : 'Reactivate account'}</button>
        </div>
      </div>
    </section>
  )
}

/** Audited corrections of a race chosen by accident and of confirmed stat points. A reason is always required. */
export function CharacterCorrections({ id, races, raceId, raceName, locked, quarter, points, log }: {
  id: string; races: { id: string; name: string }[]; raceId: string | null; raceName: string | null; locked: boolean; quarter: string | null
  points: { highestLevel: number; unspent: number; spent: number } | null; log: { at: string; actor: string; race: string | null; reason: string }[]
}) {
  const { pending, msg, act } = useAct()
  const [race, setRace] = useState(''), [reason, setReason] = useState('')
  const ok = reason.trim().length >= 3
  return (
    <section className="panel stack" aria-labelledby="cc-title">
      <div className="panel-title"><h2 id="cc-title">Race and stat point corrections</h2><span className="dim">Every change is recorded with your name and reason</span></div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <p className="muted" style={{ margin: 0 }}>Race: <strong>{raceName ?? 'none yet'}</strong> · {locked ? `locked for ${quarter ?? 'this quarter'}` : 'not confirmed this quarter; the student can choose'}{points && <> · Stat points: <strong>{points.spent}</strong> spent, <strong>{points.unspent}</strong> to spend (highest level {points.highestLevel})</>}</p>
      <label style={{ display: 'grid', gap: '.2rem' }}>Reason (required)<input value={reason} maxLength={200} placeholder="Picked by accident" onChange={e => setReason(e.target.value)} /></label>
      <div className="row">
        <select aria-label="Correct race" value={race} onChange={e => setRace(e.target.value)}><option value="">Choose the right race…</option>{races.filter(r => r.id !== raceId).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        <button className="btn sm" disabled={pending || !ok || !race} onClick={() => act(() => correctRaceAction(id, race, reason), 'Race corrected and locked for the quarter')}>Set this race</button>
        <button className="btn sm" disabled={pending || !ok || !locked} onClick={() => act(() => correctRaceAction(id, null, reason), 'The student can choose a race again')}>Let the student choose again</button>
        {points && <button className="btn sm danger" disabled={pending || !ok || !points.spent} onClick={() => confirm(`Give back all ${points.spent} spent stat points? The student can place them again.`) && act(() => resetAttributesAction(id, reason, crypto.randomUUID()), 'Stat points returned')}>Return spent stat points</button>}
      </div>
      {log.length > 0 && <ul className="plain dim">{log.map((l, i) => <li key={i}>{new Date(l.at).toLocaleDateString()} · {l.actor} · {l.race ? `set to ${l.race}` : 'choice reopened'} · {l.reason}</li>)}</ul>}
    </section>
  )
}

export function XpHistory({ rows }: { rows: { id: string; delta: number; resulting_xp: number; reason: string | null; category: string; created_at: string; undone_at: string | null; reverses_id: string | null; actor: string | null;current_xp:number;event_count:number;undone_count:number }[] }) {
  const { pending, msg, act } = useAct()
  return (
    <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`}>{msg.t}</p>}
      <table><thead><tr><th>When</th><th>XP</th><th>Total</th><th>Reason</th><th></th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.id} style={{ opacity: r.undone_at ? .45 : 1 }}>
          <td className="dim mono">{new Date(r.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</td>
          <td className="mono" style={{ color: r.delta > 0 ? 'var(--term)' : 'var(--danger)' }}>{r.delta > 0 ? '+' : ''}{r.delta}</td>
          <td className="mono">{r.resulting_xp}</td>
          <td>{r.reason ?? r.category}{r.undone_at ? ' (undone)' : ''}<span className="dim">{r.actor ? ` · ${r.actor}` : ''}</span></td>
          <td>{!r.undone_at && !r.reverses_id && <button className="btn xs ghost" disabled={pending} onClick={() => act(() => undoXpAction(r.id,{xp:r.current_xp,events:r.event_count,undone:r.undone_count}), 'Undone')}>Undo</button>}</td>
        </tr>)}</tbody></table>
    </div>
  )
}
