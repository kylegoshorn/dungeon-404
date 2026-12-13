'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { SystemFace } from './art'
import { play, speak, reducedMotion } from '@/lib/client/sfx'
import { markSeenAction } from '@/app/actions/crawler'

type Item = { id: string; kind: string; headline: string; body: string; expression: string; payload?: { celebrate?: boolean } }

export function Confetti({ count = 60 }: { count?: number }) {
  const colors = ['#ffd23f', '#b46bff', '#5ee06b', '#3fa7ff', '#ff5fa2', '#ff8a1f']
  return <div className="confetti" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 12) * 0.06}s`, animationDuration: `${1.3 + (i % 5) * 0.2}s` }} />)}</div>
}

/** Live System announcements: polls the feed, shows toasts, plays sounds, optional voice. */
export function Announcer() {
  const [items, setItems] = useState<Item[]>([])
  const [party, setParty] = useState(false)
  const cursor = useRef('0')
  const router = useRouter()
  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      try {
        const r = await fetch(`/api/feed?after=${cursor.current}`, { cache: 'no-store' })
        if (r.ok) {
          const data = await r.json() as { items: Item[]; cursor: string }
          const first = cursor.current === '0'
          cursor.current = data.cursor
          const fresh = data.items.slice(-3)
          if (alive && fresh.length) {
            setItems(prev => [...prev, ...fresh].slice(-3))
            const big = fresh.some(i => ['level', 'achievement', 'race-chosen', 'class-chosen', 'boss'].includes(i.kind))
            play(big ? (fresh.some(i => i.kind === 'level') ? 'level' : 'achievement') : 'blip')
            speak(fresh[fresh.length - 1].headline)
            if (big && !reducedMotion()) { setParty(true); setTimeout(() => setParty(false), 2200) }
            void markSeenAction()
            if (!first) router.refresh()
          }
        }
      } catch { /* offline: try again later */ }
      if (alive) timer = setTimeout(tick, document.hidden ? 30000 : 8000)
    }
    void tick()
    return () => { alive = false; clearTimeout(timer) }
  }, [router])
  useEffect(() => {
    if (!items.length) return
    const t = setTimeout(() => setItems(prev => prev.slice(1)), 9000)
    return () => clearTimeout(t)
  }, [items])
  return (
    <>
      {party && <Confetti />}
      <div className="toasts" role="status" aria-live="polite">
        {items.map(i => (
          <div key={i.id} className="toast">
            <SystemFace expression={i.expression} size={56} />
            <div><div className="h">{i.headline}</div><div className="b">{i.body}</div></div>
            <button className="btn xs ghost" aria-label="Dismiss announcement" onClick={() => setItems(prev => prev.filter(x => x.id !== i.id))}>✕</button>
          </div>
        ))}
      </div>
    </>
  )
}
