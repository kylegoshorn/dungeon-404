'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { moderateShowcaseAction, editShowcaseAction, teacherCreateShowcaseAction } from '@/app/actions/recognition'
import { SafeLink } from '@/components/recognition/safe-link'

type E = { id: string; name: string; tag: string; title: string; lesson: string; description: string; projectUrl: string | null; screenshotUrl: string | null; feedback: string; status: string }
const LABEL: Record<string, string> = { submitted: 'Needs review', approved: 'Approved', featured: 'Featured', archived: 'Archived', removed: 'Removed' }

export function ShowcaseQueue({ entries, roster }: { classroomId: string; entries: E[]; roster: { id: string; name: string; tag: string }[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [edit, setEdit] = useState<E | null>(null)
  const [add, setAdd] = useState({ student: '', title: '', lesson: '', description: '', projectUrl: '' })
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string, after?: () => void) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); if (r.ok) { after?.(); router.refresh() } })
  const btn = (e: E, s: string, l: string, cls = '') => e.status !== s && <button className={`btn xs ${cls}`} disabled={pending} onClick={() => act(() => moderateShowcaseAction(e.id, s as never), `${l}.`)}>{l}</button>
  return (
    <div className="stack">
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <section className="panel"><h2>Entries</h2>
        {!entries.length && <p className="empty-state">No entries yet.</p>}
        <ul className="list">{entries.map(e => <li key={e.id}>
          {edit?.id === e.id ? <div className="stack" style={{ flex: 1 }}>
            <label>Title<input maxLength={80} value={edit.title} onChange={x => setEdit({ ...edit, title: x.target.value })} /></label>
            <label>Lesson<input maxLength={80} value={edit.lesson} onChange={x => setEdit({ ...edit, lesson: x.target.value })} /></label>
            <label>Description<textarea maxLength={600} rows={3} value={edit.description} onChange={x => setEdit({ ...edit, description: x.target.value })} /></label>
            <label>Project link<input maxLength={300} value={edit.projectUrl ?? ''} onChange={x => setEdit({ ...edit, projectUrl: x.target.value })} /></label>
            <label>Screenshot link<input maxLength={300} value={edit.screenshotUrl ?? ''} onChange={x => setEdit({ ...edit, screenshotUrl: x.target.value })} /></label>
            <label>Teacher feedback (shown with the entry)<textarea maxLength={400} rows={2} value={edit.feedback} onChange={x => setEdit({ ...edit, feedback: x.target.value })} /></label>
            <div className="row"><button className="btn sm primary" disabled={pending} onClick={() => act(() => editShowcaseAction(e.id, { title: edit.title, lesson: edit.lesson, description: edit.description, projectUrl: edit.projectUrl ?? '', screenshotUrl: edit.screenshotUrl ?? '', feedback: edit.feedback }), 'Saved.', () => setEdit(null))}>Save</button><button className="btn sm ghost" onClick={() => setEdit(null)}>Cancel</button></div>
          </div> : <div style={{ flex: 1 }}>
            <strong>{e.title}</strong> <span className={`chip${e.status === 'submitted' ? ' warn' : e.status === 'featured' ? ' on' : ''}`}>{LABEL[e.status]}</span>
            <div className="dim">{e.name} · {e.tag}{e.lesson ? ` · ${e.lesson}` : ''}</div>
            {e.description && <p>{e.description}</p>}
            {e.feedback && <p className="dim">Feedback: {e.feedback}</p>}
            <div className="row">{e.projectUrl && <SafeLink href={e.projectUrl}>Project</SafeLink>}{e.screenshotUrl && <SafeLink href={e.screenshotUrl}>Screenshot</SafeLink>}</div>
          </div>}
          {edit?.id !== e.id && <div className="row">
            {btn(e, 'approved', 'Approve', 'primary')}{btn(e, 'featured', 'Feature')}
            <button className="btn xs" disabled={pending} onClick={() => setEdit(e)}>Edit</button>
            {btn(e, 'archived', 'Archive', 'ghost')}{btn(e, 'removed', 'Remove', 'danger')}
          </div>}
        </li>)}</ul>
      </section>
      <section className="panel"><h2>Add an entry for a student</h2>
        <div className="stack">
          <label>Student<select value={add.student} onChange={e => setAdd({ ...add, student: e.target.value })}><option value="">Choose…</option>{roster.map(r => <option key={r.id} value={r.id}>{r.name} · {r.tag}</option>)}</select></label>
          <label>Title<input maxLength={80} value={add.title} onChange={e => setAdd({ ...add, title: e.target.value })} /></label>
          <label>Lesson<input maxLength={80} value={add.lesson} onChange={e => setAdd({ ...add, lesson: e.target.value })} /></label>
          <label>Description<textarea maxLength={600} rows={2} value={add.description} onChange={e => setAdd({ ...add, description: e.target.value })} /></label>
          <label>Project link<input maxLength={300} value={add.projectUrl} onChange={e => setAdd({ ...add, projectUrl: e.target.value })} /></label>
          <div className="row"><button className="btn sm primary" disabled={pending || !add.student} onClick={() => act(() => teacherCreateShowcaseAction(add.student, add), 'Entry added to the review queue.', () => setAdd({ student: '', title: '', lesson: '', description: '', projectUrl: '' }))}>Add to queue</button></div>
        </div>
      </section>
    </div>
  )
}
