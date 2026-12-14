import { FilterBar, SearchField } from '@/components/ui/core'
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { aiStatus, monthlyUsage } from '@/lib/studio/ai'
import { STUDIO_KINDS, KIND_LABEL } from '@/lib/studio/schema'
import { ContentArt, RarityBadge } from '@/components/art'
import { Generator } from './generator'

export const metadata = { title: 'Content Studio' }
const STATUSES = ['draft', 'review', 'approved', 'published', 'retired']

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ kind?: string; status?: string; origin?: string; q?: string }> }) {
  await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  const kind = STUDIO_KINDS.includes(sp.kind as never) ? sp.kind! : ''
  const status = STATUSES.includes(sp.status ?? '') ? sp.status! : ''
  const origin = ['library', 'template', 'ai', 'teacher'].includes(sp.origin ?? '') ? sp.origin! : ''
  const q = (sp.q ?? '').slice(0, 60)
  const [rows, counts, cfg, used] = await Promise.all([
    db.query<Row>(`select id, kind, name, rarity, slot, status, origin, data, updated_at from content
      where kind = any(array(select jsonb_array_elements_text($1::jsonb))) and ($2 = '' or kind = $2) and ($3 = '' or status = $3) and ($4 = '' or origin = $4) and ($5 = '' or name ilike '%' || $5 || '%')
      order by (status in ('draft','review','approved')) desc, updated_at desc limit 300`, [JSON.stringify(STUDIO_KINDS), kind, status, origin, q]),
    db.query<{ status: string; n: number }>(`select status, count(*)::int as n from content where kind = any(array(select jsonb_array_elements_text($1::jsonb))) group by 1`, [JSON.stringify(STUDIO_KINDS)]),
    getConfig(db), monthlyUsage(db),
  ])
  const ai = aiStatus(cfg, used)
  const link = (p: Record<string, string>) => '/teacher/studio?' + new URLSearchParams({ ...(kind && { kind }), ...(status && { status }), ...(origin && { origin }), ...(q && { q }), ...p }).toString()
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Teacher-only · nothing reaches students until you publish it</div><h1>System Content Studio</h1></div>
        <Link href="/teacher/studio/new" className="btn primary">Create from scratch</Link></div>
      <div className="row">{STATUSES.map(s => <Link key={s} href={link({ status: s === status ? '' : s })} className={`btn sm ${s === status ? '' : 'ghost'}`} aria-current={(s === status) ? 'page' : undefined}>{s} ({counts.find(c => c.status === s)?.n ?? 0})</Link>)}</div>
      <Generator kinds={STUDIO_KINDS.map(k => [k, KIND_LABEL[k]])} ai={ai} />
      <FilterBar action="/teacher/studio" aria-label="Filter content">
        <select name="kind" defaultValue={kind} aria-label="Type"><option value="">All types</option>{STUDIO_KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
        <select name="origin" defaultValue={origin} aria-label="Origin"><option value="">Any origin</option><option value="library">Built-in library</option><option value="template">Template generator</option><option value="ai">AI draft</option><option value="teacher">Teacher-made</option></select>
        <SearchField name="q" defaultValue={q} label="Search names" />
        {status && <input type="hidden" name="status" value={status} />}
        <button className="btn sm">Filter</button>
      </FilterBar>
      <div className="panel table-wrap"><table>
        <thead><tr><th></th><th>Name</th><th>Type</th><th>Rarity</th><th>Status</th><th>Origin</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.id}>
            <td><ContentArt item={r as never} size={40} /></td>
            <td><Link href={`/teacher/studio/${r.id}`}><strong>{r.name}</strong></Link>{r.slot ? <span className="dim"> · {r.slot}</span> : null}</td>
            <td>{KIND_LABEL[r.kind]}</td><td><RarityBadge rarity={r.rarity} /></td>
            <td><span className={`chip ${r.status === 'published' ? 'on' : r.status === 'review' || r.status === 'approved' ? 'warn' : ''}`}>{r.status}</span></td>
            <td className="dim">{r.origin}</td>
          </tr>))}</tbody>
      </table>{!rows.length && <p className="muted">Nothing matches.</p>}</div>
    </div>
  )
}
