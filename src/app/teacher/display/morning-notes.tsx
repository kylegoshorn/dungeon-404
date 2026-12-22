'use client'
// Phase E: the selected lesson's private Cookbook notes at the top of each Morning Setup grade card, with a quick update
// and an after-teaching reflection. Private to the teacher: never sent to the projector or students.
import { useState, useTransition } from 'react'
import Link from 'next/link'
import { saveNotesAction, addReflectionAction } from '@/app/actions/cookbook'
import { NOTE_FIELDS, type LessonNotes } from '@/lib/cookbook/model'

export function MorningNotes({ grade, itemId, lessonKey, notes, version, onSaved }: { grade: string; itemId: string; lessonKey: string; notes: LessonNotes | null; version: number; onSaved: () => void }) {
  const [pending, start] = useTransition()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<LessonNotes>(notes ?? {})
  const [reflection, setReflection] = useState('')
  const [msg, setMsg] = useState('')
  const filled = NOTE_FIELDS.filter(([k]) => notes?.[k]?.trim())
  return (
    <div className="morning-notes" aria-label={`${grade} grade private teaching notes`}>
      <div className="row"><strong>🔒 Private teaching notes</strong><span className="spacer" />
        <button type="button" className="btn ghost small" onClick={() => { setDraft(notes ?? {}); setEditing(!editing) }} aria-expanded={editing}>{editing ? 'Close' : filled.length ? 'Update notes' : 'Add notes'}</button>
        <Link className="btn ghost small" href={`/teacher/cookbook?grade=${grade}&lesson=${itemId}`}>Open in Cookbook</Link></div>
      {!editing && (filled.length
        ? <dl className="morning-notes-list">{filled.map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{notes![k]}</dd></div>)}</dl>
        : <p className="small muted">No private notes for this lesson yet.</p>)}
      {editing && <div className="stack">
        {NOTE_FIELDS.map(([k, label]) => <label key={k}>{label}<textarea rows={2} maxLength={6000} value={draft[k] ?? ''} onChange={e => setDraft({ ...draft, [k]: e.target.value })} /></label>)}
        <div className="row"><button type="button" className="btn primary" disabled={pending} onClick={() => start(async () => {
          const r = await saveNotesAction(lessonKey, draft, version)
          if (r.ok) { setEditing(false); setMsg('Private notes saved.'); onSaved() } else setMsg(r.error)
        })}>Save private notes</button></div>
      </div>}
      <details className="morning-reflect"><summary>After teaching: quick reflection</summary>
        <textarea rows={2} maxLength={4000} value={reflection} placeholder="What worked? What will you change?" onChange={e => setReflection(e.target.value)} />
        <button type="button" className="btn" disabled={pending || !reflection.trim()} onClick={() => start(async () => {
          const r = await addReflectionAction(lessonKey, reflection)
          if (r.ok) { setReflection(''); setMsg('Reflection saved to the Cookbook.') } else setMsg(r.error)
        })}>Save reflection</button>
      </details>
      {msg && <p className="small" role="status">{msg}</p>}
      <p className="small muted">Only you see these notes. They are never shown on the projector or to students.</p>
    </div>
  )
}
