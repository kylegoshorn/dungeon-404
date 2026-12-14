'use client'
import { useEffect, useState } from 'react'
import { Icon } from './navigation/icon'
import { Modal } from './ui/dialog'
import { applyPrefs, loadPrefs, savePrefs, play, type Prefs } from '@/lib/client/sfx'

export function PrefsBoot() {
  useEffect(() => { applyPrefs(loadPrefs()) }, [])
  return null
}

export function PrefsMenu() {
  const [open, setOpen] = useState(false)
  return <><button className="btn sm ghost" aria-label="Sound and display settings" onClick={()=>setOpen(true)}><Icon name="settings"/></button><Modal open={open} onClose={()=>setOpen(false)} title="Sound and display settings"><PreferenceControls/></Modal></>
}
export function PreferenceControls() {
  const [p, setP] = useState<Prefs | null>(null)
  useEffect(() => { setP(loadPrefs()) }, [])
  if (!p) return null
  const set = (next: Partial<Prefs>) => { const v = { ...p, ...next }; setP(v); savePrefs(v); play('select') }
  return (
          <div className="stack">
            <button id="sound" className="btn sm" aria-pressed={p.muted} onClick={() => set({ muted: !p.muted })}>{p.muted ? 'Sound: muted' : 'Sound: on'}</button>
            <button className="btn sm" aria-pressed={p.voice} onClick={() => set({ voice: !p.voice })}>{p.voice ? 'System voice: on' : 'System voice: off'}</button>
            <button id="accessibility" className="btn sm" aria-pressed={p.motion === 'reduce'} onClick={() => set({ motion: p.motion === 'reduce' ? 'auto' : 'reduce' })}>{p.motion === 'reduce' ? 'Reduced motion: on' : 'Reduced motion: off'}</button>
            <button className="btn sm" aria-pressed={p.contrast === 'high'} onClick={() => set({ contrast: p.contrast === 'high' ? 'normal' : 'high' })}>High contrast: {p.contrast === 'high' ? 'on' : 'off'}</button>
            <button className="btn sm" aria-pressed={p.text === 'large'} onClick={() => set({ text: p.text === 'large' ? 'normal' : 'large' })}>Large text: {p.text === 'large' ? 'on' : 'off'}</button>
            <p className="dim" style={{ margin: 0 }}>Settings are saved on this device only.</p>
          </div>
  )
}
