'use client'
// Sprint 18 · Mission Timer face + controls. The countdown is computed from the server's clock (serverNow offset),
// so refreshing, a second device and the projector all agree. Quiet mode and reduced motion are respected; the
// optional end-of-timer sound is a short synthesized chime and is silent whenever the class is in quiet mode.
import { useCallback, useEffect, useRef, useState } from 'react'
import { HallAvatar } from '@/components/hall-avatar'
import { play, reducedMotion, setClassQuiet, unlockAudio } from '@/lib/client/sfx'
import { formatClock, hallTimerLine, TIMER_PRESETS, type TimerOp, type TimerView } from '@/lib/classroom/timer-model'
import { timerAction } from '@/app/actions/timer'
import { usePoll } from '@/lib/client/use-poll'

type Timer = TimerView & { serverNow: string }
export function MissionTimer({ classroomId, mode }: { classroomId: string; mode: 'control' | 'projector' }) {
  const [t, setT] = useState<Timer | null>(null), [quiet, setQuiet] = useState(true), [unavailable, setUnavailable] = useState(false)
  const [offset, setOffset] = useState(0), [now, setNow] = useState(() => Date.now())
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const [mins, setMins] = useState(5), [secs, setSecs] = useState(0), [label, setLabel] = useState('')
  const rang = useRef<string>('')
  const [calm, setCalm] = useState(false) // read after mount so server and client markup match
  useEffect(() => setCalm(reducedMotion()), [])
  const accept = useCallback((x: Timer) => { setT(x); setOffset(Date.parse(x.serverNow) - Date.now()) }, [])
  const poll = useCallback(async () => {
    try {
      const r = await fetch(`/api/timer?c=${classroomId}`, { cache: 'no-store' }); const j = await r.json()
      if (j.unavailable) { setUnavailable(true); return }
      if (j.timer) { accept(j.timer); setQuiet(Boolean(j.quiet)); setClassQuiet(Boolean(j.quiet)) }
    } catch { /* keep the last known state; the next poll retries */ }
  }, [classroomId, accept])
  // Running: projector 3 s, control 5 s. Idle/paused: 6 s / 15 s. The teacher's own actions update instantly.
  usePoll(poll, () => { const run = t?.state === 'running'; return mode === 'projector' ? (run ? 3000 : 6000) : (run ? 5000 : 15000) })
  useEffect(() => () => setClassQuiet(true), [])
  useEffect(() => { const k = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(k) }, [])
  useEffect(() => { if (t) setLabel(l => l || t.label) }, [t])

  const remaining = !t ? 0 : t.state === 'running' || t.state === 'finished' ? Math.max(0, Date.parse(t.endsAt ?? '') - (now + offset)) : t.remainingMs
  const state = !t ? 'idle' : t.state === 'running' && remaining <= 0 ? 'finished' : t.state
  const view: TimerView | null = t && { ...t, state, remainingMs: remaining }
  // End-of-timer chime: once per run, only on the projector, only if the teacher enabled sound and the class is not quiet.
  useEffect(() => {
    if (!t || state !== 'finished' || mode !== 'projector') return
    const key = `${t.version}:${t.endsAt}`
    if (rang.current === key) return
    rang.current = key
    if (t.sound && !quiet) play('chime')
  }, [state, t, quiet, mode])

  const act = async (op: TimerOp) => {
    unlockAudio(); setBusy(true); setMsg('')
    const r = await timerAction(classroomId, op, t?.version)
    setBusy(false)
    if (r.ok) accept(r.data as Timer); else { setMsg(r.error); void poll() }
  }
  if (unavailable) return <p className="notice warn">Mission Timer unavailable · migration 012_mission_timer.sql requires approval and application.</p>
  const pct = view && view.durationMs ? Math.min(100, Math.max(0, (remaining / view.durationMs) * 100)) : 0
  const line = view ? hallTimerLine(view) : null
  return (
    <div className={`mission-timer mode-${mode} state-${state}${calm ? ' calm' : ''}`}>
      {view?.label && <div className="mt-label">{view.label}</div>}
      <div className="mt-clock" role="timer" aria-live="off" aria-label={`Mission Timer ${formatClock(remaining)} ${state}`}>{state === 'idle' ? '0:00' : formatClock(remaining)}</div>
      <div className="mt-bar" aria-hidden><span style={{ width: `${pct}%` }} /></div>
      <div className="mt-status" aria-live="polite">{state === 'finished' ? 'Time!' : state === 'paused' ? 'Paused' : state === 'running' ? 'Running' : 'Ready'}</div>
      {line && <div className="mt-hall"><HallAvatar size={mode === 'projector' ? 96 : 56} mood={line.mood} /><p>{line.text}</p></div>}
      {mode === 'control' && <div className="mt-controls stack">
        <div className="row wrap">{TIMER_PRESETS.map(m => <button key={m} className="btn" disabled={busy} onClick={() => act({ op: 'start', ms: m * 60_000, label })}>{m} min</button>)}</div>
        <div className="row wrap">
          <label>Minutes<input type="number" min={0} max={180} value={mins} onChange={e => setMins(Number(e.target.value))} /></label>
          <label>Seconds<input type="number" min={0} max={59} value={secs} onChange={e => setSecs(Number(e.target.value))} /></label>
          <button className="btn primary" disabled={busy} onClick={() => act({ op: 'start', ms: (mins * 60 + secs) * 1000, label })}>Start custom</button>
        </div>
        <div className="row wrap">
          {state === 'running' && <button className="btn primary" disabled={busy} onClick={() => act({ op: 'pause' })}>Pause</button>}
          {state === 'paused' && <button className="btn primary" disabled={busy} onClick={() => act({ op: 'resume' })}>Resume</button>}
          {state !== 'idle' && <><button className="btn" disabled={busy} onClick={() => act({ op: 'extend', ms: 60_000 })}>+1 min</button>
            <button className="btn" disabled={busy} onClick={() => act({ op: 'extend', ms: 5 * 60_000 })}>+5 min</button>
            <button className="btn ghost" disabled={busy} onClick={() => act({ op: 'reset' })}>Reset</button></>}
        </div>
        <div className="row wrap">
          <label className="grow">Label (shown on the projector)<input maxLength={80} value={label} placeholder="e.g. Partner coding" onChange={e => setLabel(e.target.value)} /></label>
          <button className="btn ghost" disabled={busy} onClick={() => act({ op: 'settings', label })}>Save label</button>
          <label className="row"><input type="checkbox" checked={Boolean(t?.sound)} disabled={busy} onChange={e => act({ op: 'settings', sound: e.target.checked })} /> End-of-timer chime on the projector</label>
        </div>
        <p className="muted small">{quiet ? 'Quiet mode is on for this class: the chime stays silent and motion is reduced.' : 'Sound plays only on the projector, and only if the chime is on.'} The Mission Timer never changes Bell Work deadlines.</p>
        {msg && <p className="notice warn" role="alert">{msg}</p>}
      </div>}
    </div>
  )
}
