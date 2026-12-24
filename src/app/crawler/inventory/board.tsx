'use client'
import { TabList } from '@/components/ui/tabs'
import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Avatar, ContentArt, RarityBadge, type ContentLike } from '@/components/art'
import { RARITY, RARITIES, type Rarity } from '@/lib/art/kit'
import { BORDERS, backdropFor } from '@/lib/art/customize'
import { CharacterStage } from '@/components/character-stage'
import type { PremiumFlags } from '@/lib/premium/flags'
import { LookPicker } from './looks'
import { equipAction, paletteAction } from '@/app/actions/crawler'
import { play } from '@/lib/client/sfx'

type It = ContentLike & { rarity: string; description: string; quantity: number; data: Record<string, unknown> }
const SLOTS: { key: string; label: string; match: (i: It) => boolean }[] = [
  { key: 'companion', label: 'Familiars', match: i => i.kind === 'companion' },
  { key: 'headwear', label: 'Headwear', match: i => i.kind === 'item' && i.slot === 'headwear' },
  { key: 'accessory', label: 'Accessories', match: i => i.kind === 'item' && i.slot === 'accessory' },
  { key: 'tool', label: 'Tools', match: i => i.kind === 'item' && i.slot === 'tool' },
  { key: 'artifact', label: 'Artifacts', match: i => i.kind === 'item' && i.slot === 'artifact' },
  { key: 'title', label: 'Titles', match: i => i.kind === 'title' },
  { key: 'frame', label: 'Collected frames', match: i => i.kind === 'frame' },
  { key: 'background', label: 'Portrait backdrops', match: i => i.kind === 'background' },
]

export function InventoryBoard({ items, colors, equipped: initial, palette: initialPalette, level, border: initialBorder, scene: initialScene, sceneWorn: initialSceneWorn, worldImage, raceArt, appearance, salvage, premium, aura: initialAura, platform: initialPlatform }: { premium: PremiumFlags; aura: string; platform: string; items: It[]; colors: It[]; equipped: Record<string, string>; palette: string; level: number; border: string; scene: string; sceneWorn: boolean; worldImage: string; raceArt: string | null; appearance?: string | null; salvage: number }) {
  const router = useRouter()
  const [slot, setSlot] = useState('companion')
  const [equipped, setEquipped] = useState(initial)
  const [palette, setPalette] = useState(initialPalette)
  const [border, setBorder] = useState(initialBorder)
  // What is behind the character: the chosen background, or a collected backdrop. The one chosen last is worn.
  const [scene, setScene] = useState(initialScene), [sceneWorn, setSceneWorn] = useState(initialSceneWorn)
  const [aura, setAura] = useState(initialAura), [platform, setPlatform] = useState(initialPlatform)
  const saved = useRef({ aura: initialAura, platform: initialPlatform, border: initialBorder, scene: initialScene, sceneWorn: initialSceneWorn })
  const backdrop = sceneWorn ? backdropFor(scene, worldImage) : null
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const byId = new Map(items.map(i => [i.id, i]))
  const current = SLOTS.find(s => s.key === slot)!
  const list = items.filter(current.match).sort((a, b) => RARITIES.indexOf(b.rarity as Rarity) - RARITIES.indexOf(a.rarity as Rarity) || a.name.localeCompare(b.name))
  const eq = (k: string) => byId.get(equipped[k])
  // A collected backdrop is only "equipped" while it is what the portrait shows.
  const isOn = (id: string) => equipped[slot] === id && !(slot === 'background' && sceneWorn)

  const doEquip = (id: string | null) => start(async () => {
    const r = await equipAction(slot, id)
    if (!r.ok) { setMsg(r.error); play('error'); return }
    setEquipped((r.data as { equipped: Record<string, string> }).equipped); setMsg(''); play('select'); router.refresh()
    if (slot === 'background' && id) { setSceneWorn(false); saved.current.sceneWorn = false }
  })
  const doPalette = (key: string) => start(async () => {
    const r = await paletteAction(key)
    if (!r.ok) { setMsg(r.error); return }
    setPalette(key); play('select'); router.refresh()
  })

  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Personal Storage Unit</div><h1>Inventory & Equipment</h1></div><div className="row">{premium.gallery && <Link className="btn sm" href="/crawler/collection">Collection gallery</Link>}<span className="chip">{items.length} collectibles · {salvage} salvage</span></div></div>
      <div className="select-stage">
        <aside id="equipment" className="panel preview">
          {premium.fitted ? <div className="spotlight stage-spot"><CharacterStage fitted size="min(100%, 340px)" pixels={340} raceArt={raceArt} appearance={appearance} palette={palette} border={BORDERS.find(b => b.key === border)?.color} backdrop={backdrop} frame={eq('frame')} background={eq('background')} headwear={eq('headwear')} accessory={eq('accessory')} tool={eq('tool')} artifact={eq('artifact')} companion={eq('companion')} aura={aura} platform={platform} label="Your crawler" /></div> : <div className="spotlight" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '.5rem' }}><Avatar size={180} raceArt={raceArt} appearance={appearance} palette={palette} border={BORDERS.find(b => b.key === border)?.color} backdrop={backdrop} frameArt={eq('frame')?.data?.art as string} backgroundArt={eq('background')?.data?.art as string} headwear={eq('headwear')} accessory={eq('accessory')} label="Your crawler" />{eq('companion') && <div style={{ width: 88, flex: '0 0 88px' }}><ContentArt item={eq('companion')!} size={88} /><div className="dim" style={{ fontSize: '.75rem', overflowWrap: 'anywhere' }}>Familiar: {eq('companion')!.name}</div></div>}</div>}
          <div className="mono" style={{ color: 'var(--gold)' }}>« {eq('title')?.name ?? 'No title equipped'} »</div>
          <LookPicker kind="border" level={level} current={border} onPreview={k => setBorder(k ?? saved.current.border)} onSaved={k => { saved.current.border = k }} />
          <LookPicker kind="scene" level={level} current={initialScene} worn={sceneWorn} worldImage={worldImage} onPreview={k => { setScene(k ?? saved.current.scene); setSceneWorn(k ? true : saved.current.sceneWorn) }} onSaved={k => { saved.current.scene = k; saved.current.sceneWorn = true }} />
          {premium.fitted && premium.auras && <LookPicker kind="aura" level={level} current={initialAura} onPreview={k => setAura(k ?? saved.current.aura)} onSaved={k => { saved.current.aura = k }} />}
          {premium.fitted && premium.platforms && <LookPicker kind="platform" level={level} current={initialPlatform} onPreview={k => setPlatform(k ?? saved.current.platform)} onSaved={k => { saved.current.platform = k }} />}
          <details className="look-more"><summary>Uniform accent color</summary><fieldset><legend className="sr-only">Uniform accent color</legend>
            <div className="row" style={{ gap: '.35rem', justifyContent: 'center' }}>{colors.map(c => (
              <button key={c.id} className="btn xs" aria-pressed={palette === c.data.key} aria-label={c.name} title={c.name} disabled={pending} onClick={() => doPalette(String(c.data.key))} style={{ background: String(c.data.hex), width: 36, height: 36, borderRadius: '50%', border: palette === c.data.key ? '3px solid #fff' : '2px solid #000' }} />))}</div>
          </fieldset></details>
          {msg && <p className="notice err" role="alert">{msg}</p>}
        </aside>
        <section className="panel">
          <TabList label="Equipment slots">{SLOTS.map(s => <button key={s.key} role="tab" tabIndex={slot === s.key ? 0 : -1} aria-selected={slot === s.key} className="btn sm" onClick={() => setSlot(s.key)}>{s.label} ({items.filter(s.match).length})</button>)}</TabList>
          <div className="row" style={{ marginBottom: '.6rem' }}><span className="muted">Equipped: <strong>{slot === 'background' && sceneWorn ? 'your crawler background is showing' : eq(slot)?.name ?? 'nothing'}</strong></span><span className="spacer" />{equipped[slot] && !(slot === 'background' && sceneWorn) && <button className="btn sm ghost" disabled={pending} onClick={() => doEquip(null)}>Unequip</button>}</div>
          {list.length ? <div className="card-grid">{list.map(i => {
            const r = RARITY[i.rarity as Rarity] ?? RARITY.common
            return (
              <button key={i.id} className={`ccard ${isOn(i.id) ? 'selected' : ''}`} style={{ ['--rc' as string]: r.color, ['--rg' as string]: r.glow }} disabled={pending} onClick={() => doEquip(i.id)} aria-pressed={isOn(i.id)} aria-label={`${i.name}, ${isOn(i.id) ? 'equipped' : 'equip'}`}>
                {isOn(i.id) && <span className="flag">EQUIPPED</span>}
                <ContentArt item={i} size={72} />
                <span className="nm">{i.name}</span><RarityBadge rarity={i.rarity} />
                <span className="sub">{i.description}</span>
                {i.quantity > 1 && <span className="sub mono">×{i.quantity}</span>}
              </button>)
          })}</div> : <p className="muted">Nothing in this category yet. Open Compensation Boxes or craft from the Codex.</p>}
          <p className="dim" style={{ marginTop: '.8rem' }}>All equipment is cosmetic. Effects are fictional and purely for fun.</p>
        </section>
      </div>
    </div>
  )
}
