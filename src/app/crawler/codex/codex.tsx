'use client'
import { TabList } from '@/components/ui/tabs'
import { useMemo, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ContentArt, RarityBadge, type ContentLike } from '@/components/art'
import { AchievementCard } from '@/components/collectible-card'
import { RARITY, RARITIES, type Rarity } from '@/lib/art/kit'
import { craftAction } from '@/app/actions/crawler'
import { play } from '@/lib/client/sfx'

type Entry = ContentLike & { rarity: string; description: string; data: Record<string, unknown>; seasonal: boolean; season: string | null; discovered: boolean; acquired: string | null; how: string; equipped: boolean }
const TABS: [string, string][] = [['race', 'Races'], ['class', 'Classes'], ['item', 'Items'], ['companion', 'Companions'], ['achievement', 'Achievements'], ['title', 'Titles'], ['frame', 'Profile Frames'], ['background', 'Backgrounds'], ['seasonal', 'Seasonal']]
const LOOT = ['item', 'companion', 'title', 'frame', 'background']

export function Codex({ entries, initialTab, salvage, craftCost }: { entries: Entry[]; initialTab: string; salvage: number; craftCost: Record<string, number> }) {
  const router = useRouter()
  const requested = useSearchParams().get('tab') ?? initialTab
  const tab = TABS.some(t => t[0] === requested) ? requested : 'race'
  const [rarity, setRarity] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('default')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Entry | null>(null)
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const inTab = entries.filter(e => tab === 'seasonal' ? e.seasonal : e.kind === tab)
  const list = useMemo(() => {
    let l = inTab.filter(e => (rarity === 'all' || tab === 'race' || e.rarity === rarity) && (status === 'all' || (status === 'found' ? e.discovered : !e.discovered)) && (!q || (e.discovered && e.name.toLowerCase().includes(q.toLowerCase()))))
    if (sort === 'name') l = [...l].sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'rarity') l = [...l].sort((a, b) => RARITIES.indexOf(b.rarity as Rarity) - RARITIES.indexOf(a.rarity as Rarity))
    if (sort === 'recent') l = [...l].sort((a, b) => (b.acquired ?? '').localeCompare(a.acquired ?? ''))
    return l
  }, [inTab, tab, rarity, status, sort, q])
  const total = entries.length, found = entries.filter(e => e.discovered).length
  const tabFound = inTab.filter(e => e.discovered).length
  const recent = entries.filter(e => e.acquired).sort((a, b) => (b.acquired ?? '').localeCompare(a.acquired ?? '')).slice(0, 6)

  const doCraft = (e: Entry) => start(async () => {
    const r = await craftAction(e.id)
    if (!r.ok) { setMsg(r.error); play('error'); return }
    setMsg(`Crafted ${e.name}!`); play('reveal'); setSel({ ...e, discovered: true }); router.refresh()
  })

  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Encyclopedia of the Dungeon</div><h1>The Crawler Codex</h1></div>
        <div style={{ minWidth: 260 }}><div className="row" style={{ justifyContent: 'space-between' }}><span className="mono">DISCOVERED</span><span className="mono">{found}/{total} · {Math.round((found / total) * 100)}%</span></div><div className="bar green"><span style={{ width: `${(found / total) * 100}%` }} /></div></div>
      </div>
      {recent.length > 0 && <section className="panel"><div className="panel-title"><h2>Recently Acquired</h2></div><div className="row">{recent.map(r => <button key={r.id} className="btn ghost" onClick={() => setSel(r)} style={{ minHeight: 60 }}><ContentArt item={r} size={44} /><span>{r.name}</span></button>)}</div></section>}
      <TabList label="Codex categories">{TABS.map(([k, l]) => { const n = entries.filter(e => k === 'seasonal' ? e.seasonal : e.kind === k); if (!n.length) return null; return <button key={k} role="tab" tabIndex={tab === k ? 0 : -1} aria-selected={tab === k} className="btn sm" onClick={() => { window.history.pushState(null, '', '/crawler/codex?tab='+k); setSel(null) }}>{l} {n.filter(e => e.discovered).length}/{n.length}</button> })}</TabList>
      <div className="row">
        {tab !== 'race' && <label>Rarity<select value={rarity} onChange={e => setRarity(e.target.value)}><option value="all">All</option>{RARITIES.map(r => <option key={r} value={r}>{RARITY[r].label}</option>)}</select></label>}
        <label>Status<select value={status} onChange={e => setStatus(e.target.value)}><option value="all">All</option><option value="found">Discovered</option><option value="missing">Undiscovered</option></select></label>
        <label>Sort<select value={sort} onChange={e => setSort(e.target.value)}><option value="default">Catalog order</option><option value="name">Name</option>{tab !== 'race' && <option value="rarity">Rarity</option>}<option value="recent">Recently acquired</option></select></label>
        <label>Search<input value={q} onChange={e => setQ(e.target.value)} placeholder="Discovered names…" /></label>
        <span className="spacer" /><span className="chip">{tabFound}/{inTab.length} in this tab</span>
      </div>
      <div className="select-stage" style={{ gridTemplateColumns: sel ? undefined : '1fr' }}>
        {sel && (
          <aside className="panel preview" aria-live="polite">
            {sel.kind === 'achievement'
              ? <AchievementCard item={sel} earned={sel.discovered} earnedAt={sel.acquired} size="lg" />
              : <span className="tile" style={{ ['--rc' as string]: RARITY[sel.rarity as Rarity]?.color, ['--rg' as string]: RARITY[sel.rarity as Rarity]?.glow, padding: 14 }}><ContentArt item={sel} size={150} silhouette={!sel.discovered} /></span>}
            <h2 style={{ margin: '.6rem 0 .2rem' }}>{sel.discovered ? sel.name : '??? Undiscovered'}</h2>
            {sel.kind !== 'race' && <RarityBadge rarity={sel.rarity} />} {sel.equipped && <span className="chip on">Equipped</span>}
            {sel.discovered ? <>
              <p className="muted" style={{ marginTop: '.6rem' }}>{sel.description}</p>
              {sel.data.lore ? <p className="dim">{String(sel.data.lore)}</p> : null}
              {sel.data.ability ? <p><strong>{String(sel.data.ability)}:</strong> {String(sel.data.abilityText ?? '')}</p> : null}
              {sel.data.effect ? <p><strong>Effect:</strong> {String(sel.data.effect)} <span className="dim">(fictional)</span></p> : null}
              {sel.slot ? <p className="dim">Equipment slot: {sel.slot}</p> : null}
              {sel.acquired && <p className="dim">Acquired {new Date(sel.acquired).toLocaleDateString()}</p>}
            </> : <p className="muted" style={{ marginTop: '.6rem' }}>This entry is still a mystery.</p>}
            <p className="dim"><strong>How to get it:</strong> {sel.how}</p>
            {!sel.discovered && LOOT.includes(sel.kind) && sel.data.lootable !== false && (
              <button className="btn term" disabled={pending || salvage < (craftCost[sel.rarity] ?? 9999)} onClick={() => doCraft(sel)}>Craft for {craftCost[sel.rarity]} salvage (you have {salvage})</button>)}
            {msg && <p className="notice" role="status">{msg}</p>}
            <button className="btn sm ghost" onClick={() => setSel(null)}>Close</button>
          </aside>
        )}
        {tab === 'achievement' ? <div className="ach-grid">
          {list.map(e => (
            <button key={e.id} className="ach-btn" onClick={() => { setSel(e); setMsg('') }} aria-label={e.discovered ? `${e.name}, ${RARITY[e.rarity as Rarity]?.label ?? e.rarity}, earned` : `Undiscovered ${RARITY[e.rarity as Rarity]?.label ?? ''} achievement`}>
              <AchievementCard item={e} earned={e.discovered} earnedAt={e.acquired} />
            </button>))}
          {!list.length && <p className="muted">Nothing matches those filters.</p>}
        </div> :
        <div className="card-grid" style={{ alignContent: 'start' }}>
          {list.map(e => { const r = RARITY[e.rarity as Rarity] ?? RARITY.common; return (
            <button key={e.id} className="ccard" style={{ ['--rc' as string]: e.discovered ? r.color : '#3a2f52', ['--rg' as string]: r.glow }} onClick={() => { setSel(e); setMsg('') }} aria-label={e.discovered ? e.name : `Undiscovered ${e.kind}`}>
              {e.equipped && <span className="flag">EQUIPPED</span>}
              <ContentArt item={e} size={76} silhouette={!e.discovered} />
              <span className="nm">{e.discovered ? e.name : '???'}</span>
              {e.kind !== 'race' && <RarityBadge rarity={e.rarity} />}
            </button>) })}
          {!list.length && <p className="muted">Nothing matches those filters.</p>}
        </div>}
      </div>
      <p className="dim">Collection completion is optional and never required for academic success.</p>
    </div>
  )
}
