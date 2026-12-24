'use client'
import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import './reveal.css'
import { ContentArt, RarityBadge, type ContentLike } from '@/components/art'
import type { BoxLike } from '@/components/game-art'
import { LootChest } from '@/components/loot-chest'
import { HallAvatar } from '@/components/hall-avatar'
import { revealLine, revealPlan } from '@/lib/loot/reveal'
import { Confetti } from '@/components/announcer'
import { RARITY, RARITIES, type Rarity } from '@/lib/art/kit'
import { openBoxAction } from '@/app/actions/crawler'
import { loadPrefs, play, reducedMotion } from '@/lib/client/sfx'
import { hold, nudge } from '@/lib/client/hall'
import { createSkip, openingFlow, type Answer, type Skip, type Stage } from '@/lib/loot/flow'

type Box = { id: string; box_id: string; source: string; name: string; data: Record<string, unknown> }
type Result = { item: ContentLike & { rarity: string; description?: string }; rarity: Rarity; duplicate: boolean; salvage: number; boxName: string; alreadyOpened: boolean }
const crateOf = (b: Box): BoxLike => ({ id: b.box_id, name: b.name, tier: Number(b.data.tier) || 1, color: String(b.data.color ?? ''), label: String(b.data.label ?? '') })
const LOST = 'The connection dropped. Your box is safe: open it again. It always holds the same item and is only counted once.'

export function LootRoom({ boxes, recent, odds, premium = false }: { premium?: boolean; boxes: Box[]; recent: (ContentLike & { rarity: string; was_duplicate: boolean; salvage_gained: number; box: string })[]; odds: { id: string; name: string; description: string; data: { odds: Record<string, number> } }[] }) {
  const router = useRouter()
  const [stage, setStage] = useState<'idle' | Stage>('idle')
  const [active, setActive] = useState<Box | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  // Not a transition: React holds back state updates made inside an async transition until it finishes,
  // which would hide the opening and signal stages. A plain busy flag keeps each stage visible as it happens.
  const [pending, setPending] = useState(false)
  const opening = useRef(false)
  const skip = useRef<Skip | null>(null)
  const [instant, setInstant] = useState(false) // skipped: the item appears without rays, confetti or movement
  const shownAt = useRef(0)
  // H.A.L.L. waits while a box is open, so an announcement never covers the item or its buttons.
  const busy = stage !== 'idle'
  useEffect(() => { hold('loot', busy); return () => hold('loot', false) }, [busy])

  const open = async (box: Box) => {
    if (opening.current) return
    opening.current = true
    setPending(true)
    try { await run(box) } finally { opening.current = false; setPending(false) }
  }
  const run = async (box: Box) => {
    const fast = reducedMotion(), s = createSkip()
    skip.current = s
    setError(''); setActive(box); setResult(null); setInstant(fast); play('open')
    // The item is already decided by the server. Rarer items get a short, skippable "signal" beat.
    const end = await openingFlow<Result>({
      request: () => openBoxAction(box.id) as unknown as Promise<Answer<Result>>,
      openMs: fast ? 0 : 1100, signalMs: d => fast ? 0 : revealPlan(d.rarity).signalMs, skip: s,
      show: (next, data) => {
        if (data) setResult(data)
        if (next === 'signal') play('sting')
        if (next === 'reveal') { shownAt.current = Date.now(); if (s.skipped) setInstant(true) }
        setStage(next)
      },
    })
    if (end.kind !== 'revealed') { setStage('idle'); setActive(null); setError(end.kind === 'lost' ? LOST : end.error); play('error'); router.refresh(); return }
    // A repeated request returns the stored result without another award or announcement: no sound, no new prompt.
    if (!end.data.alreadyOpened) { play(revealPlan(end.data.rarity).sfx); nudge() }
    router.refresh()
  }
  // Rapid taps on Skip must not land on the buttons that appear in the same place.
  const early = () => Date.now() - shownAt.current < 450
  const close = () => { if (early()) return; setStage('idle'); setActive(null) }

  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Corporate Loot Distribution</div><h1>Compensation Boxes</h1></div><span className="chip">{boxes.length} unopened</span></div>
      <section className="panel system-panel">
        <HallAvatar mood={boxes.length ? 'excited' : 'neutral'} size={96} decorative />
        <div><div className="headline">{boxes.length ? 'YOU HAVE UNCLAIMED COMPENSATION' : 'NO BOXES IN YOUR QUEUE'}</div><p className="body">{boxes.length ? 'Every box contains one cosmetic collectible. Boxes are earned in class — they cannot be bought, and they never affect grades. Duplicates become salvage you can use to craft any collectible you are missing.' : 'You earn a box every level, plus bonus boxes at milestones and keycards. Keep crawling.'}</p></div>
      </section>
      {error && <p className="notice err" role="alert">{error}</p>}
      {boxes.length > 0 && <div className="loot-grid">{boxes.map(b => (
        <button key={b.id} className="box-btn" onClick={() => open(b)} disabled={pending} aria-label={`Open ${b.name} from ${b.source}`}>
          <span aria-hidden="true"><LootChest premium={premium} box={crateOf(b)} size={120} /></span>
          <span className="nm">{b.name}</span><span className="dim">{b.source}</span>
        </button>))}</div>}

      {stage !== 'idle' && active && (() => {
        const plan = result ? revealPlan(result.rarity) : null
        const r = result ? RARITY[result.rarity] : null
        return (
        <div className={`overlay rv-overlay${premium ? ' rv-premium' : ''}${result && stage !== 'opening' ? ` r-${result.rarity}` : ''}${instant ? ' rv-instant' : ''}`} role="dialog" aria-modal="true" aria-label={stage === 'reveal' && result ? `You received ${result.item.name}` : 'Opening box'}>
          {stage === 'reveal' && plan && plan.confetti > 0 && !instant && !reducedMotion() && !loadPrefs().quiet && <Confetti count={plan.confetti} />}
          {stage === 'opening' && <div className="reveal rv-opening">
            <div className="rv-stage"><LootChest premium={premium} box={crateOf(active)} size={210} state="shaking" /></div>
            <p className="mono" style={{ color: 'var(--term)' }}>UNSEALING {active.name.toUpperCase()}…</p>
            <button type="button" className="btn rv-skip" onClick={() => skip.current?.skip()}>Skip animation</button>
          </div>}
          {stage === 'retrieving' && <div className="reveal rv-opening rv-still">
            <div className="rv-stage"><LootChest premium={premium} box={crateOf(active)} size={210} state="closed" /></div>
            <p className="mono" role="status" style={{ color: 'var(--term)' }}>GETTING YOUR ITEM…</p>
          </div>}
          {stage === 'signal' && plan && <div className="reveal rv-signal" style={{ ['--rc' as string]: r!.color, ['--rg' as string]: r!.glow }}>
            <span className="rv-face"><span className="rv-pulse" aria-hidden="true" /><HallAvatar mood={plan.moodBefore} size={128} speaking decorative /></span>
            <p className="rv-signal-text" role="status">{plan.signalText}</p>
            <button type="button" className="btn rv-skip" onClick={() => skip.current?.skip()}>Skip animation</button>
          </div>}
          {stage === 'reveal' && result && plan && <div className="reveal rv-reveal" style={{ ['--rc' as string]: r!.color, ['--rg' as string]: r!.glow }}>
            <div className="rv-stage" aria-hidden="true">
              {premium && <span className="rv-column" />}
              {plan.fx.rays && <span className="rv-rays" />}
              {plan.fx.flare && <span className="rv-flare" />}
              <span className="rv-crate"><LootChest premium={premium} box={crateOf(active)} size={170} state="open" /></span>
              <span className={`rv-card${plan.fx.foil ? ' is-foil' : ''}`}><ContentArt item={result.item} size={140} />{plan.fx.sparkles && <i className="rv-sparkles" />}</span>
            </div>
            <RarityBadge rarity={result.rarity} />
            <h2 className="rv-name">{result.item.name}</h2>
            {result.item.description ? <p className="muted" style={{ margin: 0 }}>{result.item.description}</p> : null}
            <div className="rv-hall"><HallAvatar mood={plan.moodAfter} size={56} decorative /><p><span className="sr-only">H.A.L.L.: </span>{revealLine(result.rarity, result.item.id)}</p></div>
            {result.duplicate && <p className="notice">Duplicate! Converted into <strong>{result.salvage} salvage</strong> for crafting missing collectibles.</p>}
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn primary" autoFocus onClick={close}>{boxes.length > 1 ? 'Next box' : 'Done'}</button>
              <Link className="btn" href="/crawler/inventory" onClick={e => { if (early()) e.preventDefault() }}>Equip it</Link>
            </div>
          </div>}
        </div>)
      })()}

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
