'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveLinksAction } from '@/app/actions/curriculum'
import { LINK_KINDS, LINK_LABEL } from '@/lib/curriculum/link-kinds'

type L = { kind: string; label: string; url: string | null; cfuLessonId: string | null }
export function LinksEditor({ itemId, initial, cfu }: { itemId: string; initial: L[]; cfu: any[] }) {
  const router = useRouter(), [busy, start] = useTransition(), [links, setLinks] = useState<L[]>(initial), [msg, setMsg] = useState('')
  const set = (i: number, patch: Partial<L>) => setLinks(links.map((l, k) => k === i ? { ...l, ...patch } : l))
  return <div className="stack">
    {links.map((l, i) => <div key={i} className="row">
      <select aria-label="Link type" value={l.kind} onChange={e => set(i, { kind: e.target.value, cfuLessonId: null, url: null })}>{LINK_KINDS.map(k => <option key={k} value={k}>{LINK_LABEL[k]}</option>)}</select>
      <input aria-label="Label" placeholder="Label" value={l.label} onChange={e => set(i, { label: e.target.value })} />
      {l.kind === 'cfu' ? <select aria-label="CFU lesson" value={l.cfuLessonId ?? ''} onChange={e => set(i, { cfuLessonId: e.target.value || null })}><option value="">Choose an existing CFU lesson</option>{cfu.map(c => <option key={c.id} value={c.id}>{c.lesson_number}: {c.lesson_title}</option>)}</select>
        : <input aria-label="Web address" placeholder="https://…" value={l.url ?? ''} onChange={e => set(i, { url: e.target.value })} />}
      <button className="btn ghost" onClick={() => setLinks(links.filter((_, k) => k !== i))}>Remove</button></div>)}
    <div className="row"><button className="btn" onClick={() => setLinks([...links, { kind: 'resource', label: '', url: '', cfuLessonId: null }])}>Add a connection</button>
      <button className="btn primary" disabled={busy} onClick={() => start(async () => { const r = await saveLinksAction(itemId, links as any); setMsg(r.ok ? 'Connections saved.' : r.error); if (r.ok) router.refresh() })}>Save connections</button></div>
    {msg && <p className="notice" role="status">{msg}</p>}
  </div>
}
