'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { reconcilePreviewAction, reconcileApplyAction } from '@/app/actions/curriculum'

const TYPE_LABEL: Record<string, string> = { add: 'New lesson', retire: 'Retired from guide', update: 'Renamed / changed', reorder: 'Guide order' }
const fmt = (d: string | null) => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'no date (does not fit)'

export function ReconcileClient({ classes }: { classes: any[] }) {
  return <div className="stack">{classes.map(c => <ClassCard key={c.classroomId} c={c} siblings={classes.filter(x => x.grade === c.grade && x.classroomId !== c.classroomId)} />)}</div>
}

function ClassCard({ c, siblings }: { c: any; siblings: any[] }) {
  const router = useRouter(), [busy, start] = useTransition()
  const [picked, setPicked] = useState<string[]>([])
  const [preview, setPreview] = useState<any>(null), [msg, setMsg] = useState(''), [done, setDone] = useState<any>(null)
  const toggle = (id: string, on: boolean) => { setPreview(null); setPicked(on ? [...picked, id] : picked.filter(x => x !== id)) }
  const show = () => start(async () => { setMsg(''); const r = await reconcilePreviewAction(c.classroomId, picked); if (r.ok) setPreview(r.data); else setMsg(r.error) })
  const apply = () => start(async () => {
    const r = await reconcileApplyAction(c.classroomId, preview.version, picked)
    if (!r.ok) { setMsg(r.error); return }
    setDone(r.data); setPreview(null); setPicked([]); router.refresh()
  })
  const p = preview ?? c
  return <section className="panel stack" aria-labelledby={`rc-${c.classroomId}`}>
    <div className="row spread"><h2 id={`rc-${c.classroomId}`}>{c.name}</h2><span className="muted">{c.historyKept} completed / published entries kept as history · plan v{c.version}</span></div>
    {done && <p className="notice ok" role="status">Applied to {c.name}: {done.added} added · {done.updated} entries updated · {done.redated} re-dated{done.overflow ? ` · ${done.overflow} do not fit` : ''}. Other classes were not changed.</p>}
    {!c.proposals.length ? <p className="muted">This class plan already matches the curriculum. Nothing to change.</p> : <>
      <fieldset className="stack"><legend>Changes for this class ({c.proposals.length})</legend>
        <div className="row"><button type="button" className="btn ghost" onClick={() => { setPreview(null); setPicked(c.proposals.map((x: any) => x.id)) }}>Select all</button>
          <button type="button" className="btn ghost" onClick={() => { setPreview(null); setPicked([]) }}>Select none</button>
          {siblings.length > 0 && <span className="muted small">Other {c.grade} grade classes are listed separately and change only when you apply there.</span>}</div>
        {c.proposals.map((x: any) => <label key={x.id} className="check proposal">
          <input type="checkbox" checked={picked.includes(x.id)} onChange={e => toggle(x.id, e.target.checked)} />
          <span><span className={'badge ' + x.type}>{TYPE_LABEL[x.type]}</span> <strong>{x.label}</strong><br /><span className="muted small">{x.detail}</span></span></label>)}
      </fieldset>
      <div className="row"><button className="btn" disabled={busy || !picked.length} onClick={show}>Preview {picked.length} selected for {c.name}</button></div>
    </>}
    {(preview || !c.proposals.length) && <div className="stack">
      {preview && <h3>Preview for {c.name} (not applied yet)</h3>}
      {p.changes.length > 0 && <details open={Boolean(preview)}><summary>{p.changes.length} future {p.changes.length === 1 ? 'date changes' : 'dates change'}</summary>
        <div className="table-wrap"><table><thead><tr><th>Entry</th><th>Now</th><th>After</th></tr></thead><tbody>
          {p.changes.slice(0, 80).map((x: any) => <tr key={x.id}><td>{x.label}</td><td>{x.before ? fmt(x.before) : 'new'}</td><td>{fmt(x.after)}</td></tr>)}</tbody></table></div></details>}
      <p className="small">Open instructional days: {p.openDates.length ? p.openDates.map(fmt).join(', ') : 'none'} · Planned flex days: {p.flexEntries.length ? p.flexEntries.map((f: any) => fmt(f.date)).join(', ') : 'none'}</p>
      {p.warnings.map((w: string, i: number) => <p key={i} className="notice warn">{w}</p>)}
      {preview && <div className="row sticky-actions"><button className="btn primary" disabled={busy} onClick={apply}>Confirm: apply {picked.length} change{picked.length === 1 ? '' : 's'} to {c.name} only</button>
        <button className="btn ghost" disabled={busy} onClick={() => setPreview(null)}>Cancel</button></div>}
    </div>}
    {msg && <p className="notice err" role="alert">{msg}</p>}
  </section>
}
