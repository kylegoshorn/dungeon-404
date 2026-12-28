'use client'
import { useState } from 'react'
import type { Card } from '@/lib/achievements/view'
import { BadgeCard } from './badge-card'

/** Badges without an end date. Buttons instead of a long page: what is still open, what is earned, or both. */
export function AllTime({ open, earned }: { open: Card[]; earned: Card[] }) {
  const [show, setShow] = useState<'open' | 'earned' | 'all'>(open.length ? 'open' : 'earned')
  const list = show === 'open' ? open : show === 'earned' ? earned : [...open, ...earned]
  return (
    <section className="av-part" aria-labelledby="av-all">
      <h2 id="av-all">All time</h2>
      <p className="muted">These have no end date.</p>
      <div className="av-tabs" role="group" aria-label="Which badges to show">
        {([['open', `Still open (${open.length})`], ['earned', `Earned (${earned.length})`], ['all', 'All']] as const).map(([k, label]) => <button key={k} type="button" className={`btn sm${show === k ? '' : ' ghost'}`} aria-pressed={show === k} onClick={() => setShow(k)}>{label}</button>)}
      </div>
      {list.length ? <div className="av-grid">{list.map(c => <BadgeCard key={c.id} card={c} />)}</div> : <p className="empty-state" role="status">{show === 'open' ? 'Nothing open here right now.' : 'Your first badge is still ahead of you.'}</p>}
    </section>
  )
}
