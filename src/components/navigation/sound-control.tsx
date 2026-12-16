'use client'
// Master sound control (teacher toolbar): Mute everybody · Projector only · Allow student audio.
// Reads the current setting only when opened (no polling) and applies it to every class or one class.
// Student devices pick the change up on their existing feed poll; muting cancels playing and queued
// narration there, and nothing that was skipped is replayed when sound is allowed again.
import { useState, useTransition } from 'react'
import { Icon } from './icon'
import { audioAction, audioStatusAction } from '@/app/actions/presentation'
import { AUDIO_HELP, AUDIO_LABEL, AUDIO_MODES, type AudioMode } from '@/lib/classroom/audio-model'

type Cls = { id: string; label: string }
export function SoundControl({ classes, current }: { classes: Cls[]; current: string | null }) {
  const [open, setOpen] = useState(false)
  const [modes, setModes] = useState<Record<string, AudioMode> | null>(null)
  const [target, setTarget] = useState<string>('all')
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [pending, start] = useTransition()
  const load = () => start(async () => {
    const r = await audioStatusAction()
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setModes(Object.fromEntries(r.classes.map(c => [c.id, c.mode as AudioMode])))
  })
  const toggle = () => { const next = !open; setOpen(next); setMsg(null); if (next) { setTarget(current ?? 'all'); load() } }
  const ids = target === 'all' ? classes.map(c => c.id) : [target]
  const shown = modes ? ids.map(id => modes[id]).filter(Boolean) : []
  const same = shown.length && shown.every(m => m === shown[0]) ? shown[0] : null
  const allMuted = modes && classes.every(c => modes[c.id] === 'mute')
  const apply = (mode: AudioMode) => start(async () => {
    const r = await audioAction(ids, mode)
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setModes(m => ({ ...(m ?? {}), ...Object.fromEntries(ids.map(id => [id, mode])) }))
    setMsg({ t: `${AUDIO_LABEL[mode]} · ${target === 'all' ? `all ${classes.length} classes` : classes.find(c => c.id === target)?.label}` })
  })
  return <div className="sound-control">
    <button type="button" className="btn sm ghost" aria-expanded={open} aria-haspopup="dialog" onClick={toggle} title="Classroom sound" aria-label="Classroom sound">
      <Icon name={allMuted ? 'mute' : 'sound'} /><span className="t-long">Sound</span>
    </button>
    {open && <div className="sound-pop panel stack" role="dialog" aria-label="Classroom sound">
      <label>Applies to <select value={target} onChange={e => { setTarget(e.target.value); setMsg(null) }}>
        <option value="all">All my classes ({classes.length})</option>
        {classes.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select></label>
      <div className="stack sound-modes" role="radiogroup" aria-label="Sound setting">
        {AUDIO_MODES.map(m => <button key={m} type="button" role="radio" aria-checked={same === m} disabled={pending || !modes} className={`btn sound-mode${same === m ? ' primary' : ' ghost'}`} onClick={() => apply(m)}>
          <strong>{AUDIO_LABEL[m]}</strong><small>{AUDIO_HELP[m]}</small></button>)}
      </div>
      {modes && !same && <p className="small muted">These classes have different settings. Choose one to apply to all of them.</p>}
      {msg && <p className={`small ${msg.err ? 'notice err' : 'muted'}`} role="status">{msg.t}</p>}
      <button type="button" className="btn sm ghost" onClick={() => setOpen(false)}>Close</button>
    </div>}
  </div>
}
