'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LOOKS, type LookKind, type SceneLook, type BorderLook } from '@/lib/art/customize'
import { sized } from '@/lib/art/sizes'
import type { Effect } from '@/lib/art/stage/effects'
import { chooseLookAction } from '@/app/actions/crawler'
import { play } from '@/lib/client/sfx'
import './looks.css'

const TITLE: Record<LookKind, string> = { border: 'Portrait border', scene: 'Crawler background', aura: 'Aura', platform: 'Platform' }
/** Level-unlocked looks. Tap an unlocked one to wear it; locked ones say when they open. */
export function LookPicker({ kind, level, current, worn = true, worldImage, onPreview, onSaved }: { kind: LookKind; level: number; current: string; /** false: a collected backdrop is worn instead, so no option is "Wearing" and every one can be tapped. */ worn?: boolean; worldImage?: string; onPreview: (key: string | null) => void; onSaved?: (key: string) => void }) {
  const router = useRouter(), [chosen, setChosen] = useState(current), [msg, setMsg] = useState(''), [pending, start] = useTransition()
  const list: readonly (BorderLook | SceneLook | Effect)[] = LOOKS[kind]
  const pick = (key: string) => { if (pending || (worn && key === chosen)) return
    const before = chosen; setChosen(key); onPreview(key); setMsg('')
    start(async () => { const r = await chooseLookAction(kind, key).catch(() => ({ ok: false as const, error: 'The connection dropped. Please try again.' }))
      if (!r.ok) { setChosen(before); onPreview(null); setMsg(r.error); play('error'); return }
      onSaved?.(key); play('select'); router.refresh() }) }
  return <fieldset className="looks"><legend>{TITLE[kind]}</legend>
    <div className="looks-grid">{list.map(l => { const locked = level < l.level && chosen !== l.key, image = 'image' in l ? ('card' in l ? l.card : undefined) ?? l.image ?? (l.key === 'world' ? worldImage ?? null : null) : null, on = worn && chosen === l.key
      return <button key={l.key} type="button" className={`look look-${kind} scene-${l.key}`} aria-pressed={on} disabled={locked || pending} onClick={() => pick(l.key)}
        style={'color' in l ? { ['--look' as string]: l.color } : undefined}>
        <span className="look-art" aria-hidden="true" style={image ? { backgroundImage: `url(${sized(image, 120)})` } : undefined} />
        <span className="look-name">{l.name}</span><small>{on ? 'Wearing' : locked ? `Level ${l.level}` : 'Unlocked'}</small></button> })}</div>
    {msg && <p className="notice err" role="alert">{msg}</p>}
    <p className="sr-only" role="status">{pending ? 'Saving' : worn ? `${LOOKS[kind].find(l => l.key === chosen)?.name} is on` : ''}</p></fieldset>
}
