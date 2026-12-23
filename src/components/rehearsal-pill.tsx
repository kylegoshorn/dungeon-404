'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { usePoll, wakePollers } from '@/lib/client/use-poll'
import { CLOCK_CHANGED, setRehearsalNow, sinceClient } from '@/lib/client/school-clock'
import './rehearsal-pill.css'

type State = { now: number; paused: boolean; epoch: number }
export function RehearsalPill({ initial, controls }: { initial: State; controls: boolean }) {
  const router = useRouter(), [s, setS] = useState({ ...initial, at: 0 }), [, tick] = useState(0), epoch = useRef(initial.epoch)
  const accept = (n: State) => {
    if (!setRehearsalNow(n)) return
    setS({ ...n, at: Date.now() })
    if (n.epoch !== epoch.current) { epoch.current = n.epoch; router.refresh(); wakePollers(CLOCK_CHANGED) }
  }
  useEffect(() => { accept(initial) }, [initial.now, initial.paused, initial.epoch]) // eslint-disable-line react-hooks/exhaustive-deps
  usePoll(async () => { const r = await fetch('/api/rehearsal/clock', { cache: 'no-store' }); if (r.ok) accept(await r.json()) }, 3000, { immediate: false })
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t) }, [])
  const now = new Date(s.now + (s.at ? sinceClient(s.at) : 0))
  const text = now.toLocaleString('en-US', { timeZone: 'America/Indiana/Indianapolis', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })
  return <div className={'rehearsal-pill' + (controls ? ' has-controls' : '')} role="note" aria-label="Rehearsal with fictional students">
    <strong>REHEARSAL</strong><span className="rp-note">fictional students</span><time dateTime={now.toISOString()} suppressHydrationWarning>{text}</time>{s.paused && <b>PAUSED</b>}
    {controls && <a href="/teacher/rehearsal#clock">Change time</a>}</div>
}
