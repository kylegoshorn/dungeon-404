'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveConfigAction } from '@/app/actions/teacher'
import { CharacterStage } from '@/components/character-stage'
import { PREMIUM_KEYS, PREMIUM_LABEL, type PremiumFlags } from '@/lib/premium/flags'
import type { Expansion, SeasonState, SeasonStatus } from '@/lib/collections/seasonal'
import { AURAS, PLATFORMS } from '@/lib/art/stage/effects'
import { backdropFor } from '@/lib/art/customize'
import './collections.css'

type Season = Expansion & { state: SeasonState; now: SeasonStatus; ready: number; image: string | null }
const NOW: Record<SeasonStatus, string> = { hidden: 'Hidden from students', preview: 'Students see a mystery preview', released: 'Open to students' }

export function CollectionControls({ isAdmin, premium, enabled, artwork, seasons }: { isAdmin: boolean; premium: PremiumFlags; enabled: boolean; artwork: boolean; seasons: Season[] }) {
  const router = useRouter(), [pending, start] = useTransition(), [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [aura, setAura] = useState(AURAS[1].key), [platform, setPlatform] = useState(PLATFORMS[1].key)
  const save = (patch: Record<string, unknown>, done: string) => start(async () => { const r = await saveConfigAction(patch); setMsg(r.ok ? { t: done } : { t: r.error, err: true }); router.refresh() })
  const off = !isAdmin || pending
  return <div className="stack tc">
    {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
    {!isAdmin && <p className="notice">Only an administrator can change these.</p>}
    {!enabled && <p className="notice">The premium look is off for this whole deployment (NEXT_PUBLIC_PREMIUM=off). The switches below have no effect until it is on.</p>}
    <section className="panel stack"><div className="panel-title"><h2>Premium look</h2><span className="dim">Painted artwork: {artwork ? 'on' : 'off'}</span></div>
      <ul className="tc-flags">{PREMIUM_KEYS.map(k => <li key={k}><span><strong>{PREMIUM_LABEL[k].name}</strong><small>{PREMIUM_LABEL[k].help}</small></span>
        <button type="button" className="btn" role="switch" aria-checked={premium[k]} aria-label={PREMIUM_LABEL[k].name} disabled={off} onClick={() => save({ premium: { [k]: !premium[k] } }, `${PREMIUM_LABEL[k].name}: ${premium[k] ? 'off' : 'on'}`)}>{premium[k] ? 'On' : 'Off'}</button></li>)}</ul></section>
    <section className="panel stack"><div className="panel-title"><h2>Aura and platform preview</h2><span className="dim">Only you see this</span></div>
      <div className="tc-preview"><CharacterStage fitted size="min(100%, 340px)" pixels={340} raceArt="robot" appearance="boy" border="#ffc933" backdrop={backdropFor('server-room', null)} aura={aura} platform={platform} label="Sample character" />
        <div className="stack">{([['Aura', AURAS, aura, setAura], ['Platform', PLATFORMS, platform, setPlatform]] as const).map(([label, list, value, set]) => <fieldset key={label}><legend>{label}</legend><div className="row">{list.map(l => <button key={l.key} type="button" className="btn" aria-pressed={value === l.key} onClick={() => set(l.key)}>{l.name}{l.level > 1 && <small> · level {l.level}</small>}</button>)}</div></fieldset>)}</div></div></section>
    <section className="panel stack"><div className="panel-title"><h2>Themed expansions</h2><span className="dim">Plans for later quarters</span></div>
      <p className="muted" style={{ margin: 0 }}>Nothing here is in the loot pool. An expansion can open only after its items are finished and published. A date holds it back until that school day.</p>
      {seasons.map(s => <SeasonRow key={s.key + s.state.status + s.state.releaseOn} s={s} off={off} save={save} />)}</section>
  </div>
}

function SeasonRow({ s, off, save }: { s: Season; off: boolean; save: (p: Record<string, unknown>, done: string) => void }) {
  const [status, setStatus] = useState(s.state.status), [date, setDate] = useState(s.state.releaseOn ?? '')
  return <article className="tc-season" style={{ ['--acc' as string]: s.accent, ['--glow' as string]: s.glow }}>
    {s.image && <img src={s.image} alt="" loading="lazy" decoding="async" />}
    <div><h3>{s.number}. {s.name}</h3><p>{s.tagline}</p><p className="tc-now">{NOW[s.now]} · {s.ready ? `${s.ready} items published` : 'no items published yet'}</p>
      <details><summary>Planned items ({s.concepts.length})</summary><ul>{s.concepts.map(c => <li key={c.name}><strong>{c.name}</strong> <small>{c.kind === 'back' ? 'wings or cape' : c.kind}, {c.rarity}</small></li>)}</ul></details>
      <div className="row"><label>Status<select value={status} disabled={off} onChange={e => setStatus(e.target.value as SeasonStatus)}><option value="hidden">Hidden</option><option value="preview">Preview only</option><option value="released" disabled={!s.ready}>{s.ready ? 'Released' : 'Released (needs published items)'}</option></select></label>
        <label>Release date (optional)<input type="date" value={date} disabled={off} onChange={e => setDate(e.target.value)} /></label>
        <button type="button" className="btn primary" disabled={off || (status === s.state.status && date === (s.state.releaseOn ?? ''))} onClick={() => save({ collections: { [s.key]: { status, releaseOn: date || null } } }, `${s.name} saved`)}>Save</button></div></div></article>
}
