'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BORDERS, SCENES, LOOKS, type LookKind, type SceneLook, type BorderLook } from '@/lib/art/customize'
import { chooseLookAction } from '@/app/actions/crawler'
import { play } from '@/lib/client/sfx'
import './looks.css'

const TITLE: Record<LookKind, string> = { border: 'Portrait border', scene: 'Crawler background' }
/** Level-unlocked looks. Tap an unlocked one to wear it; locked ones say when they open. */
export function LookPicker({ kind, level, current, onPreview }: { kind: LookKind; level: number; current: string; onPreview?: (key: string) => void }) {
  const router = useRouter(), [chosen, setChosen] = useState(current), [msg, setMsg] = useState(''), [pending, start] = useTransition()
  const list: readonly (BorderLook | SceneLook)[] = kind === 'border' ? BORDERS : SCENES
  const pick = (key: string) => { if (pending || key === chosen) return
    const before = chosen; setChosen(key); onPreview?.(key); setMsg('')
    start(async () => { const r = await chooseLookAction(kind, key)
      if (!r.ok) { setChosen(before); onPreview?.(before); setMsg(r.error); play('error'); return }
      play('select'); router.refresh() }) }
  return <fieldset className="looks"><legend>{TITLE[kind]}</legend>
    <div className="looks-grid">{list.map(l => { const locked = level < l.level && chosen !== l.key, image = 'image' in l ? l.image : null
      return <button key={l.key} type="button" className={`look look-${kind} scene-${l.key}`} aria-pressed={chosen === l.key} disabled={locked || pending} onClick={() => pick(l.key)}
        style={'color' in l ? { ['--look' as string]: l.color } : undefined}>
        <span className="look-art" aria-hidden="true" style={image ? { backgroundImage: `url(${image})` } : undefined} />
        <span className="look-name">{l.name}</span><small>{chosen === l.key ? 'Wearing' : locked ? `Level ${l.level}` : 'Unlocked'}</small></button> })}</div>
    {msg && <p className="notice err" role="alert">{msg}</p>}
    <p className="sr-only" role="status">{pending ? 'Saving' : `${LOOKS[kind].find(l => l.key === chosen)?.name} is on`}</p></fieldset>
}
