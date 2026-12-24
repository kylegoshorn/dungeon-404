'use client'
import { useEffect, useState, useTransition } from 'react'
import * as hall from '@/lib/client/hall'
import { useRouter } from 'next/navigation'
import { rateSongAction, suggestSongAction } from '@/app/actions/broadcast'

/** The student's one rating for this song. It can be changed until the teacher closes voting. */
export function RateForm({ songId, title, mine }: { songId: string; title: string; mine: { rating: number; comment: string } | null }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [rating, setRating] = useState(mine?.rating ?? 0)
  const [comment, setComment] = useState(mine?.comment ?? '')
  const [saved, setSaved] = useState(mine)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  useEffect(() => { hall.hold('music-review-submission', pending); return () => hall.hold('music-review-submission', false) }, [pending])
  useEffect(() => () => hall.hold('music-review-focus', false), [])
  // The Submit button turns off while it is focused, and older browsers then never report that focus left it. Once saving
  // ends, only a student who is still writing keeps H.A.L.L. quiet.
  useEffect(() => { if (!pending && !document.activeElement?.matches('.sotw-form textarea')) hall.hold('music-review-focus', false) }, [pending])
  const same = saved !== null && saved.rating === rating && saved.comment === comment.trim()
  return (
    <form className="stack sotw-form" aria-busy={pending} onFocusCapture={() => hall.hold('music-review-focus', true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hall.hold('music-review-focus', false) }} onSubmit={e => {
      e.preventDefault()
      if (pending) return
      if (!rating) { setMsg({ t: 'Pick 1 to 5 stars first.', err: true }); return }
      const next = { rating, comment: comment.trim() }
      start(async () => {
        const r = await rateSongAction(songId, next.rating, next.comment).catch(() => ({ ok: false as const, error: 'The connection dropped. Please submit again; you still have one rating.' }))
        if (r.ok) { setSaved(next); setMsg({ t: `Saved: ${next.rating} out of 5 stars for ${title}. You can change it until voting closes.` }) } else setMsg({ t: r.error, err: true })
        router.refresh()
      })
    }}>
      <fieldset>
        <legend>{saved ? 'Your rating' : 'How many stars?'}</legend>
        <div className="sotw-stars">
          {[1, 2, 3, 4, 5].map(n => (
            <label key={n} className={rating >= n ? 'on' : ''}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => { setRating(n); setMsg(null) }} aria-label={`${n} star${n > 1 ? 's' : ''}`} /><span aria-hidden="true">★</span>
            </label>
          ))}
          <output className="mono">{rating ? `${rating} / 5` : 'Tap a star'}</output>
        </div>
      </fieldset>
      <label className="stack" style={{ gap: '.2rem' }}>
        <span className="muted" style={{ fontSize: '.85rem' }}>Optional note for your teacher ({200 - comment.length} left). Only your teacher reads it.</span>
        <textarea maxLength={200} rows={2} value={comment} onChange={e => setComment(e.target.value)} />
      </label>
      <div><button className="btn primary sotw-submit" disabled={pending || same}>{pending ? 'Saving…' : same ? 'Rating saved' : saved ? 'Update Rating' : 'Submit Rating'}</button></div>
      <p className={msg ? `notice ${msg.err ? 'err' : 'ok'}` : 'sr-only'} role="status">{msg?.t}</p>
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
