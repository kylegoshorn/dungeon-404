'use client'
// Today's paced lesson: review → preview display → publish display (+ Bell Work) → mark complete.
// Shared by Class Pacing and Today's Classroom so both screens run exactly the same actions.
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { pacingAction, loadEntryAction, publishEntryAction } from '@/app/actions/curriculum'
import { OPENING_LABEL, isWritten, type OpeningMode } from '@/lib/curriculum/opening'
import { publicLesson, type LessonInput } from '@/lib/classroom/lesson-model'
import { LessonDisplay } from '@/components/lesson-display'
import { statusOf } from '@/lib/curriculum/entry-status'

type Row = any
export const fmtDay = (d: string | null) => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'No date (over capacity)'
const opening = (r: Row): OpeningMode => (r.opening_mode ?? 'none') as OpeningMode
const clock = (d: string) => new Date(d).toLocaleTimeString('en-US', { timeZone: 'America/Indiana/Indianapolis', hour: 'numeric', minute: '2-digit' })

export function TodayLesson({ classroomId, className, day, today, standing, displayVersion, compact = false }: {
  classroomId: string; className: string; day: string; today: Row[]; standing: any; displayVersion: number; compact?: boolean
}) {
  const router = useRouter(), [busy, start] = useTransition()
  const [prepared, setPrepared] = useState<{ entry: Row; draft: LessonInput; version: number } | null>(null)
  const [pending, setPending] = useState<{ entry: Row; preview: any; version: number } | null>(null)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)

  const prepare = (entry: Row, mode: 'automatic' | 'customized') => start(async () => {
    setMsg(null)
    const r = await loadEntryAction(classroomId, entry.id, mode, prepared?.version ?? displayVersion)
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    const d = r.data as any
    if (mode === 'customized') { router.push(`/teacher/bell-display?tab=customize&c=${classroomId}`); return }
    setPrepared({ entry, draft: d.draft, version: d.version })
  })
  const publish = () => prepared && start(async () => {
    const r = await publishEntryAction(classroomId, prepared.entry.id, prepared.version, day)
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    const d = r.data as any
    setMsg({ t: d.sessionId ? `Published for ${className}. Bell Work is open; the on-time deadline is ${clock(d.deadline)} school time.`
      : `Published for ${className}. ${OPENING_LABEL[d.openingMode as OpeningMode] ?? 'No written Bell Work'}: no Bell Work session was created, so nothing can be missing.` })
    setPrepared(null); router.refresh()
  })
  const previewComplete = (entry: Row) => start(async () => {
    setMsg(null)
    const r = await pacingAction(classroomId, { op: 'complete', id: entry.id, on: day }, { apply: false })
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setPending({ entry, preview: (r.data as any).preview, version: (r.data as any).version })
  })
  const applyComplete = () => pending && start(async () => {
    const r = await pacingAction(classroomId, { op: 'complete', id: pending.entry.id, on: day }, { apply: true, version: pending.version, confirm: false })
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setMsg({ t: `“${pending.entry.label}” marked complete for ${className}. Later lessons keep their dates unless shown above.` })
    setPending(null); router.refresh()
  })

  return <div className="stack today-lesson">
    {today.length ? today.map(r => {
      const mode = opening(r), st = statusOf(r)
      return <article key={r.id} className="stack">
        <div className="kicker">{r.day_number ? `Day ${r.day_number}` : r.kind === 'flex' ? 'Flex day' : r.kind} · {r.world || 'No world listed'}</div>
        <h2>{r.item_title ?? r.label}</h2>
        {r.location && <p><span className="location">📍 Today: {r.location}</span></p>}
        <p><strong>{OPENING_LABEL[mode]}</strong>{mode === 'typing' && ' · 3 minutes today'}{r.opening_routine && mode !== 'typing' ? ` · ${r.opening_routine}` : ''}</p>
        {isWritten(mode) && <p className="small">Q: {r.bell_work || <span className="warn-text">The question is blank. Add it in the Lesson Library before publishing.</span>}</p>}
        {r.objective && <p className={compact ? '' : 'small muted'}><strong>Objective:</strong> {r.objective}</p>}
        {r.assessment && <p className="small">Assignment: {r.assessment}</p>}
        <div className="row">
          {st === 'planned' && <><button className="btn primary" disabled={busy} onClick={() => prepare(r, 'automatic')}>Preview display</button>
            <button className="btn" disabled={busy} onClick={() => prepare(r, 'customized')}>Customize first (temporary edits)</button></>}
          {st === 'published' && <span className="badge published">Published</span>}
          {st !== 'completed' && st !== 'skipped' && <button className="btn ghost" disabled={busy} onClick={() => previewComplete(r)}>Mark complete…</button>}
          {st === 'completed' && <span className="badge completed">Completed {r.completed_on}</span>}
        </div>
      </article>
    }) : <p><strong>No lesson is planned for {fmtDay(day)}.</strong> Open Class Pacing to use this day for makeup, review or extension.</p>}

    {prepared && <div className="stack panel"><h3>Preview: exactly what the projector and student devices will show</h3>
      <LessonDisplay lesson={publicLesson(prepared.draft)} />
      <div className="row"><button className="btn primary" disabled={busy} onClick={publish}>{isWritten((prepared.draft.body.openingMode ?? 'written-required') as OpeningMode) ? `Publish Display + Bell Work to ${className}` : `Publish display to ${className} (no written Bell Work)`}</button>
        <button className="btn ghost" onClick={() => setPrepared(null)}>Cancel</button><Link className="btn ghost" href={`/display/lesson?c=${classroomId}`} target="_blank">Open projector</Link></div></div>}

    {pending && <div className="stack panel" aria-live="polite"><h3>Confirm: mark “{pending.entry.label}” complete for {className}?</h3>
      {pending.preview.changes.length ? <><p>{pending.preview.changes.length} date change{pending.preview.changes.length > 1 ? 's' : ''}:</p>
        <ul className="changes">{pending.preview.changes.map((c: any) => <li key={c.id}>{c.label}: {c.before ? fmtDay(c.before) : 'new'} → {fmtDay(c.after)}</li>)}</ul></> : <p>No other lesson dates change.</p>}
      {pending.preview.warnings.map((w: string, i: number) => <p key={i} className="notice warn">{w}</p>)}
      <div className="row"><button className="btn primary" disabled={busy} onClick={applyComplete}>Yes, mark complete</button><button className="btn ghost" onClick={() => setPending(null)}>Cancel</button></div></div>}

    {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
    <div className="row small muted lesson-neighbors">
      {standing?.previous && <span>Previous: {fmtDay(standing.previous.plannedDate)} · {standing.previous.label} ({standing.previous.status})</span>}
      {standing?.next && <span>Next: {fmtDay(standing.next.plannedDate)} · {standing.next.label}</span>}
    </div>
  </div>
}
