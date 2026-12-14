'use client'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { grantAwardsAction, correctAwardAction, revokeAwardAction, publishAwardAction, publishDueAction, dismissRecommendationAction } from '@/app/actions/recognition'

type Award = { id: string; studentId: string; tag: string; name: string; category: string; title: string; detail: string; week: string; weekStart: string; xp: number; status: string; publishOn: string | null; hall: boolean; featured: boolean; revokeReason: string | null }
export type Rec = { key: string; studentId: string; tag: string; name: string; kind: string; label: string; evidence: string; category: string; title: string; sensitive: boolean }

export function AwardsDesk({ classroomId, week, weekLabel, maxBonus, categories, roster, awards, recs = [] }: {
  classroomId: string; week: string; weekLabel: string; maxBonus: number
  categories: { id: string; label: string; title: string }[]
  roster: { id: string; tag: string; name: string }[]
  awards: Award[]
  recs?: Rec[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const blank = { category: categories[0].id, title: '', detail: '', xp: 0, label: weekLabel, publishOn: '', hall: true, rec: '' }
  const [f, setF] = useState(blank)
  const [picked, setPicked] = useState<string[]>([])
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [edit, setEdit] = useState({ title: '', detail: '', xp: 0, category: '', hall: true })
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const shown = useMemo(() => roster.filter(r => !filter || (r.tag + ' ' + r.name).toLowerCase().includes(filter.toLowerCase())), [roster, filter])
  const privateCat = f.category === 'improvement' || f.category === 'academic'
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string, after?: () => void) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true })
    if (r.ok) { after?.(); router.refresh() }
  })
  const grant = () => act(() => grantAwardsAction({ studentIds: picked, category: f.category, title: f.title, detail: f.detail, xpBonus: Number(f.xp) || 0, weekStart: week, weekLabel: f.label, publishOn: f.publishOn || null, hallVisible: f.hall, requestId, recommendationKey: f.rec || null }),
    f.publishOn ? 'Award scheduled. No XP or notification until it is published.' : 'Award granted. The crawler was notified privately.',
    () => { setPicked([]); setF(blank); setRequestId(crypto.randomUUID()) })
  const useRec = (r: Rec) => { setPicked([r.studentId]); setF({ ...blank, category: r.category, title: r.title, detail: '', hall: !r.sensitive, rec: r.key }); document.getElementById('award-form')?.scrollIntoView({ behavior: 'smooth' }) }
  const drafts = awards.filter(a => a.status === 'draft')
  const byWeek = awards.reduce<Record<string, Award[]>>((m, a) => ((m[a.week + ' · ' + a.weekStart] ??= []).push(a), m), {})

  return (
    <div className="stack">
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      {recs.length > 0 && (
        <section className="panel" aria-labelledby="recs-h">
          <div className="panel-title"><h2 id="recs-h">Suggested this week</h2><span className="dim">From verified records only · you decide</span></div>
          <ul className="list">{recs.map(r => (
            <li key={r.key}>
              <div><strong>{r.name}</strong> <span className="dim">({r.tag})</span> · <span className="chip">{r.label}</span>{r.sensitive && <span className="chip warn">Keep private</span>}
                <p className="dim">{r.evidence}</p></div>
              <div className="row"><button className="btn sm primary" disabled={pending} onClick={() => useRec(r)}>Review award</button>
                <DismissButton classroomId={classroomId} recKey={r.key} disabled={pending} onDone={act} /></div>
            </li>))}</ul>
        </section>
      )}
      <section className="panel" id="award-form" aria-labelledby="new-h">
        <div className="panel-title"><h2 id="new-h">New award</h2><span className="dim">{weekLabel}</span></div>
        <div className="grid2" style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))' }}>
          <fieldset className="stack" style={{ border: 0, padding: 0 }}>
            <legend className="dim">Crawlers ({picked.length} selected)</legend>
            <input type="search" placeholder="Filter by name or gamer tag" aria-label="Filter roster" value={filter} onChange={e => setFilter(e.target.value)} />
            <div style={{ maxHeight: 260, overflow: 'auto', display: 'grid', gap: '.25rem' }}>
              {shown.map(r => <label key={r.id} className="row" style={{ gap: '.5rem' }}><input type="checkbox" checked={picked.includes(r.id)} onChange={e => setPicked(e.target.checked ? [...picked, r.id] : picked.filter(x => x !== r.id))} />{r.name} <span className="dim">· {r.tag}</span></label>)}
            </div>
          </fieldset>
          <div className="stack">
            <label>Category<select value={f.category} onChange={e => { const c = categories.find(x => x.id === e.target.value)!; setF({ ...f, category: c.id, hall: !(c.id === 'improvement' || c.id === 'academic') }) }}>{categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
            <label>Award title<input maxLength={60} placeholder={categories.find(c => c.id === f.category)?.title} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
            <label>Description (shown to the crawler)<textarea maxLength={220} rows={2} value={f.detail} onChange={e => setF({ ...f, detail: e.target.value })} placeholder="What they did. Positive and specific. No grades." /></label>
            <div className="row">
              <label>XP bonus (optional)<input type="number" min={0} max={maxBonus} value={f.xp} onChange={e => setF({ ...f, xp: Number(e.target.value) })} style={{ width: 110 }} /></label>
              <label>Week label<input maxLength={40} value={f.label} onChange={e => setF({ ...f, label: e.target.value })} /></label>
              <label>Publish on (optional)<input type="date" value={f.publishOn} onChange={e => setF({ ...f, publishOn: e.target.value })} /></label>
            </div>
            <label className="row"><input type="checkbox" checked={f.hall && !privateCat} disabled={privateCat} onChange={e => setF({ ...f, hall: e.target.checked })} /> Show in the Hall of Legends {privateCat && <span className="dim">(private category)</span>}</label>
            <div className="row"><button className="btn primary" disabled={pending || !picked.length} onClick={grant}>{f.publishOn ? 'Schedule award' : `Grant to ${picked.length || '…'} crawler${picked.length === 1 ? '' : 's'}`}</button></div>
          </div>
        </div>
      </section>
      {drafts.length > 0 && (
        <section className="panel">
          <div className="panel-title"><h2>Scheduled</h2><button className="btn sm" disabled={pending} onClick={() => act(() => publishDueAction(classroomId), 'Due awards published.')}>Publish due awards</button></div>
          <p className="dim">The external scheduler is not active. Drafts publish when you press the button on or after their date, or individually below.</p>
        </section>
      )}
      <section className="panel" aria-labelledby="hist-h">
        <h2 id="hist-h">Award history</h2>
        {!awards.length && <p className="empty-state">No awards yet. The first one is always the most surprising to corporate.</p>}
        {Object.entries(byWeek).map(([wk, list]) => (
          <div key={wk} className="stack"><h3 className="kicker">{wk.split(' · ')[0]}</h3>
            <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Crawler</th><th>Award</th><th>XP</th><th>Status</th><th>Actions</th></tr></thead><tbody>
              {list.map(a => <tr key={a.id}>
                <td>{a.name}<div className="dim">{a.tag}</div></td>
                <td>{editing === a.id ? (
                  <div className="stack">
                    <input aria-label="Title" maxLength={60} value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} />
                    <textarea aria-label="Description" maxLength={220} rows={2} value={edit.detail} onChange={e => setEdit({ ...edit, detail: e.target.value })} />
                    <select aria-label="Category" value={edit.category} onChange={e => setEdit({ ...edit, category: e.target.value })}>{categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
                  </div>) : (<><strong>{a.title}</strong> <span className="chip">{categories.find(c => c.id === a.category)?.label}</span>{!a.hall && <span className="chip">Private</span>}<div className="dim">{a.detail}</div></>)}
                </td>
                <td>{editing === a.id ? <input aria-label="XP bonus" type="number" min={0} max={maxBonus} value={edit.xp} onChange={e => setEdit({ ...edit, xp: Number(e.target.value) })} style={{ width: 80 }} /> : a.xp || '—'}</td>
                <td>{a.status === 'draft' ? `Scheduled ${a.publishOn ?? ''}` : a.status === 'revoked' ? <span title={a.revokeReason ?? ''}>Revoked</span> : 'Active'}</td>
                <td className="row">
                  {a.status !== 'revoked' && (editing === a.id ? <>
                    <button className="btn xs primary" disabled={pending} onClick={() => act(() => correctAwardAction(a.id, { title: edit.title, detail: edit.detail, xpBonus: edit.xp, category: edit.category }), 'Award corrected. XP was adjusted through the ledger if it changed.', () => setEditing(null))}>Save</button>
                    <button className="btn xs ghost" onClick={() => setEditing(null)}>Cancel</button></> : <>
                    <button className="btn xs" disabled={pending} onClick={() => { setEditing(a.id); setEdit({ title: a.title, detail: a.detail, xp: a.xp, category: a.category, hall: a.hall }) }}>Correct</button>
                    {a.status === 'draft' && <button className="btn xs" disabled={pending} onClick={() => act(() => publishAwardAction(a.id), 'Published.')}>Publish now</button>}
                    {a.status === 'active' && !['improvement', 'academic'].includes(a.category) && <button className="btn xs ghost" disabled={pending} onClick={() => act(() => correctAwardAction(a.id, { hallVisible: !a.hall }), a.hall ? 'Hidden from the Hall.' : 'Shown in the Hall.')}>{a.hall ? 'Hide from Hall' : 'Show in Hall'}</button>}
                    <button className="btn xs danger" disabled={pending} onClick={() => { const why = prompt('Reason for undoing this award (kept in the audit history):', ''); if (why !== null) act(() => revokeAwardAction(a.id, why), 'Award undone. Any XP bonus was reversed.') }}>Undo</button></>)}
                </td>
              </tr>)}
            </tbody></table></div>
          </div>))}
      </section>
    </div>
  )
}

function DismissButton({ classroomId, recKey, disabled, onDone }: { classroomId: string; recKey: string; disabled: boolean; onDone: (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => void }) {
  return <button className="btn sm ghost" disabled={disabled} onClick={() => onDone(() => dismissRecommendationAction(classroomId, recKey), 'Suggestion dismissed for this week.')}>Not this week</button>
}
