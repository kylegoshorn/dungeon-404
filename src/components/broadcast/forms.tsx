'use client'
import { useEffect, useState, useTransition } from 'react'
import * as hall from '@/lib/client/hall'
import { useRouter } from 'next/navigation'
import { rateSongAction, suggestSongAction } from '@/app/actions/broadcast'

export function RateForm({ songId }: { songId: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { hall.hold('music-review-submission', pending); return () => hall.hold('music-review-submission', false) }, [pending])
  useEffect(() => () => hall.hold('music-review-focus', false), [])
  return (
    <form className="stack" aria-busy={pending} onFocusCapture={() => hall.hold('music-review-focus', true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hall.hold('music-review-focus', false) }} style={{ gap: '.5rem' }} onSubmit={e => {
      e.preventDefault()
      if (!rating) { setErr('Pick 1 to 5 stars.'); return }
      if (!confirm(`Submit ${rating}/5? Your verdict is final.`)) { hall.hold('music-review-focus', false); return }
      start(async () => { const r = await rateSongAction(songId, rating, comment); setErr(r.ok ? null : r.error); router.refresh() })
    }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="muted" style={{ fontSize: '.85rem' }}>Your rating (one final verdict)</legend>
        <div className="row" style={{ gap: '.3rem' }}>
          {[1, 2, 3, 4, 5].map(n => (
            <label key={n} className={`chip ${rating >= n ? 'on' : ''}`} style={{ cursor: 'pointer' }}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr" />{n} ★
            </label>
          ))}
        </div>
      </fieldset>
      <label className="stack" style={{ gap: '.2rem' }}>
        <span className="muted" style={{ fontSize: '.85rem' }}>Optional note for your teacher ({200 - comment.length} left). Only your teacher reads it.</span>
        <textarea maxLength={200} rows={2} value={comment} onChange={e => setComment(e.target.value)} />
      </label>
      <div><button className="btn primary" disabled={pending}>Submit verdict</button></div>
      {err && <p className="notice err" role="status">{err}</p>}
    </form>
  )
}

export function SuggestForm({ mine }: { mine: { title: string; artist: string; status: string }[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [v, set] = useState({ songTitle: '', artist: '', note: '' })
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  useEffect(() => { hall.hold('music-suggestion-submission', pending); return () => hall.hold('music-suggestion-submission', false) }, [pending])
  useEffect(() => () => hall.hold('music-suggestion-focus', false), [])
  return (
    <details style={{ marginTop: '.8rem' }} onToggle={e => { if (!e.currentTarget.open) hall.hold('music-suggestion-focus', false) }}>
      <summary>Suggest a song for a future week</summary>
      <form className="stack" aria-busy={pending} onFocusCapture={() => hall.hold('music-suggestion-focus', true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hall.hold('music-suggestion-focus', false) }} style={{ gap: '.4rem', marginTop: '.5rem' }} onSubmit={e => {
        e.preventDefault()
        start(async () => {
          const r = await suggestSongAction(v)
          setMsg(r.ok ? { t: 'Sent! Your teacher reviews every suggestion before anything is shown.' } : { t: r.error, err: true })
          if (r.ok) set({ songTitle: '', artist: '', note: '' })
          router.refresh()
        })
      }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
          <label>Song <input required maxLength={140} value={v.songTitle} onChange={e => set({ ...v, songTitle: e.target.value })} /></label>
          <label>Artist <input required maxLength={140} value={v.artist} onChange={e => set({ ...v, artist: e.target.value })} /></label>
        </div>
        <label>Why? (optional) <input maxLength={200} value={v.note} onChange={e => set({ ...v, note: e.target.value })} style={{ width: '100%' }} /></label>
        <div><button className="btn" disabled={pending}>Send suggestion</button></div>
        {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      </form>
      {mine.length > 0 && <ul className="muted" style={{ fontSize: '.85rem' }}>{mine.map((m, i) => <li key={i}>{m.title} — {m.artist}: {m.status}</li>)}</ul>}
    </details>
  )
}
