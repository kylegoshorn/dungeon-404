'use client'
import { useEffect, useRef, useState } from 'react'
import { CFU_TIMER_PRESETS, DEFAULT_CFU_SECONDS } from '@/lib/cfu/model'

/** Server-authoritative countdown (teacher view, projector, student iPads). The deadline is the database's
 *  expires_at; the client only corrects for clock skew, re-measured on every server snapshot so a reconnecting
 *  device shows the right time. When it reaches zero it shows a clear expired state and asks for a refresh; the
 *  server closes (and, for scored checks, reveals) the question itself. */
export function Countdown({ expiresAt, serverNow, status, onExpire, large = false }: { expiresAt: string | null; serverNow: number; status: string; onExpire?: () => void; large?: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  const [skew, setSkew] = useState(() => serverNow - Date.now())
  useEffect(() => { setSkew(serverNow - Date.now()) }, [serverNow])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  const fired = useRef<string | null>(null)
  // serverNow is stamped before the response travels, so the skew estimate runs slightly behind; allow 250 ms of
  // latency so a 15 s timer never shows 16 s. The server's deadline stays authoritative for submissions.
  const left = expiresAt ? Math.max(0, Math.ceil((Date.parse(expiresAt) - (now + skew) - 250) / 1000)) : null
  useEffect(() => { if (status === 'open' && left === 0 && expiresAt && fired.current !== expiresAt) { fired.current = expiresAt; onExpire?.() } }, [status, left, expiresAt, onExpire])
  if (!expiresAt || status === 'archived') return null
  const cls = 'chip cfu-countdown' + (large ? ' large' : '')
  if (status === 'open' && left! > 0) return <span className={cls + (left! <= 5 ? ' ending' : '')} role="timer" aria-live="off" aria-label={`${left} seconds left`}>⏱ {left}s</span>
  const expired = left === 0
  return <span className={cls + ' expired'} role="status">{expired ? '⏱ Time’s up' : 'Responses ended'}</span>
}

/** Teacher's countdown choice for the next launch: 15 / 30 / 45 / 60 seconds, default 30, remembered on this device. */
const KEY = 'd404.cfu.seconds'
export function useTimerChoice() {
  const [seconds, setSeconds] = useState<number>(DEFAULT_CFU_SECONDS)
  useEffect(() => { const v = Number(localStorage.getItem(KEY)); if ((CFU_TIMER_PRESETS as readonly number[]).includes(v)) setSeconds(v) }, [])
  const choose = (v: number) => { setSeconds(v); try { localStorage.setItem(KEY, String(v)) } catch {} ; window.dispatchEvent(new Event('d404-cfu-seconds')) }
  useEffect(() => { const sync = () => { const v = Number(localStorage.getItem(KEY)); if ((CFU_TIMER_PRESETS as readonly number[]).includes(v)) setSeconds(v) }; window.addEventListener('d404-cfu-seconds', sync); return () => window.removeEventListener('d404-cfu-seconds', sync) }, [])
  return [seconds, choose] as const
}
export function TimerPresets() {
  const [seconds, choose] = useTimerChoice()
  return <div className="cfu-timer-presets" role="group" aria-label="Countdown for the next launch"><strong>Countdown</strong>
    {CFU_TIMER_PRESETS.map(v => <button key={v} type="button" className={'btn sm ' + (v === seconds ? 'primary' : 'ghost')} aria-pressed={v === seconds} onClick={() => choose(v)}>{v}s</button>)}
    <span className="small muted">Single questions and quick checks. Objective sets keep 90 s; reflections keep their 60 s bonus window.</span></div>
}
