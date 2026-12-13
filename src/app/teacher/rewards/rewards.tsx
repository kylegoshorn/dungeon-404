'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ContentArt, RarityBadge } from '@/components/art'
import { achievementAction, grantBoxAction } from '@/app/actions/teacher'

type Ach = { id: string; kind: string; name: string; rarity: string; description: string; data: { category: string; condition: string; trigger: { type: string } } }

export function Rewards({ roster, achievements, boxes, earned }: { roster: { id: string; name: string }[]; achievements: Ach[]; boxes: { id: string; name: string }[]; earned: Record<string, number> }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [ach, setAch] = useState<Ach | null>(null)
  const [box, setBox] = useState(boxes[0]?.id ?? '')
  const [reason, setReason] = useState('')
  const [filter, setFilter] = useState<'teacher' | 'all'>('teacher')
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, ok: string) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); router.refresh() })
  const ids = [...sel]
  const list = achievements.filter(a => filter === 'all' || a.data.trigger.type === 'teacher')
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', alignItems: 'start' }}>
      <section className="panel stack">
        <div className="panel-title"><h2>1. Choose crawlers ({sel.size})</h2><div className="row"><button className="btn xs ghost" onClick={() => setSel(new Set(roster.map(r => r.id)))}>All</button><button className="btn xs ghost" onClick={() => setSel(new Set())}>None</button></div></div>
        <div className="row" style={{ gap: '.3rem' }}>{roster.map(r => <button key={r.id} className="btn xs" aria-pressed={sel.has(r.id)} onClick={() => setSel(s => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n })}>{r.name}</button>)}</div>
        {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
        <div className="panel-title"><h2>Grant a compensation box</h2></div>
        <div className="row"><select aria-label="Box" value={box} onChange={e => setBox(e.target.value)}>{boxes.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          <input placeholder="Reason (shown to student)" maxLength={80} value={reason} onChange={e => setReason(e.target.value)} />
          <button className="btn sm primary" disabled={!sel.size || pending} onClick={() => run(() => grantBoxAction(ids, box, reason), `Box granted to ${ids.length}`)}>Grant</button></div>
      </section>
      <section className="panel stack">
        <div className="panel-title"><h2>2. Achievement</h2><select aria-label="Filter" value={filter} onChange={e => setFilter(e.target.value as never)}><option value="teacher">Teacher-confirmed</option><option value="all">All (incl. automatic)</option></select></div>
        {ach && <div className="panel row"><ContentArt item={ach} size={56} /><div style={{ flex: 1 }}><strong>{ach.name}</strong> <RarityBadge rarity={ach.rarity} /><div className="dim">{ach.description} · {ach.data.condition}</div></div>
          <button className="btn sm primary" disabled={!sel.size || pending} onClick={() => run(() => achievementAction(ids, ach.id, true), `Awarded to ${ids.length} (already-earned skipped)`)}>Award to {sel.size}</button>
          <button className="btn sm ghost" disabled={!sel.size || pending} onClick={() => confirm(`Revoke from ${sel.size}?`) && run(() => achievementAction(ids, ach.id, false), 'Revoked')}>Revoke</button></div>}
        <div style={{ maxHeight: 560, overflowY: 'auto' }}><table><tbody>{list.map(a => <tr key={a.id} style={{ cursor: 'pointer', background: ach?.id === a.id ? '#2a2210' : undefined }} onClick={() => setAch(a)}>
          <td><ContentArt item={a} size={30} /></td><td><strong>{a.name}</strong><div className="dim">{a.data.category} · {a.data.condition}</div></td><td><RarityBadge rarity={a.rarity} /></td><td className="mono dim">{earned[a.id] ?? 0}/{roster.length}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  )
}
