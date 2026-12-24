'use client'
// Functional teacher UI for the Broadcast Room. Visual design intentionally minimal.
import { createContext, useContext, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  createSongAction, updateSongAction, songControlAction, deleteDraftAction, reviewStatusAction, suggestionDecisionAction, suggestionsToggleAction,
} from '@/app/actions/broadcast'

type Res = { ok: boolean; error?: string }
type Msg = { t: string; err?: boolean } | null
const Flash = createContext<((m: Msg) => void) | null>(null)

/** Page-level result message, so feedback survives when the row that was acted on moves or disappears. */
export function FlashArea({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<Msg>(null)
  return (
    <Flash.Provider value={setMsg}>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status" style={{ position: 'sticky', top: '.5rem', zIndex: 5 }}>{msg.t}</p>}
      {children}
    </Flash.Provider>
  )
}

function useAct() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const flash = useContext(Flash)
  const [local, setLocal] = useState<Msg>(null)
  const msg = flash ? null : local
  const setMsg = flash ?? setLocal
  const act = (fn: () => Promise<Res>, ok: string, after?: () => void) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true })
    if (r.ok) after?.()
    router.refresh()
  })
  const note = msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>
  return { act, pending, note }
}

export type SongFields = { songTitle: string; artist: string; releaseYear: string; videoUrl: string; weekNumber: string }
const EMPTY: SongFields = { songTitle: '', artist: '', releaseYear: '', videoUrl: '', weekNumber: '' }

function Fields({ v, set }: { v: SongFields; set: (v: SongFields) => void }) {
  const f = (k: keyof SongFields) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ ...v, [k]: e.target.value }) })
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: '.5rem' }}>
      <label>Song title <input required maxLength={140} {...f('songTitle')} /></label>
      <label>Artist <input required maxLength={140} {...f('artist')} /></label>
      <label>Year <input inputMode="numeric" style={{ width: '5.5rem' }} placeholder="1985" {...f('releaseYear')} /></label>
      <label>Week <input inputMode="numeric" style={{ width: '4.5rem' }} placeholder="auto" {...f('weekNumber')} /></label>
      <label className="grow">Video link <input type="url" maxLength={500} placeholder="https://…" {...f('videoUrl')} style={{ width: '100%' }} /></label>
    </div>
  )
}

export function NewSong() {
  const { act, pending, note } = useAct()
  const [v, set] = useState<SongFields>(EMPTY)
  const go = (status: 'draft' | 'published' | 'open', ok: string) => act(() => createSongAction({ ...v, status }), ok, () => set(EMPTY))
  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); go('open', 'Song added and voting is open. Any other open song was closed.') }}>
      <Fields v={v} set={set} />
      <div className="row">
        <button className="btn primary" disabled={pending}>Add &amp; open voting</button>
        <button type="button" className="btn" disabled={pending} onClick={() => go('published', 'Song published (visible to students; voting not open).')}>Add &amp; publish</button>
        <button type="button" className="btn" disabled={pending} onClick={() => go('draft', 'Draft saved (students cannot see it).')}>Save draft</button>
      </div>
      {note}
    </form>
  )
}

export function SongControls({ id, status, votes, initial }: { id: string; status: string; votes: number; initial: SongFields }) {
  const { act, pending, note } = useAct()
  const [editing, setEditing] = useState(false)
  const [v, set] = useState(initial)
  const c = (action: string, ok: string) => act(() => songControlAction(id, action), ok)
  return (
    <div className="stack" style={{ gap: '.4rem' }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
        {status === 'draft' && <button className="btn" disabled={pending} onClick={() => c('publish', 'Published.')}>Publish</button>}
        {status === 'published' && <button className="btn" disabled={pending} onClick={() => c('unpublish', 'Moved back to drafts.')}>Unpublish</button>}
        {(status === 'draft' || status === 'published') && <button className="btn primary" disabled={pending} onClick={() => c('open', 'Voting open. Any other open song was closed.')}>Open voting</button>}
        {status === 'open' && <button className="btn primary" disabled={pending} onClick={() => c('close', 'Voting closed. The song is in the archive.')}>Close voting</button>}
        {status === 'closed' && <button className="btn" disabled={pending} onClick={() => c('reopen', 'Voting reopened. Existing ratings are kept; students can change theirs until you close voting.')}>Reopen voting</button>}
        <button className="btn" disabled={pending} onClick={() => setEditing(!editing)}>{editing ? 'Cancel edit' : 'Edit details'}</button>
        {status === 'draft' && votes === 0 && <button className="btn" disabled={pending} onClick={() => { if (confirm('Delete this draft?')) act(() => deleteDraftAction(id), 'Draft deleted.') }}>Delete draft</button>}
      </div>
      {editing && (
        <form className="stack" onSubmit={e => { e.preventDefault(); act(() => updateSongAction(id, v), 'Song details saved.', () => setEditing(false)) }}>
          <Fields v={v} set={set} />
          <div><button className="btn primary" disabled={pending}>Save details</button></div>
        </form>
      )}
      {note}
    </div>
  )
}

export function SuggestionToggle({ on }: { on: boolean }) {
  const { act, pending, note } = useAct()
  const [checked, setChecked] = useState(on)
  const change = (v: boolean) => {
    setChecked(v)
    act(async () => { const r = await suggestionsToggleAction(v); if (!r.ok) setChecked(!v); return r }, v ? 'Students can now suggest songs (you approve each one).' : 'Song suggestions turned off.')
  }
  return (
    <div className="stack" style={{ gap: '.4rem' }}>
      <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={checked} disabled={pending} onChange={e => change(e.target.checked)} /> Allow students to suggest songs (moderated)</label>
      {note}
    </div>
  )
}

export function SuggestionDecision({ id }: { id: string }) {
  const { act, pending, note } = useAct()
  return (
    <span className="row" style={{ gap: '.3rem' }}>
      <button className="btn" disabled={pending} onClick={() => act(() => suggestionDecisionAction(id, 'approve'), 'Approved: saved as a draft song for you to publish.')}>Approve → draft</button>
      <button className="btn" disabled={pending} onClick={() => act(() => suggestionDecisionAction(id, 'decline'), 'Declined (kept privately).')}>Decline</button>
      {note}
    </span>
  )
}

export type ReviewRow = { student_id: string; rating: number; comment: string; review_status: string; submitted_at: string; grade: string; class_name: string; real_name: string; crawler_name: string }

export function ReviewTable({ songId, rows }: { songId: string; rows: ReviewRow[] }) {
  const { act, pending, note } = useAct()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const toggle = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const mark = (status: string, ok: string) => act(() => reviewStatusAction(songId, [...sel], status), ok, () => setSel(new Set()))
  return (
    <div className="stack">
      <div className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
        <span className="muted">{sel.size} selected</span>
        <button className="btn" disabled={pending || !sel.size} onClick={() => mark('reviewed', 'Marked reviewed.')}>Mark reviewed</button>
        <button className="btn" disabled={pending || !sel.size} onClick={() => mark('hidden', 'Hidden from this list (ratings still count).')}>Hide</button>
        <button className="btn" disabled={pending || !sel.size} onClick={() => mark('new', 'Marked new.')}>Mark new</button>
      </div>
      {note}
      <div className="table-wrap">
        <table>
          <thead><tr>
            <th><input type="checkbox" style={{ minHeight: 0 }} aria-label="Select all" checked={rows.length > 0 && sel.size === rows.length} onChange={e => setSel(e.target.checked ? new Set(rows.map(r => r.student_id)) : new Set())} /></th>
            <th>Student</th><th>Class</th><th>Rating</th><th>Review</th><th>Status</th><th>Submitted</th>
          </tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.student_id}>
                <td><input type="checkbox" style={{ minHeight: 0 }} aria-label={`Select ${r.real_name}`} checked={sel.has(r.student_id)} onChange={() => toggle(r.student_id)} /></td>
                <td>{r.real_name}<div className="muted" style={{ fontSize: '.8rem' }}>{r.crawler_name}</div></td>
                <td>{r.class_name} · {r.grade}</td>
                <td aria-label={`${r.rating} of 5`}>{'★'.repeat(r.rating)}<span className="muted">{'★'.repeat(5 - r.rating)}</span></td>
                <td style={{ maxWidth: 380, overflowWrap: 'anywhere' }}>{r.comment || <span className="muted">—</span>}</td>
                <td><span className={`chip ${r.review_status === 'new' ? 'warn' : ''}`}>{r.review_status}</span></td>
                <td className="muted">{new Date(r.submitted_at).toLocaleString()}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="muted">No reviews match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
