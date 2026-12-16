'use client'
// Customize Display (modeled on OASIS): type, press Save Display. Saving only changes what the projector shows.
// Opening a written Bell Work session is a separate button that first shows each class's bell time and deadline.
// Templates, lesson numbering and CFU links stay in the Lesson Library.
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { lessonAction } from '@/app/actions/lessons'

export type Quick = { title: string; objectives: string; successCriteria: string; opening: string; agenda: string; assessments: string; announcements: string; resources: string; standards: string }
export type EditorClass = { id: string; label: string; version: number; current: Quick | null; bell: { ok: true; bell: string; deadline: string; closesAt: string; type: string } | { ok: false; reason: string } | null; sessionOpen: boolean }
export type Planned = { classId: string; label: string; title: string; fields: Quick }

const EMPTY: Quick = { title: '', objectives: '', successCriteria: '', opening: '', agenda: '', assessments: '', announcements: '', resources: '', standards: '' }
const same = (a: Quick | null, b: Quick | null) => JSON.stringify(a) === JSON.stringify(b)
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Indiana/Indianapolis' })
const TYPE: Record<string, string> = { standard: 'normal schedule', wednesday: 'Wednesday late start', delay: 'two-hour delay' }

export function DisplayEditor({ classes, planned, sixth, scopeText }: { classes: EditorClass[]; planned: Planned[]; sixth: boolean; scopeText: string }) {
  const router = useRouter()
  const all = classes.length > 1
  const shared = classes.every(c => same(c.current, classes[0].current)) ? classes[0].current : null
  const [f, setF] = useState<Quick>(shared ?? EMPTY)
  const [chosen, setChosen] = useState<Set<string>>(new Set(classes.map(c => c.id)))
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [preview, setPreview] = useState(false)
  const [pending, start] = useTransition()
  const targets = classes.filter(c => chosen.has(c.id))
  const names = targets.map(c => c.label).join(', ')
  const set = (k: keyof Quick) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }))

  const run = (bell: boolean) => {
    if (!f.title.trim()) { setMsg({ t: 'Enter a lesson title.', err: true }); return }
    if (!targets.length) { setMsg({ t: 'Choose at least one class period.', err: true }); return }
    if (bell) {
      const lines = targets.map(c => c.sessionOpen ? `${c.label}: a session is already open today (its question stays as published)` : c.bell?.ok ? `${c.label}: bell ${time(c.bell.bell)}, on time until ${time(c.bell.deadline)}, late until ${time(c.bell.closesAt)}` : `${c.label}: ${c.bell?.reason ?? 'no bell times'}`)
      if (!confirm(`Save the display and open today's written Bell Work for:\n\n${lines.join('\n')}\n\nContinue?`)) return
    } else if (all && !confirm(`Update the projector display for ${names}?\n\nBell Work sessions, submissions, templates and pacing plans are not changed.`)) return
    start(async () => {
      const payload = { targets: targets.map(c => ({ classroomId: c.id, version: c.version })), fields: f }
      const r = await lessonAction(bell ? 'quick-bell' : 'quick', payload)
      if (!r.ok) { setMsg({ t: r.error, err: true }); return }
      setMsg({ t: bell ? `Display saved and Bell Work opened for ${names}.` : `Display saved for ${names}. The projector updates within a few seconds. No Bell Work session was opened.` })
      router.refresh()
    })
  }

  return <section className="panel stack qd" aria-label="Customize display">
    {all && <fieldset className="qd-targets"><legend>Applies to</legend>
      {classes.map(c => <label key={c.id} className="check"><input type="checkbox" checked={chosen.has(c.id)} onChange={() => setChosen(s => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n })} /> {c.label}</label>)}
      {!shared && <p className="small muted">These periods show different content right now. Start from one:{' '}
        {classes.filter(c => c.current).map(c => <button key={c.id} type="button" className="btn xs ghost" onClick={() => setF(c.current!)}>{c.label}’s display</button>)}</p>}
    </fieldset>}
    {planned.length > 0 && <div className="row wrap qd-plan"><span className="small muted">Today’s plan:</span>
      {planned.map(p => <button key={p.classId} type="button" className="btn sm ghost" onClick={() => { setF(p.fields); setMsg({ t: `Filled from ${p.label}’s planned lesson. Edit anything, then Save Display.` }) }}>Fill from {all ? p.label + ': ' : ''}{p.title}</button>)}
    </div>}
    <form className="stack qd-form" onSubmit={e => { e.preventDefault(); run(false) }}>
      <label>Lesson title<input value={f.title} onChange={set('title')} required maxLength={300} placeholder="e.g. Loops and patterns" /></label>
      <label>{sixth ? 'Opening activity (Typing.com)' : 'Opening activity / Bell Work question'}<textarea rows={2} value={f.opening} onChange={set('opening')} /></label>
      <label>Learning objective<textarea rows={2} value={f.objectives} onChange={set('objectives')} /></label>
      <label>Success criteria <span className="dim">(one “I can…” per line)</span><textarea rows={3} value={f.successCriteria} onChange={set('successCriteria')} /></label>
      <label>Agenda: what we’re doing today<textarea rows={3} value={f.agenda} onChange={set('agenda')} /></label>
      <details className="qd-more" open={Boolean(f.assessments || f.announcements || f.resources || f.standards)}><summary>Assignments, announcements, resources, standards</summary>
        <label>Assignments<textarea rows={2} value={f.assessments} onChange={set('assessments')} /></label>
        <label>Announcements<textarea rows={2} value={f.announcements} onChange={set('announcements')} /></label>
        <label>Resources<textarea rows={2} value={f.resources} onChange={set('resources')} /></label>
        <label>Standards <span className="dim">(one per line)</span><textarea rows={2} value={f.standards} onChange={set('standards')} /></label>
      </details>
      <div className="row wrap qd-actions">
        <button className="btn primary" disabled={pending}>{pending ? 'Saving…' : 'Save Display'}</button>
        <button type="button" className="btn ghost" onClick={() => setPreview(p => !p)} aria-expanded={preview}>{preview ? 'Hide preview' : 'Preview'}</button>
        {targets.map(c => <a key={c.id} className="btn ghost" href={`/display/lesson?c=${c.id}`} target="_blank" rel="noreferrer">{all ? c.label + ' projector' : 'Projector'} ↗</a>)}
      </div>
      <p className="small muted">Save Display changes only what the projector shows for {scopeText}. It does not open Bell Work, change submissions, or change your pacing plan or templates.</p>
    </form>
    {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status" aria-live="polite">{msg.t}</p>}
    {preview && <div className="qd-preview" aria-label="Display preview">
      <h3>{f.title || 'Lesson title'}</h3>
      {([['Opening', f.opening], ['Learning objective', f.objectives], ['Success looks like', f.successCriteria], ['Today’s plan', f.agenda], ['Assignments', f.assessments], ['Announcements', f.announcements], ['Resources', f.resources], ['Standards', f.standards]] as const).filter(([, v]) => v.trim()).map(([k, v]) => <section key={k}><h4>{k}</h4><p className="et-pre">{v}</p></section>)}
    </div>}
    {!sixth && <section className="qd-bell stack" aria-label="Written Bell Work">
      <h3>Written Bell Work (optional)</h3>
      <ul className="qd-bells">{targets.map(c => <li key={c.id}><strong>{c.label}</strong>{' '}
        {c.sessionOpen ? <span>Session already open today</span> : c.bell?.ok ? <span>Bell {time(c.bell.bell)} · on time until <strong>{time(c.bell.deadline)}</strong> · late until {time(c.bell.closesAt)} <span className="dim">({TYPE[c.bell.type] ?? c.bell.type})</span></span> : <span className="dim">{c.bell?.reason ?? 'No bell times configured'}</span>}</li>)}</ul>
      <div className="row"><button type="button" className="btn" disabled={pending || !f.opening.trim()} onClick={() => run(true)}>Save &amp; open today’s Bell Work</button></div>
      <p className="small muted">Students answer the question above. Opens 15 minutes before the bell; on time until 3 minutes after it; late until class ends. A session already opened keeps its question and deadlines.</p>
    </section>}
  </section>
}
