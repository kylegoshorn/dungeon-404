'use client'
// Projector chrome: school-time clock, text size (remembered on this device) and full screen.
import { useEffect, useState } from 'react'
import { schoolClock } from '@/lib/client/school-clock'
import { FullscreenButton } from '../timer/fullscreen'
/** School time from the server, the same clock the Bell Work countdown uses, never this computer's own clock. */
export function ProjectorClock({ serverNow }: { serverNow: string }) {
  const [now, setNow] = useState(() => new Date(serverNow))
  useEffect(() => { const read = schoolClock(serverNow), show = () => setNow(new Date(read())); show(); const t = setInterval(show, 1000); return () => clearInterval(t) }, [serverNow])
  const tz = 'America/Indiana/Indianapolis'
  return <div className="lp-clock"><strong>{now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz })}</strong><span>{now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz })}</span></div>
}
const SIZES = [0.85, 1, 1.15, 1.3, 1.5]
export function ProjectorOptions() {
  const [i, setI] = useState(1)
  useEffect(() => { const v = Number(localStorage.getItem('d404-projector-size')); if (SIZES[v]) setI(v) }, [])
  useEffect(() => { document.documentElement.style.setProperty('--lp-scale', String(SIZES[i])); localStorage.setItem('d404-projector-size', String(i)) }, [i])
  return <div className="lp-options"><span>Text size</span>
    <button className="btn ghost" aria-label="Smaller text" disabled={i === 0} onClick={() => setI(i - 1)}>A−</button>
    <button className="btn ghost" aria-label="Larger text" disabled={i === SIZES.length - 1} onClick={() => setI(i + 1)}>A+</button>
    <FullscreenButton /></div>
}
