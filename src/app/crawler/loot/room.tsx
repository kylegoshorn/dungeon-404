'use client'
import { useState, useTransition, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ContentArt, RarityBadge, SystemFace, type ContentLike } from '@/components/art'
import { LootCrate } from '@/components/game-art'
import { Confetti } from '@/components/announcer'
import { RARITY, RARITIES, type Rarity } from '@/lib/art/kit'
import { openBoxAction } from '@/app/actions/crawler'
import { play, reducedMotion } from '@/lib/client/sfx'
import { nudge } from '@/lib/client/hall'

type Box = { id: string; box_id: string; source: string; name: string; data: Record<string, unknown> }
type Result = { item: ContentLike & { rarity: string; description?: string }; rarity: Rarity; duplicate: boolean; salvage: number; boxName: string }
const QUIPS: Record<string, string> = {
  common: 'A common find. Commonly delightful.', uncommon: 'Uncommon! The Loot Distribution team raised one eyebrow.', rare: 'RARE. Blue glow detected. Please remain calm.',
  epic: 'EPIC. The corporation is reviewing its generosity policy.', legendary: 'LEGENDARY. Someone in accounting just fainted.', mythic: 'MYTHIC. Statistically improbable. Emotionally incredible.',
}

export function LootRoom({ boxes, recent, odds }: { boxes: Box[]; recent: (ContentLike & { rarity: string; was_duplicate: boolean; salvage_gained: number; box: string })[]; odds: { id: string; name: string; description: string; data: { odds: Record<string, number> } }[] }) {
  const router = useRouter()
  const [stage, setStage] = useState<'idle' | 'opening' | 'reveal'>('idle')
  const [active, setActive] = useState<Box | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const skip = useRef<(() => void) | null>(null)

  const open = (box: Box) => start(async () => {
    setError(''); setActive(box); setResult(null)
    const fast = reducedMotion()
    setStage('opening'); play('open')
    const [r] = await Promise.all([openBoxAction(box.id), new Promise<void>(res => { skip.current = res; setTimeout(res, fast ? 0 : 1100) })])
    if (!r.ok) { setStage('idle'); setError(r.error); play('error'); return }
    const data = r.data as unknown as Result
    setResult(data); setStage('reveal'); play('reveal')
    nudge() // H.A.L.L. picks up the stored announcement right away (one voice, no duplicates)
    router.refresh()
  })

  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Corporate Loot Distribution</div><h1>Compensation Boxes</h1></div><span className="chip">{boxes.length} unopened</span></div>
      <section className="panel system-panel">
        <SystemFace expression={boxes.length ? 'excited' : 'sleepy'} size={100} />
        <div><div className="headline">{boxes.length ? 'YOU HAVE UNCLAIMED COMPENSATION' : 'NO BOXES IN YOUR QUEUE'}</div><p className="body">{boxes.length ? 'Every box contains one cosmetic collectible. Boxes are earned in class — they cannot be bought, and they never affect grades. Duplicates become salvage you can use to craft any collectible you are missing.' : 'You earn a box every level, plus bonus boxes at milestones and keycards. Keep crawling.'}</p></div>
      </section>
      {error && <p className="notice err" role="alert">{error}</p>}
      {boxes.length > 0 && <div className="loot-grid">{boxes.map(b => (
        <button key={b.id} className="box-btn" onClick={() => open(b)} disabled={pending} aria-label={`Open ${b.name} from ${b.source}`}>
          <span aria-hidden="true"><LootCrate box={{ id: b.box_id, name: b.name, tier: Number(b.data.tier) || 1, color: String(b.data.color ?? ''), label: String(b.data.label ?? '') }} size={120} /></span>
          <span className="nm">{b.name}</span><span className="dim">{b.source}</span>
        </button>))}</div>}

      {stage !== 'idle' && active && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Opening box">
          {stage === 'reveal' && result && ['epic', 'legendary', 'mythic'].includes(result.rarity) && !reducedMotion() && <Confetti count={80} />}
          <div className="reveal" style={{ ['--rg' as string]: result ? RARITY[result.rarity].glow : '#fff' }}>
            {stage === 'opening' && <>
              <div className="burst"><span className="shake"><LootCrate box={{ id: active.box_id, name: active.name, tier: Number(active.data.tier) || 1, color: String(active.data.color ?? ''), label: String(active.data.label ?? '') }} size={210} state="shaking" /></span></div>
              <p className="mono" style={{ color: 'var(--term)' }}>UNSEALING {active.name.toUpperCase()}…</p>
              <button className="btn sm ghost" onClick={() => skip.current?.()}>Skip animation</button>
            </>}
            {stage === 'reveal' && result && <>
              <div className="burst"><span className="pop"><span className="tile" style={{ ['--rc' as string]: RARITY[result.rarity].color, ['--rg' as string]: RARITY[result.rarity].glow, padding: 18 }}><ContentArt item={result.item} size={150} /></span></span></div>
              <RarityBadge rarity={result.rarity} />
              <h2 style={{ margin: 0 }}>{result.item.name}</h2>
              <p className="muted" style={{ margin: 0 }}>{result.item.description}</p>
              <p className="mono" style={{ color: 'var(--term)' }}>{QUIPS[result.rarity]}</p>
              {result.duplicate && <p className="notice">Duplicate! Converted into <strong>{result.salvage} salvage</strong> for crafting missing collectibles.</p>}
              <div className="row" style={{ justifyContent: 'center' }}>
                <button className="btn primary" autoFocus onClick={() => { setStage('idle'); setActive(null) }}>{boxes.length > 1 ? 'Next box' : 'Done'}</button>
                <Link className="btn" href="/crawler/inventory">Equip it</Link>
              </div>
            </>}
          </div>
        </div>
      )}

      <section className="panel"><div className="panel-title"><h2>Recently Unboxed</h2></div>
        {recent.length ? <div className="card-grid">{recent.map((r, i) => <div key={i} className="ccard" style={{ ['--rc' as string]: RARITY[r.rarity as Rarity]?.color, cursor: 'default' }}><ContentArt item={r} size={64} /><span className="nm">{r.name}</span><RarityBadge rarity={r.rarity} />{r.was_duplicate && <span className="sub">Duplicate · +{r.salvage_gained} salvage</span>}</div>)}</div> : <p className="muted">Nothing yet.</p>}
      </section>
      <details className="panel"><summary className="btn sm ghost">Published drop rates (full transparency)</summary>
        <div className="table-wrap" style={{ marginTop: '.6rem' }}><table><thead><tr><th>Box</th>{RARITIES.map(r => <th key={r}>{RARITY[r].label}</th>)}</tr></thead><tbody>{odds.map(o => <tr key={o.id}><td>{o.name}</td>{RARITIES.map(r => <td key={r} className="mono">{o.data.odds[r] ? `${o.data.odds[r]}%` : '—'}</td>)}</tr>)}</tbody></table></div>
        <p className="dim">Within a rarity, undiscovered collectibles are favored. Duplicates become salvage, and any loot collectible can be crafted from salvage in the Codex — so every collectible is reachable without luck. No box can be purchased.</p>
      </details>
    </div>
  )
}
