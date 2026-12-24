'use client'
// The character preview gallery: any race, any look, any mix of pieces, always beside the original. For teachers and for the
// local Artwork Production Center only. It shows pictures; it cannot give, equip or save anything.
import { useState } from 'react'
import { CharacterStage } from './character-stage'
import { RACES } from '@/lib/content/races'
import { compatOf } from '@/lib/art/production/compat'
import { LABELS, labelFor, withStaged, type Label, type PreviewItem } from '@/lib/art/production/preview'
import { paintedArt } from '@/lib/art/painted'
import { AURAS, PLATFORMS } from '@/lib/art/stage/effects'
import type { EquippedArt } from '@/lib/art/stage/equipped'
import { backdropFor, type Backdrop } from '@/lib/art/customize'
import type { ContentLike } from './art'
import './preview-room.css'

const SLOTS = [['headwear', 'Hat or helmet'], ['accessory', 'Cape, wings or accessory'], ['tool', 'Tool'], ['artifact', 'Artifact'], ['companion', 'Companion'], ['frame', 'Frame'], ['background', 'Background']] as const
type SlotName = (typeof SLOTS)[number][0]
const KIND = { headwear: 'headwear', back: 'accessory', companion: 'companion', artifact: 'artifact', tool: 'tool', frame: 'frame' } as const
export type PreviewSeason = { key: string; name: string; image: string | null; concepts: readonly { name: string; art: string; kind: string; rarity: string }[] }
const slotOf = (i: PreviewItem) => i.kind === 'item' ? i.slot : i.kind
const HELMET = 'item-viking-helmet-of-indoor-voice', PILOTS = [['human', 'Human'], ['robot', 'Robot'], ['raccoonfolk', 'Raccoonfolk'], ['slime', 'Slime']] as const
const STAGES = ['adventurer', 'vanguard', 'champion', 'ascended']
const concepts = (s?: PreviewSeason): PreviewItem[] => (s?.concepts ?? []).flatMap(c => c.kind in KIND ? [{ id: c.art, kind: c.kind === 'frame' || c.kind === 'companion' ? c.kind : 'item', slot: KIND[c.kind as keyof typeof KIND], name: c.name, rarity: c.rarity, data: {}, concept: true }] : [])

export function PreviewRoom({ items, seasons, queued, staged }: { items: readonly PreviewItem[]; seasons: readonly PreviewSeason[]; /** Fitted paintings on the list to be made: <portrait>__<item>. */ queued: readonly string[]; /** Checked paintings that are not in the game yet. */ staged?: EquippedArt }) {
  const [race, setRace] = useState('robot'), [look, setLook] = useState<'boy' | 'girl'>('boy'), [stage, setStage] = useState(''), [season, setSeason] = useState('')
  const [wear, setWear] = useState<Partial<Record<SlotName, string>>>({}), [aura, setAura] = useState('none'), [platform, setPlatform] = useState(PLATFORMS[1].key)
  const tried = seasons.find(s => s.key === season), planned = concepts(tried), all = [...items, ...planned]
  const own = race === 'slime' && look === 'boy' && stage ? `race-slime-boy-${stage}` : null, id = own ?? `${race === 'crawler-recruit' ? race : 'race-' + race}-${look}`, fit = compatOf(id)
  const worn = SLOTS.flatMap(([slot, label]) => { const i = all.find(x => x.id === wear[slot] && slotOf(x) === slot); return i ? [{ slot, label, item: i }] : [] })
  const step = (n: number) => { const k = RACES.findIndex(r => r.id === 'race-' + race); setStage(''); setRace(RACES[(k + n + RACES.length) % RACES.length].id.slice(5)) }
  const plan = (key: string) => { setSeason(key); setWear(Object.fromEntries(concepts(seasons.find(s => s.key === key)).map(c => [slotOf(c), c.id]))) }
  const backdrop: Backdrop | null = tried?.image ? { key: tried.key, image: tried.image } : wear.background ? null : backdropFor('server-room', null)
  const tag = (slot: string, i: PreviewItem): Label => labelFor(i, slot, id, { queued, staged, painted: x => !!paintedArt(x) })
  const base = { raceArt: race === 'crawler-recruit' ? null : race, appearance: look, portrait: own ? `/art/crawl/${own}.webp` : undefined, border: '#ffc933', backdrop, size: 'min(100%, 340px)', pixels: 340 }
  const gear = Object.fromEntries(worn.map(w => [w.slot, w.item as ContentLike]))
  return <div className="pvr">
    <div className="pvr-pair">
      <figure><CharacterStage {...base} label="Original character" /><figcaption><b>Original</b><span className="pvr-tag is-approved">{LABELS.approved}</span></figcaption></figure>
      <figure className="pvr-worn"><CharacterStage key={id} {...base} label="With equipment" aura={aura} platform={platform} equipped={withStaged(staged)} {...gear} />
        <figcaption><b>With equipment</b>{!worn.length && <span className="dim">Nothing chosen</span>}</figcaption>
        <ul className="pvr-list">{worn.map(w => <li key={w.slot}>{w.item.name} <span className={`pvr-tag is-${tag(w.slot, w.item)}`}>{LABELS[tag(w.slot, w.item)]}</span></li>)}</ul></figure>
    </div>
    <div className="pvr-tools">
      <fieldset><legend>Character</legend><div className="row"><button type="button" className="btn" aria-label="Previous race" onClick={() => step(-1)}>‹</button>
        <select aria-label="Race" value={race} onChange={e => { setRace(e.target.value); setStage('') }}>{RACES.map(r => <option key={r.id} value={r.id.slice(5)}>{r.name}</option>)}<option value="crawler-recruit">Recruit (no race yet)</option></select>
        <button type="button" className="btn" aria-label="Next race" onClick={() => step(1)}>›</button>
        {(['boy', 'girl'] as const).map(l => <button key={l} type="button" className="btn" aria-pressed={look === l} onClick={() => { setLook(l); setStage('') }}>{l === 'boy' ? 'Boy' : 'Girl'}</button>)}
        {race === 'slime' && look === 'boy' && <select aria-label="Evolution stage" value={stage} onChange={e => setStage(e.target.value)}><option value="">First picture</option>{STAGES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select>}</div>
        {fit && <p className="dim">Hats: {fit.fit.headwear === 'badge' ? 'badge only' : 'can be painted'} · Capes and wings: {fit.fit.back === 'badge' ? 'badge only' : 'can be painted'}. {fit.note}</p>}</fieldset>
      <fieldset><legend>Helmet pilot</legend><div className="row">{PILOTS.map(([r, name]) => <button key={r} type="button" className="btn" aria-pressed={race === r && look === 'boy' && !stage && wear.headwear === HELMET} onClick={() => { setRace(r); setLook('boy'); setStage(''); setWear(w => ({ ...w, headwear: HELMET })) }}>{name}</button>)}</div></fieldset>
      <fieldset><legend>Equipment</legend><div className="pvr-slots">{SLOTS.map(([slot, label]) => { const live = items.filter(i => slotOf(i) === slot), next = planned.filter(i => slotOf(i) === slot)
        return <label key={slot}>{label}<select value={wear[slot] ?? ''} onChange={e => { setWear(w => ({ ...w, [slot]: e.target.value || undefined })); if (slot === 'background') setSeason('') }}><option value="">None</option><optgroup label="In the game">{live.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>{!!next.length && <optgroup label="Concept preview">{next.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>}</select></label> })}
        {([['Aura', AURAS, aura, setAura], ['Platform', PLATFORMS, platform, setPlatform]] as const).map(([label, list, value, set]) => <label key={label}>{label}<select value={value} onChange={e => set(e.target.value)}>{list.map(l => <option key={l.key} value={l.key}>{l.name}</option>)}</select></label>)}</div>
        <button type="button" className="btn" onClick={() => { setWear({}); setSeason(''); setAura('none') }}>Take everything off</button></fieldset>
      <fieldset><legend>Look at a planned expansion</legend><div className="row">{[{ key: '', name: 'Nothing' }, ...seasons].map(s => <button key={s.key} type="button" className="btn" aria-pressed={season === s.key} onClick={() => plan(s.key)}>{s.name}</button>)}</div></fieldset>
      <p className="dim">These are pictures only. Nothing is given to a student, equipped or saved.</p>
    </div>
  </div>
}
