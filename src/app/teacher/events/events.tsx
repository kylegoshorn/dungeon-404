'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Glyph } from '@/components/art'
import { createEventAction, contributeEventAction, completeEventAction, cancelEventAction } from '@/app/actions/teacher'

type Tpl = { id: string; name: string; description: string; data: { glyph: string; color: string; objective: string; mode: 'individual' | 'collective'; goal: number; reward: string | null } }
type Ev = { id: string; name: string; announcement: string; objective: string; mode: string; goal: number; progress: number; status: string; classroom_ids: string[]; participants: number; class_names: string; reward_name: string | null; created_at: string }

export function Events({ classes, current, templates, rewards, events, roster }: { classes: { id: string; name: string }[]; current: string | null; templates: Tpl[]; rewards: { id: string; kind: string; name: string; rarity: string }[]; events: Ev[]; roster: { id: string; name: string }[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [tpl, setTpl] = useState<Tpl | null>(null)
  const [form, setForm] = useState({ name: '', goal: 10, mode: 'collective' as 'individual' | 'collective', rewardId: '', classIds: current ? [current] : [] as string[] })
  const [pick, setPick] = useState<Record<string, Set<string>>>({})
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string, after?: () => void) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); if (r.ok) after?.(); router.refresh() })
  const choose = (t: Tpl) => { setTpl(t); setForm(f => ({ ...f, name: t.name, goal: t.data.goal, mode: t.data.mode, rewardId: t.data.reward ?? '' })) }
  const active = events.filter(e => e.status === 'active')
  return (
    <div className="stack">
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <section className="panel">
        <div className="panel-title"><h2>Active events ({active.length})</h2></div>
        {!active.length && <p className="dim">No active events.</p>}
        <div className="stack">{active.map(e => {
          const here = current && e.classroom_ids.includes(current)
          const sel = pick[e.id] ?? new Set<string>()
          return (
            <div key={e.id} className="panel">
              <div className="row" style={{ justifyContent: 'space-between' }}><strong>{e.name}</strong><span className="dim">{e.class_names} · {e.mode}</span></div>
              <p className="muted" style={{ margin: '.3rem 0' }}>{e.objective}</p>
              <div className="row" style={{ justifyContent: 'space-between' }}><span className="mono">{e.progress}/{e.goal}</span><span className="dim">{e.participants} participants{e.reward_name ? ` · reward: ${e.reward_name}` : ''}</span></div>
              <div className="bar gold"><span style={{ width: `${Math.min(100, (e.progress / e.goal) * 100)}%` }} /></div>
              {here && <details style={{ marginTop: '.5rem' }}><summary>Record contributions ({classes.find(c => c.id === current)?.name})</summary>
                <div className="row" style={{ margin: '.5rem 0' }}>
                  <button className="btn xs ghost" onClick={() => setPick(p => ({ ...p, [e.id]: new Set(roster.map(r => r.id)) }))}>Select all</button>
                  <button className="btn xs ghost" onClick={() => setPick(p => ({ ...p, [e.id]: new Set() }))}>Clear</button>
                  <button className="btn xs term" disabled={!sel.size || pending} onClick={() => run(() => contributeEventAction(e.id, [...sel], 1), `+1 for ${sel.size} crawlers`, () => setPick(p => ({ ...p, [e.id]: new Set() })))}>+1 contribution each</button>
                </div>
                <div className="row" style={{ gap: '.3rem' }}>{roster.map(r => <button key={r.id} className="btn xs" aria-pressed={sel.has(r.id)} onClick={() => setPick(p => { const n = new Set(p[e.id] ?? []); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return { ...p, [e.id]: n } })}>{r.name}</button>)}</div>
              </details>}
              <div className="row" style={{ marginTop: '.5rem' }}>
                <button className="btn sm primary" disabled={pending} onClick={() => confirm('Complete this event and reward all participants?') && run(() => completeEventAction(e.id), 'Event completed and rewards delivered')}>Complete & reward</button>
                <button className="btn sm ghost" disabled={pending} onClick={() => confirm('Cancel this event? No rewards will be given.') && run(() => cancelEventAction(e.id), 'Event cancelled')}>Cancel</button>
              </div>
            </div>)
        })}</div>
      </section>
      <section className="panel">
        <div className="panel-title"><h2>Start an event</h2></div>
        <div className="card-grid">{templates.map(t => <button key={t.id} className={`ccard ${tpl?.id === t.id ? 'selected' : ''}`} onClick={() => choose(t)}><Glyph glyph={t.data.glyph} color={t.data.color} size={56} /><span className="nm">{t.name}</span><span className="sub">{t.data.mode} · goal {t.data.goal}</span></button>)}</div>
        {tpl && <form className="stack" style={{ marginTop: '1rem' }} onSubmit={e => { e.preventDefault(); run(() => createEventAction({ templateId: tpl.id, classroomIds: form.classIds, name: form.name, goal: form.goal, mode: form.mode, rewardId: form.rewardId || null }), 'Event started: announcements sent', () => setTpl(null)) }}>
          <p className="muted">{tpl.description}</p>
          <div className="row">
            <label>Name <input value={form.name} maxLength={90} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <label>Goal <input type="number" min={1} max={10000} value={form.goal} onChange={e => setForm({ ...form, goal: Number(e.target.value) })} style={{ width: 100 }} /></label>
            <label>Mode <select value={form.mode} onChange={e => setForm({ ...form, mode: e.target.value as never })}><option value="collective">Collective</option><option value="individual">Individual</option></select></label>
            <label>Reward <select value={form.rewardId} onChange={e => setForm({ ...form, rewardId: e.target.value })}><option value="">Announcement only</option>{rewards.map(r => <option key={r.id} value={r.id}>{r.kind}: {r.name} ({r.rarity})</option>)}</select></label>
          </div>
          <fieldset className="row" style={{ border: 0, padding: 0 }}><legend className="dim">Classes</legend>{classes.map(c => <label key={c.id} className="row" style={{ gap: '.3rem' }}><input type="checkbox" style={{ minHeight: 0 }} checked={form.classIds.includes(c.id)} onChange={e => setForm({ ...form, classIds: e.target.checked ? [...form.classIds, c.id] : form.classIds.filter(x => x !== c.id) })} />{c.name}</label>)}</fieldset>
          <div className="row"><button className="btn primary" disabled={pending || !form.classIds.length}>Start event</button><button type="button" className="btn ghost" onClick={() => setTpl(null)}>Cancel</button></div>
        </form>}
      </section>
      <section className="panel"><div className="panel-title"><h2>Past events</h2></div>
        <table><tbody>{events.filter(e => e.status !== 'active').map(e => <tr key={e.id}><td>{e.name}</td><td className="dim">{e.class_names}</td><td className="mono">{e.progress}/{e.goal}</td><td><span className="chip">{e.status}</span></td></tr>)}</tbody></table>
      </section>
    </div>
  )
}
