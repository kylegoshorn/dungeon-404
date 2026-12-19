'use client'
import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import './reveal.css'
import { ContentArt, RarityBadge, type ContentLike } from '@/components/art'
import { LootCrate, type BoxLike } from '@/components/game-art'
import { HallAvatar } from '@/components/hall-avatar'
import { revealLine, revealPlan } from '@/lib/loot/reveal'
import { Confetti } from '@/components/announcer'
import { RARITY, RARITIES, type Rarity } from '@/lib/art/kit'
import { openBoxAction } from '@/app/actions/crawler'
import { loadPrefs, play, reducedMotion } from '@/lib/client/sfx'
import { nudge } from '@/lib/client/hall'

type Box = { id: string; box_id: string; source: string; name: string; data: Record<string, unknown> }
type Result = { item: ContentLike & { rarity: string; description?: string }; rarity: Rarity; duplicate: boolean; salvage: number; boxName: string; alreadyOpened: boolean }
const crateOf = (b: Box): BoxLike => ({ id: b.box_id, name: b.name, tier: Number(b.data.tier) || 1, color: String(b.data.color ?? ''), label: String(b.data.label ?? '') })
const wait = (ms: number, skip: { current: (() => void) | null }) => new Promise<void>(res => { skip.current = res; setTimeout(res, ms) })

export function LootRoom({ boxes, recent, odds }: { boxes: Box[]; recent: (ContentLike & { rarity: string; was_duplicate: boolean; salvage_gained: number; box: string })[]; odds: { id: string; name: string; description: string; data: { odds: Record<string, number> } }[] }) {
  const router = useRouter()
  const [stage, setStage] = useState<'idle' | 'opening' | 'signal' | 'reveal'>('idle')
  const [active, setActive] = useState<Box | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  // Not a transition: React holds back state updates made inside an async transition until it finishes,
  // which would hide the opening and signal stages. A plain busy flag keeps each stage visible as it happens.
  const [pending, setPending] = useState(false)
  const opening = useRef(false)
  const skip = useRef<(() => void) | null>(null)

  const open = async (box: Box) => {
    if (opening.current) return
    opening.current = true
    setPending(true)
    try { await run(box) } finally { opening.current = false; setPending(false) }
  }
  const run = async (box: Box) => {
    setError(''); setActive(box); setResult(null)
    const fast = reducedMotion()
    setStage('opening'); play('open')
    const [r] = await Promise.all([openBoxAction(box.id), wait(fast ? 0 : 1100, skip)])
    if (!r.ok) { setStage('idle'); setError(r.error); play('error'); return }
    const data = r.data as unknown as Result
    setResult(data)
    // A retried request returns the stored result without issuing another award or announcement.
    // Show it immediately, without replaying reveal audio or prompting H.A.L.L. again.
    if (data.alreadyOpened) { setStage('reveal'); router.refresh(); return }
    // The item is already decided. Rarer items get a short, skippable "signal" beat; nothing else is shown first.
    const plan = revealPlan(data.rarity)
    if (plan.signalMs && !fast) { setStage('signal'); play('sting'); await wait(plan.signalMs, skip) }
    setStage('reveal'); play(plan.sfx)
    nudge() // H.A.L.L. picks up the stored announcement right away (one voice, no duplicates)
    router.refresh()
  }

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
          <span aria-hidden="true"><LootCrate box={crateOf(b)} size={120} /></span>
          <span className="nm">{b.name}</span><span className="dim">{b.source}</span>
        </button>))}</div>}

      {stage !== 'idle' && active && (() => {
        const plan = result ? revealPlan(result.rarity) : null
        const r = result ? RARITY[result.rarity] : null
        return (
        <div className={`overlay rv-overlay${result && stage !== 'opening' ? ` r-${result.rarity}` : ''}`} role="dialog" aria-modal="true" aria-label={stage === 'reveal' && result ? `You received ${result.item.name}` : 'Opening box'}>
          {stage === 'reveal' && plan && plan.confetti > 0 && !reducedMotion() && !loadPrefs().quiet && <Confetti count={plan.confetti} />}
          {stage === 'opening' && <div className="reveal rv-opening">
            <div className="rv-stage"><LootCrate box={crateOf(active)} size={210} state="shaking" /></div>
            <p className="mono" style={{ color: 'var(--term)' }}>UNSEALING {active.name.toUpperCase()}…</p>
            <button className="btn sm ghost" onClick={() => skip.current?.()}>Skip animation</button>
          </div>}
          {stage === 'signal' && plan && <div className="reveal rv-signal" style={{ ['--rc' as string]: r!.color, ['--rg' as string]: r!.glow }}>
            <span className="rv-face"><span className="rv-pulse" aria-hidden="true" /><HallAvatar mood={plan.moodBefore} size={128} speaking decorative /></span>
            <p className="rv-signal-text" role="status">{plan.signalText}</p>
            <button className="btn sm ghost" onClick={() => skip.current?.()}>Skip</button>
          </div>}
          {stage === 'reveal' && result && plan && <div className="reveal rv-reveal" style={{ ['--rc' as string]: r!.color, ['--rg' as string]: r!.glow }}>
            <div className="rv-stage" aria-hidden="true">
              {plan.fx.rays && <span className="rv-rays" />}
              {plan.fx.flare && <span className="rv-flare" />}
              <span className="rv-crate"><LootCrate box={crateOf(active)} size={170} state="open" /></span>
              <span className={`rv-card${plan.fx.foil ? ' is-foil' : ''}`}><ContentArt item={result.item} size={140} />{plan.fx.sparkles && <i className="rv-sparkles" />}</span>
            </div>
            <RarityBadge rarity={result.rarity} />
            <h2 className="rv-name">{result.item.name}</h2>
            {result.item.description ? <p className="muted" style={{ margin: 0 }}>{result.item.description}</p> : null}
            <div className="rv-hall"><HallAvatar mood={plan.moodAfter} size={56} decorative /><p><span className="sr-only">H.A.L.L.: </span>{revealLine(result.rarity, result.item.id)}</p></div>
            {result.duplicate && <p className="notice">Duplicate! Converted into <strong>{result.salvage} salvage</strong> for crafting missing collectibles.</p>}
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn primary" autoFocus onClick={() => { setStage('idle'); setActive(null) }}>{boxes.length > 1 ? 'Next box' : 'Done'}</button>
              <Link className="btn" href="/crawler/inventory">Equip it</Link>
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
