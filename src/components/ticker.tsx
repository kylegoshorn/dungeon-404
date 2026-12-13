'use client'
import { useEffect, useState } from 'react'
import { SystemFace } from './art'

type Line = { headline: string; body: string; expression: string }
const EXPR = ['smug', 'sleepy', 'suspicious', 'confused', 'proud']

/** The System panel: shows the latest announcement, then drifts into rotating "thoughts". */
export function SystemTicker({ latest, idle }: { latest: Line | null; idle: string[] }) {
  const [i, setI] = useState(-1)
  useEffect(() => {
    const t = setInterval(() => setI(n => (n + 1) % idle.length), 12000)
    return () => clearInterval(t)
  }, [idle.length])
  const line: Line = i < 0 && latest ? latest : { headline: 'H.A.L.L. MONITOR IS THINKING', body: idle[Math.max(0, i) % idle.length], expression: EXPR[Math.max(0, i) % EXPR.length] }
  return (
    <>
      <SystemFace expression={line.expression} size={120} />
      <div aria-live="polite">
        <div className="headline">{line.headline}</div>
        <p className="body" style={{ margin: 0 }}>{line.body}</p>
      </div>
    </>
  )
}

export function CompanionQuip({ name, quips }: { name: string; quips: string[] }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!quips.length) return
    const t = setInterval(() => setI(n => (n + 1) % quips.length), 15000)
    return () => clearInterval(t)
  }, [quips.length])
  return (
    <div className="stack" style={{ gap: '.2rem' }}>
      <span className="mono dim">{name}</span>
      {quips.length > 0 && <span className="companion-bubble">{quips[i]}</span>}
    </div>
  )
}
