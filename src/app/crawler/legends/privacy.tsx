'use client'
import { useState, useTransition } from 'react'
import { setMyPrefsAction } from '@/app/actions/recognition'

/** Student-controlled visibility. Hiding never removes awards or XP; it only keeps the gamer tag off public lists. */
export function PrivacyToggles({ initial, ready }: { initial: { hide_from_boards: boolean; hide_from_hall: boolean }; ready: boolean }) {
  const [p, setP] = useState(initial)
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  if (!ready) return null
  const set = (k: keyof typeof p) => start(async () => {
    const r = await setMyPrefsAction({ [k]: !p[k] })
    if (r.ok) { setP(r.data); setMsg('Saved.') } else setMsg(r.error)
  })
  return (
    <details className="hol-privacy">
      <summary>Privacy controls</summary>
      <label><input type="checkbox" checked={p.hide_from_hall} disabled={pending} onChange={() => set('hide_from_hall')} /> Keep my gamer tag out of the public Hall</label>
      <label><input type="checkbox" checked={p.hide_from_boards} disabled={pending} onChange={() => set('hide_from_boards')} /> Keep me off leaderboards (I still see my own progress)</label>
      <span role="status" className="hol-k">{msg}</span>
    </details>
  )
}
