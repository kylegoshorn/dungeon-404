'use client'
import { useEffect, useState } from 'react'

/** Countdown corrected for client/server clock skew using the server's timestamp. */
export function Countdown({ expiresAt, serverNow, status }: { expiresAt: string | null; serverNow: number; status: string }) {
  const [now, setNow] = useState(() => Date.now())
  const [skew] = useState(() => serverNow - Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  if (status !== 'open' || !expiresAt) return null
  const left = Math.max(0, Math.ceil((Date.parse(expiresAt) - (now + skew)) / 1000))
  return <span className="chip" aria-live="off">{left > 0 ? `⏱ ${left}s` : 'Time’s up'}</span>
}
