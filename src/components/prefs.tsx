'use client'
import { useEffect, useState } from 'react'
import { Icon } from './navigation/icon'
import { Modal } from './ui/dialog'
import { applyPrefs, loadPrefs, savePrefs, play, type Prefs } from '@/lib/client/sfx'
import * as hall from '@/lib/client/hall'
import { buildSegment } from '@/lib/hall/script'

export function PrefsBoot() {
  useEffect(() => { applyPrefs(loadPrefs()) }, [])
  return null
}

export function PrefsMenu() {
  const [open, setOpen] = useState(false)
  return <><button className="btn sm ghost" aria-label="Sound and display settings" onClick={()=>setOpen(true)}><Icon name="settings"/></button><Modal open={open} onClose={()=>setOpen(false)} title="Sound and display settings"><PreferenceControls/></Modal></>
}
function usePrefState() {
  const [p, setP] = useState<Prefs | null>(null)
  useEffect(() => {
    setP(loadPrefs())
    const on = (e: Event) => setP((e as CustomEvent<Prefs>).detail)
    window.addEventListener('d404-prefs', on)
    return () => window.removeEventListener('d404-prefs', on)
  }, [])
  const set = (next: Partial<Prefs>, sound = true) => { if (!p) return; const v = { ...p, ...next }; setP(v); savePrefs(v); if (sound) play('select') }
  return [p, set] as const
}

const TEST_LINE = { id: 'voice-test', kind: 'idle', headline: 'VOICE CHECK', body: 'Testing, testing. This is H.A.L.L. Monitor. If you can hear me, the Department of Audio owes me five dollars.', expression: 'smug' }

/** Sound controls: master mute, H.A.L.L.'s voice and the sound effects each with their own switch and volume, and subtitles. */
export function AudioControls({ test = false }: { test?: boolean }) {
  const [p, set] = usePrefState()
  if (!p) return null
  const pct = (n: number) => `${Math.round(n * 100)}%`
  return (
    <div className="stack audio-controls">
      <button id="sound" className="btn sm" aria-pressed={p.muted} onClick={() => { set({ muted: !p.muted }); if (!p.muted) hall.hush() }}>{p.muted ? 'All sound: muted' : 'All sound: on'}</button>
      <button className="btn sm" aria-pressed={p.quiet} aria-describedby="quiet-hint" onClick={() => { set({ quiet: !p.quiet }); if (!p.quiet) hall.hush() }}>{p.quiet ? 'Quiet mode: on' : 'Quiet mode: off'}</button>
      <p id="quiet-hint" className="dim" style={{ margin: 0 }}>Quiet mode: no voice, no sound effects, no confetti or suspense. Announcements still appear briefly on screen and stay in Recent announcements.</p>
      <fieldset className="audio-group" disabled={p.muted || p.quiet}>
        <legend>H.A.L.L. voice</legend>
        <button className="btn sm" aria-pressed={p.voice} onClick={() => { set({ voice: !p.voice }); if (p.voice) hall.hush(); else hall.unlock() }}>{p.voice ? 'Voice: on' : 'Voice: off'}</button>
        <label className="range-row">Voice volume <input type="range" min={0} max={100} step={5} value={Math.round(p.voiceVolume * 100)} aria-valuetext={pct(p.voiceVolume)} onChange={e => set({ voiceVolume: Number(e.target.value) / 100 }, false)} /><span className="mono dim">{pct(p.voiceVolume)}</span></label>
      </fieldset>
      <fieldset className="audio-group" disabled={p.muted || p.quiet}>
        <legend>Sound effects</legend>
        <button className="btn sm" aria-pressed={p.sfx} onClick={() => set({ sfx: !p.sfx })}>{p.sfx ? 'Effects: on' : 'Effects: off'}</button>
        <label className="range-row">Effects volume <input type="range" min={0} max={100} step={5} value={Math.round(p.sfxVolume * 100)} aria-valuetext={pct(p.sfxVolume)} onChange={e => set({ sfxVolume: Number(e.target.value) / 100 }, false)} onPointerUp={() => play('select')} onKeyUp={() => play('select')} /><span className="mono dim">{pct(p.sfxVolume)}</span></label>
      </fieldset>
      <button className="btn sm" aria-pressed={p.subtitles} onClick={() => set({ subtitles: !p.subtitles })}>{p.subtitles ? 'Subtitles: on' : 'Subtitles: off'}</button>
      {test && hall.voiceSupported() ? <button className="btn sm" onClick={() => hall.replay(buildSegment(TEST_LINE))}>Test H.A.L.L.&apos;s voice</button> : null}
      {!hall.voiceSupported() ? <p className="dim" style={{ margin: 0 }}>This browser has no built-in speech voice. Announcements still appear on screen.</p> : null}
    </div>
  )
}

export function PreferenceControls() {
  const [p, set] = usePrefState()
  if (!p) return null
  return (
          <div className="stack">
            <AudioControls />
            <button id="accessibility" className="btn sm" aria-pressed={p.motion === 'reduce'} onClick={() => set({ motion: p.motion === 'reduce' ? 'auto' : 'reduce' })}>{p.motion === 'reduce' ? 'Reduced motion: on' : 'Reduced motion: off'}</button>
            <button className="btn sm" aria-pressed={p.contrast === 'high'} onClick={() => set({ contrast: p.contrast === 'high' ? 'normal' : 'high' })}>High contrast: {p.contrast === 'high' ? 'on' : 'off'}</button>
            <button className="btn sm" aria-pressed={p.text === 'large'} onClick={() => set({ text: p.text === 'large' ? 'normal' : 'large' })}>Large text: {p.text === 'large' ? 'on' : 'off'}</button>
            <p className="dim" style={{ margin: 0 }}>Settings are saved on this device only.</p>
          </div>
  )
}
