'use client'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ContentArt, RarityBadge, type ContentLike } from '@/components/art'
import { CharacterStage, type StageLook } from '@/components/character-stage'
import { crawlerPortraitPath } from '@/lib/art/painted'
import { portraitId } from '@/lib/art/stage/anchors'
import { onCharacter } from '@/lib/art/stage/equipped'
import { Modal } from '@/components/ui/dialog'
import { RARITY, RARITIES, type Rarity } from '@/lib/art/kit'
import type { SetProgress } from '@/lib/collections/progress'
import { craftAction, equipAction } from '@/app/actions/crawler'
import { play } from '@/lib/client/sfx'
import './collection.css'

export type State = 'equipped' | 'owned' | 'available' | 'undiscovered' | 'locked'
export type GalleryItem = ContentLike & { id: string; kind: string; slot: string | null; rarity: string; state: State; quantity: number; cost: number | null; sets: string[]; name: string; description: string; data: Record<string, unknown> }
type Upcoming = { key: string; name: string; tagline: string; accent: string; glow: string; image: string | null; opens: string | null; kinds: { kind: string; rarity: string }[] }
const LABEL: Record<State, string> = { equipped: 'Equipped', owned: 'Owned', available: 'Ready to craft', undiscovered: 'Undiscovered', locked: 'Special reward' }
const SHOW: [string, string, (s: State) => boolean][] = [['all', 'All', () => true], ['mine', 'Owned', s => s === 'owned' || s === 'equipped'], ['craft', 'Ready to craft', s => s === 'available'], ['missing', 'Missing', s => s !== 'owned' && s !== 'equipped']]
const slotOf = (i: GalleryItem) => i.kind === 'item' ? i.slot : i.kind
const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

export function Gallery({ items, sets, initialSet, salvage, upcoming, fitted, look }: { items: GalleryItem[]; sets: SetProgress[]; initialSet: string; salvage: number; upcoming: Upcoming[]; fitted: boolean; look: StageLook }) {
  const router = useRouter()
  const [set, setSet] = useState(initialSet), [show, setShow] = useState('all'), [rarity, setRarity] = useState('all')
  const [open, setOpen] = useState<string | null>(null), [msg, setMsg] = useState(''), [pending, start] = useTransition()
  const test = SHOW.find(s => s[0] === show)![2]
  const list = useMemo(() => items.filter(i => (set === 'all' || i.sets.includes(set)) && test(i.state) && (rarity === 'all' || i.rarity === rarity)).sort((a, b) => Number(b.quantity > 0) - Number(a.quantity > 0)), [items, set, test, rarity])
  const sel = items.find(i => i.id === open) ?? null, mine = items.filter(i => i.quantity > 0).length, current = sets.find(s => s.key === set)
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) => start(async () => {
    const r = await fn().catch(() => ({ ok: false, error: 'The connection dropped. Please try again.' }))
    if (!r.ok) { setMsg(r.error ?? 'Something went wrong.'); play('error'); return }
    setMsg(done); play('select'); router.refresh()
  })
  const isMine = sel ? sel.quantity > 0 : false
  const preview: StageLook | null = sel && isMine && sel.kind !== 'title' ? { ...look, ...(sel.kind === 'background' ? { backdrop: null } : {}), [slotOf(sel) as string]: sel } : null

  // Gear without a painting made for this character is a badge on it, so the window shows the item itself, large.
  const solo = !!sel && sel.kind === 'item' && !onCharacter(portraitId(crawlerPortraitPath(look.raceArt, look.appearance)), sel.id)

  return <div className="stack cg">
    <div className="page-head"><div><div className="kicker">Hall of Questionable Treasures</div><h1>Collection</h1></div><span className="chip">{mine} of {items.length} found · {salvage} salvage</span></div>
    <nav className="cg-sets" aria-label="Collections">
      {sets.map(s => <button key={s.key} type="button" className={`cg-set${s.complete ? ' is-done' : ''}`} aria-pressed={set === s.key} onClick={() => setSet(s.key)}>
        <strong>{s.name}</strong><span className="cg-bar" aria-hidden="true"><i style={{ transform: `scaleX(${s.total ? s.owned / s.total : 0})` }} /></span>
        <small>{s.complete ? '★ Complete' : `${s.owned} of ${s.total}`}</small></button>)}
      <button type="button" className="cg-set" aria-pressed={set === 'all'} onClick={() => setSet('all')}><strong>Everything</strong><span className="cg-bar" aria-hidden="true"><i style={{ transform: `scaleX(${items.length ? mine / items.length : 0})` }} /></span><small>{mine} of {items.length}</small></button>
    </nav>
    <div className="cg-filter">
      <div role="group" aria-label="Show" className="cg-chips">{SHOW.map(([k, l]) => <button key={k} type="button" className="btn" aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>)}</div>
      <label>Rarity<select value={rarity} onChange={e => setRarity(e.target.value)}><option value="all">All</option>{RARITIES.map(r => <option key={r} value={r}>{RARITY[r].label}</option>)}</select></label>
    </div>
    {current && <p className="cg-tag">{current.tagline}{current.complete && current.owned < current.total ? ' Completed earlier. New finds are a bonus.' : ''}</p>}
    {list.length ? <div className="cg-grid">{list.map(i => { const r = RARITY[i.rarity as Rarity] ?? RARITY.common, has = i.quantity > 0
      return <button key={i.id} type="button" className={`cg-card st-${i.state} r-${i.rarity}`} style={{ ['--rc' as string]: r.color }} onClick={() => { setOpen(i.id); setMsg('') }} aria-label={`${has ? i.name : `Undiscovered ${i.slot ?? i.kind}`}, ${r.label}, ${LABEL[i.state]}`}>
        <span className="cg-art"><ContentArt item={i} size={112} silhouette={!has} />{i.quantity > 1 && <b className="cg-qty">×{i.quantity}</b>}{i.state === 'locked' && <b className="cg-lock" aria-hidden="true">?</b>}</span>
        <strong>{has ? i.name : '???'}</strong><span className="cg-foot"><RarityBadge rarity={i.rarity} /><small>{LABEL[i.state]}</small></span></button> })}</div>
      : <p className="notice">Nothing matches. Try another collection or filter.</p>}

    {upcoming.length > 0 && <section className="cg-soon" aria-labelledby="soon-h"><h2 id="soon-h">On the horizon</h2>
      {upcoming.map(u => <article key={u.key} className="cg-season" style={{ ['--acc' as string]: u.accent, ['--glow' as string]: u.glow }}>
        {u.image && <img src={u.image} alt="" loading="lazy" decoding="async" />}
        <div><h3>{u.name}</h3><p>{u.tagline}</p><p className="cg-opens">{u.opens ? `Opens ${day(u.opens)}` : 'Coming later'}</p>
          <ul aria-label="Mystery items">{u.kinds.map((k, n) => <li key={n} style={{ ['--rc' as string]: RARITY[k.rarity as Rarity]?.color }}><span aria-hidden="true">?</span><small>{k.kind === 'back' ? 'wings or cape' : k.kind}</small></li>)}</ul></div></article>)}</section>}
    <p className="dim">Collecting is optional and only for fun. It never changes XP or grades.</p>

    <Modal open={!!sel} onClose={() => setOpen(null)} title={sel ? isMine ? sel.name : 'Undiscovered' : 'Item'}>{sel && <div className="cg-detail">
      {preview && fitted && !solo ? <CharacterStage {...preview} size="min(90%, 320px)" pixels={320} label={`${sel.name} on your crawler`} />
        : <span className="cg-solo"><ContentArt item={sel} size={200} silhouette={!isMine} /></span>}
      <div className="stack"><div className="row"><RarityBadge rarity={sel.rarity} /><span className="chip">{LABEL[sel.state]}</span>{sel.quantity > 1 && <span className="chip">×{sel.quantity}</span>}</div>
        <p>{isMine ? sel.description : sel.state === 'locked' ? 'This one is earned another way: an event, an achievement or your teacher.' : 'Still a mystery. Find it in a Compensation Box, or craft it from salvage.'}</p>
        {isMine && solo && fitted && <p className="dim">On your character this shows as a small badge.</p>}
        {isMine && sel.state !== 'equipped' && <button type="button" className="btn primary" disabled={pending} onClick={() => act(() => equipAction(slotOf(sel) as string, sel.id), `${sel.name} is on.`)}>Equip</button>}
        {sel.state === 'equipped' && <button type="button" className="btn" disabled={pending} onClick={() => act(() => equipAction(slotOf(sel) as string, null), 'Taken off.')}>Unequip</button>}
        {!isMine && sel.cost !== null && <button type="button" className="btn primary" disabled={pending || salvage < sel.cost} onClick={() => act(() => craftAction(sel.id), 'Crafted! It is yours.')}>{salvage < sel.cost ? `Needs ${sel.cost} salvage (you have ${salvage})` : `Craft for ${sel.cost} salvage`}</button>}
        {msg && <p className="notice" role="status">{msg}</p>}</div></div>}</Modal>
  </div>
}
