'use client'
// Sprint 18 · Mission Timer face + controls. The countdown is computed from the server's clock (serverNow offset),
// so refreshing, a second device and the projector all agree. Quiet mode and reduced motion are respected; the
// optional end-of-timer sound is a short synthesized chime and is silent whenever the teacher has muted everybody (Projector only still allows it).
import { deviceNow } from '@/lib/client/school-clock'
import { useCallback, useEffect, useRef, useState } from 'react'
import { HallAvatar } from '@/components/hall-avatar'
import { play, reducedMotion, setClassQuiet, unlockAudio } from '@/lib/client/sfx'
import { formatClock, hallTimerLine, parseClockTime, schoolClock, TIMER_PRESETS, type TimerOp, type TimerView } from '@/lib/classroom/timer-model'
import { timerAction } from '@/app/actions/timer'
import { usePoll } from '@/lib/client/use-poll'
import { MusicVisualizer } from '@/components/room-noise'
import { applyTimer, viewTimer, IDLE, TIMER_MAX_MS, type TimerRow } from '@/lib/classroom/timer-model'
import { audioStatusAction } from '@/app/actions/presentation'
import {setRoomProjector,timerProjectorIntent} from '@/lib/classroom/timer-projector'

type Timer = TimerView & { serverNow: string }
function readRoomTimer(key:string):TimerRow {
  const raw=localStorage.getItem(key)
  if(!raw)return {...IDLE}
  try{
    const r=JSON.parse(raw) as TimerRow
    if(!['idle','running','paused'].includes(r.state)||!Number.isFinite(r.duration_ms)||r.duration_ms<0||r.duration_ms>TIMER_MAX_MS||!Number.isFinite(r.remaining_ms)||r.remaining_ms<0||r.remaining_ms>TIMER_MAX_MS||!Number.isSafeInteger(r.version)||typeof r.label!=='string'||r.label.length>80||typeof r.sound!=='boolean'||(r.state==='running'&&(!r.ends_at||!Number.isFinite(Date.parse(String(r.ends_at))))))return {...IDLE}
    return r
  }catch{return {...IDLE}}
}
export function MissionTimer({ classroomId, roomKey, mode, projectorHref }: { classroomId?: string; roomKey?: string; mode: 'control' | 'projector'; projectorHref?: string }) {
  const [t, setT] = useState<Timer | null>(null), [quiet, setQuiet] = useState(true), [unavailable, setUnavailable] = useState(false)
  const [offset, setOffset] = useState(0), [now, setNow] = useState(() => deviceNow())
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const [mins, setMins] = useState(5), [secs, setSecs] = useState(0), [label, setLabel] = useState('')
  const [kind, setKind] = useState<'duration' | 'until'>('duration'), [at, setAt] = useState(''), [half, setHalf] = useState<'AM' | 'PM'>(() => new Date(deviceNow()).toLocaleTimeString('en-US', { timeZone: 'America/Indiana/Indianapolis', hour: 'numeric' }).includes('PM') ? 'PM' : 'AM')
  const rang = useRef<string>('')
  const [calm, setCalm] = useState(false) // read after mount so server and client markup match
  useEffect(() => setCalm(reducedMotion()), [])
  const accept = useCallback((x: Timer) => { setT(x); setOffset(Date.parse(x.serverNow) - deviceNow()) }, [])
  useEffect(()=>{
    if(!roomKey)return
    const read=()=>{try{const n=new Date(deviceNow());accept({...viewTimer(readRoomTimer(roomKey),n),serverNow:n.toISOString()})}catch{setMsg('Browser storage is unavailable. Use the same browser for timer and projector.')}}
    read();const sync=(e:StorageEvent)=>{if(e.key===roomKey||e.key===null)read()};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync)
  },[roomKey,accept])
  const poll = useCallback(async () => {
    if(!classroomId||roomKey)return
    try {
      const r = await fetch(`/api/timer?c=${classroomId}`, { cache: 'no-store' }); const j = await r.json()
      if (j.unavailable) { setUnavailable(true); return }
      if (j.timer) { accept(j.timer); setQuiet(Boolean(j.quiet)); setClassQuiet(Boolean(j.quiet)) }
    } catch { /* keep the last known state; the next poll retries */ }
  }, [classroomId, roomKey, accept])
  // Running: projector 3 s, control 5 s. Idle/paused: 6 s / 15 s. The teacher's own actions update instantly.
  usePoll(poll, () => { const run = t?.state === 'running'; return mode === 'projector' ? (run ? 3000 : 6000) : (run ? 5000 : 15000) },{enabled:!roomKey&&!!classroomId})
  useEffect(() => () => setClassQuiet(true), [])
  useEffect(() => { const k = setInterval(() => setNow(deviceNow()), 250); return () => clearInterval(k) }, [])
  useEffect(() => { if (t) setLabel(l => l || t.label) }, [t])

  const remaining = !t ? 0 : t.state === 'running' || t.state === 'finished' ? Math.max(0, Date.parse(t.endsAt ?? '') - (now + offset)) : t.remainingMs
  const state = !t ? 'idle' : t.state === 'running' && remaining <= 0 ? 'finished' : t.state
  const view: TimerView | null = t && { ...t, state, remainingMs: remaining }
  const seenRun=useRef('')
  useEffect(()=>{if(state==='running'&&t?.endsAt)seenRun.current=t.endsAt},[state,t?.endsAt])
  // End-of-timer chime: once per run, only on the projector, only if the teacher enabled sound and the class is not quiet.
  useEffect(() => {
    if (!t || state !== 'finished' || mode !== 'projector') return
    const key = `${t.version}:${t.endsAt}`
    if (rang.current === key) return
    rang.current = key
    if(roomKey){
      // No period selector: fail silent if any authorized classroom is muted or policy is unavailable.
      if(!t.sound||seenRun.current!==t.endsAt)return
      void audioStatusAction().then(async r=>{
        if(!r.ok||!r.classes.length||!r.classes.every(c=>c.mode!=='mute'))return
        // Several grade projector windows may show the same timer. Claim its
        // chime once across same-origin tabs, using Web Locks when supported.
        const ring=()=>{try{
          const row=readRoomTimer(roomKey)
          if(row.version!==t.version||String(row.ends_at)!==t.endsAt)return
          const chimeKey=roomKey+':last-chime'
          if(localStorage.getItem(chimeKey)===key)return
          localStorage.setItem(chimeKey,key);setClassQuiet(false);play('chime')
        }catch{/* fail silent */}}
        if(navigator.locks)await navigator.locks.request(roomKey+':chime-lock',ring)
        else ring()
      }).catch(()=>{})
    } else if (t.sound && !quiet) play('chime')
  }, [state, t, quiet, mode, roomKey])

  const act = async (op: TimerOp) => {
    unlockAudio(); setBusy(true); setMsg('')
    if(roomKey){
      try{const n=new Date(deviceNow()),row=applyTimer(readRoomTimer(roomKey),op,n);localStorage.setItem(roomKey,JSON.stringify(row));accept({...viewTimer(row,n),serverNow:n.toISOString()});const intent=timerProjectorIntent(op,row.state);if(intent!==null)setRoomProjector(roomKey,intent)}
      catch(e){setMsg(e instanceof Error?e.message:'Unable to save the room timer.')}
      finally{setBusy(false)}
      return
    }
    if(!classroomId){setMsg('Timer unavailable.');setBusy(false);return}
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
      {roomKey && mode==='projector' && <MusicVisualizer channelKey={roomKey} projector/>}
      {mode === 'control' && t?.endsAt && state === 'running' && <div className="mt-ends">Ends at {schoolClock(t.endsAt)}</div>}
      {mode === 'control' && <div className="mt-controls stack">
        <div className="row wrap mt-run">
          {state === 'running' && <button className="btn primary" disabled={busy} onClick={() => act({ op: 'pause' })}>Pause</button>}
          {state === 'paused' && <button className="btn primary" disabled={busy} onClick={() => act({ op: 'resume' })}>Resume · ends {schoolClock(new Date(deviceNow() + offset + remaining))}</button>}
          {state !== 'idle' && <><button className="btn" disabled={busy} onClick={() => act({ op: 'extend', ms: 60_000 })}>+1 min</button>
            <button className="btn" disabled={busy} onClick={() => act({ op: 'extend', ms: 5 * 60_000 })}>+5 min</button>
            <button className="btn ghost" disabled={busy} onClick={() => act({ op: 'reset' })}>Reset</button></>}
          {projectorHref && <a className="btn ghost" href={projectorHref} target={projectorHref === '/display/remote' ? 'd404-shared-projector' : '_blank'}>Projector ↗</a>}
        </div>
        {state === 'paused' && <p className="small muted">Paused timers keep their remaining time. Resuming continues from there, so the end time moves later by however long it was paused. To finish at a fixed time instead, use End at time.</p>}
        <div className="seg" role="tablist" aria-label="Timer type">
          <button role="tab" aria-selected={kind === 'duration'} className={kind === 'duration' ? 'on' : ''} onClick={() => setKind('duration')}>Duration</button>
          <button role="tab" aria-selected={kind === 'until'} className={kind === 'until' ? 'on' : ''} onClick={() => setKind('until')}>End at time</button>
        </div>
        {kind === 'duration' ? <>
          <div className="row wrap mt-presets">{TIMER_PRESETS.map(m => <button key={m} className="btn" disabled={busy} onClick={() => act({ op: 'start', ms: m * 60_000, label })}>{m} min</button>)}</div>
          <div className="row wrap mt-custom">
            <label>Minutes<input type="number" inputMode="numeric" min={0} max={180} value={mins} onChange={e => setMins(Number(e.target.value))} /></label>
            <label>Seconds<input type="number" inputMode="numeric" min={0} max={59} value={secs} onChange={e => setSecs(Number(e.target.value))} /></label>
            <button className="btn primary" disabled={busy} onClick={() => act({ op: 'start', ms: (mins * 60 + secs) * 1000, label })}>Start</button>
          </div>
        </> : <form className="row wrap mt-custom" onSubmit={e => {
          e.preventDefault()
          const hhmm = parseClockTime(at, half)
          if (!hhmm) { setMsg('Enter a time such as 1:30, then choose AM or PM.'); return }
          void act({ op: 'until', at: hhmm, label })
        }}>
          <label>End at<input inputMode="numeric" placeholder="1:30" value={at} onChange={e => setAt(e.target.value)} aria-describedby="until-help" /></label>
          <label>AM/PM<select value={half} onChange={e => setHalf(e.target.value as 'AM' | 'PM')}><option>AM</option><option>PM</option></select></label>
          <button className="btn primary" disabled={busy}>Start</button>
          <small id="until-help" className="muted">School time (Indianapolis), today. A time that has already passed is refused.</small>
        </form>}
        <details className="mt-more"><summary>Label and chime</summary>
          <div className="row wrap">
            <label className="grow">Label (shown on the projector)<input maxLength={80} value={label} placeholder="e.g. Partner coding" onChange={e => setLabel(e.target.value)} /></label>
            <button className="btn ghost" disabled={busy} onClick={() => act({ op: 'settings', label })}>Save label</button>
            <label className="row"><input type="checkbox" checked={Boolean(t?.sound)} disabled={busy} onChange={e => act({ op: 'settings', sound: e.target.checked })} /> End-of-timer chime on the projector</label>
          </div>
          <p className="muted small">{roomKey?'The room chime respects the master mute setting; the browser may require an audio-unlocking click on the projector.':quiet ? 'Sound is set to Mute everybody: the chime stays silent.' : 'The chime plays only on the projector.'} The timer never changes Bell Work deadlines.</p>
        </details>
        {roomKey&&<MusicVisualizer channelKey={roomKey} projector={false}/>}
        {msg && <p className="notice warn" role="alert">{msg}</p>}
      </div>}
    </div>
  )
}
