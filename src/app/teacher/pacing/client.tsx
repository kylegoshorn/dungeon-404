'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createPlanAction, pacingAction, loadEntryAction, publishEntryAction } from '@/app/actions/curriculum'
import { OPENING_LABEL, isWritten, type OpeningMode } from '@/lib/curriculum/opening'
import { publicLesson, type LessonInput } from '@/lib/classroom/lesson-model'
import { LessonDisplay } from '@/components/lesson-display'

const fmt = (d: string | null) => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'No date (over capacity)'
type Row = any

export function CreatePlan({ classroomId, quarters, items, grade }: { classroomId: string; quarters: any[]; items: number; grade: string }) {
  const router = useRouter(), [busy, start] = useTransition(), [q, setQ] = useState(quarters[0]?.id ?? ''), [msg, setMsg] = useState('')
  return <div className="stack"><p>{items} {grade} grade curriculum rows are ready. The plan starts on the pacing guide’s dates; this class then moves at its own pace.</p>
    <label>Quarter<select value={q} onChange={e => setQ(e.target.value)}>{quarters.map(x => <option key={x.id} value={x.id}>{x.name} ({x.starts_on} – {x.ends_on})</option>)}</select></label>
    <button className="btn primary" disabled={busy || !q} onClick={() => start(async () => { const r = await createPlanAction(classroomId, q); if (r.ok) router.refresh(); else setMsg(r.error) })}>Create this class’s pacing plan</button>
    {msg && <p className="notice err">{msg}</p>}</div>
}

const opening = (r: Row): OpeningMode => (r.opening_mode ?? (r.kind === 'flex' ? 'none' : 'none')) as OpeningMode
function statusOf(r: Row) { return r.status !== 'planned' ? r.status : r.published_at ? 'published' : 'planned' }

export function PacingClient({ classroomId, className, grade, day, isToday, plan, rows, standing, calendar, displayVersion }: {
  classroomId: string; className: string; grade: string; day: string; isToday: boolean; plan: { version: number; quarter: string }; rows: Row[]; standing: any; calendar: any; displayVersion: number
}) {
  const router = useRouter(), [busy, start] = useTransition()
  const [pending, setPending] = useState<{ op: any; title: string; preview: any; version: number } | null>(null)
  const [confirm, setConfirm] = useState(false), [msg, setMsg] = useState('')
  const [prepared, setPrepared] = useState<{ entry: Row; draft: LessonInput; version: number } | null>(null)
  const byId = new Map(rows.map(r => [r.id, r]))
  const live = rows.filter(r => r.status !== 'skipped')
  const today: Row[] = standing.today.map((e: any) => byId.get(e.id))
  const count = (f: (r: Row) => boolean) => live.filter(f).length

  const preview = (op: any, title: string) => start(async () => {
    setMsg(''); setConfirm(false)
    const r = await pacingAction(classroomId, op, { apply: false })
    if (!r.ok) { setMsg(r.error); return }
    setPending({ op, title, preview: (r.data as any).preview, version: (r.data as any).version })
  })
  const apply = () => pending && start(async () => {
    const r = await pacingAction(classroomId, pending.op, { apply: true, version: pending.version, confirm })
    if (!r.ok) { setMsg(r.error); return }
    setPending(null); setMsg(`${pending.title}: applied.`); router.refresh()
  })
  const prepare = (entry: Row, mode: 'automatic' | 'customized') => start(async () => {
    setMsg('')
    const r = await loadEntryAction(classroomId, entry.id, mode, prepared?.version ?? displayVersion)
    if (!r.ok) { setMsg(r.error); return }
    const d = r.data as any
    if (mode === 'customized') { router.push(`/teacher/lessons?c=${classroomId}`); return }
    setPrepared({ entry, draft: d.draft, version: d.version })
  })
  const publish = () => prepared && start(async () => {
    const r = await publishEntryAction(classroomId, prepared.entry.id, prepared.version, day)
    if (!r.ok) { setMsg(r.error); return }
    const d = r.data as any
    setMsg(d.sessionId ? `Published. Bell Work is open for ${className}; the on-time deadline is ${new Date(d.deadline).toLocaleTimeString('en-US', { timeZone: 'America/Indiana/Indianapolis', hour: 'numeric', minute: '2-digit' })} school time.`
      : `Published. ${OPENING_LABEL[d.openingMode as OpeningMode] ?? 'No written Bell Work'}: no Bell Work session was created, so nothing can be missing.`)
    setPrepared(null); router.refresh()
  })

  const Today = ({ r }: { r: Row }) => {
    const mode = opening(r), st = statusOf(r)
    return <div className="stack">
      <div className="kicker">{r.day_number ? `Day ${r.day_number}` : r.kind === 'flex' ? 'Flex day' : r.kind} · {r.world || 'No world listed'}</div>
      <h2>{r.item_title ?? r.label}</h2>
      {r.location && <p><span className="location">📍 Today: {r.location}</span></p>}
      <p><strong>{OPENING_LABEL[mode]}</strong>{mode === 'typing' && ' · 3 minutes today'}{r.opening_routine && mode !== 'typing' ? ` · ${r.opening_routine}` : ''}</p>
      {isWritten(mode) && <p className="small">Q: {r.bell_work || <span className="warn-text">The question is blank. Add it in the Lesson Library before publishing.</span>}</p>}
      {r.objective && <p className="small muted">Objective: {r.objective}</p>}
      {r.assessment && <p className="small">Assignment: {r.assessment}</p>}
      <div className="row">
        {st === 'planned' && <><button className="btn primary" disabled={busy} onClick={() => prepare(r, 'automatic')}>Preview display</button>
          <button className="btn" disabled={busy} onClick={() => prepare(r, 'customized')}>Customize first (temporary edits)</button></>}
        {st === 'published' && <span className="badge published">Published</span>}
        {st !== 'completed' && st !== 'skipped' && <button className="btn ghost" disabled={busy} onClick={() => preview({ op: 'complete', id: r.id, on: day }, `Mark “${r.label}” complete`)}>Mark complete</button>}
        {st === 'completed' && <span className="badge completed">Completed {r.completed_on}</span>}
      </div>
    </div>
  }

  return <div className="stack">
    <div className="cards">
      <div className="card"><div className="kicker">{plan.quarter}</div><strong className="big">{count(r => r.day_number != null || r.origin !== 'curriculum')}</strong><span>planned lessons and days</span>
        <small>{count(r => r.status === 'completed')} completed · {count(r => r.status === 'planned')} remaining · {rows.length - live.length} skipped</small></div>
      <div className="card"><div className="kicker">Flexible days</div><strong className="big">{count(r => r.kind === 'flex')}</strong><span>flex</span>
        <small>{count(r => r.kind === 'makeup')} makeup · {count(r => r.kind === 'review')} review · {count(r => (r.tags ?? []).includes('optional'))} optional project</small></div>
      <div className="card"><div className="kicker">Pace on {fmt(day)}</div><strong className="big">{standing.behind ? `${standing.behind} behind` : standing.ahead ? `${standing.ahead} ahead` : 'On pace'}</strong>
        <small>Behind = earlier planned days not yet completed or published. Nothing completes automatically.</small></div>
      <div className="card"><div className="kicker">Calendar</div><strong className="big">{calendar.dates.length}</strong><span>instructional days</span><small>{calendar.daysOff.length} days off{calendar.extra.length ? ` (${calendar.extra.length} for this class only)` : ''}</small></div>
    </div>

    <section className="panel today stack" aria-label="Today’s lesson">
      <div className="row spread"><h2 style={{ fontSize: '1.1rem', textTransform: 'uppercase' }}>{isToday ? 'Today' : 'Viewing'} · {fmt(day)}</h2>
        <form className="row" action="/teacher/pacing"><input type="hidden" name="c" value={classroomId} /><label>Date<input type="date" name="d" defaultValue={day} /></label><button className="btn ghost">View</button></form></div>
      {today.length ? today.map(r => <Today key={r.id} r={r} />) : <p>{calendar.dates.includes(day) ? <><strong>Open flex day.</strong> No lesson is planned for this date, so it is free for makeup, review or extension. To schedule something, use <em>Insert … day after</em> on the day before.</> : 'No lesson is planned for this date (not an instructional day).'}</p>}
      {prepared && <div className="stack panel"><h3>Preview: exactly what the projector and student devices will show</h3>
        <LessonDisplay lesson={publicLesson(prepared.draft)} />
        <div className="row"><button className="btn primary" disabled={busy} onClick={publish}>{isWritten((prepared.draft.body.openingMode ?? 'written-required') as OpeningMode) ? 'Publish Display + Bell Work' : 'Publish display (no written Bell Work)'}</button>
          <button className="btn ghost" onClick={() => setPrepared(null)}>Cancel</button><Link className="btn ghost" href={`/display/lesson?c=${classroomId}`} target="_blank">Open projector</Link></div></div>}
      <div className="row small muted">
        {standing.previous && <span>Previous: {fmt(standing.previous.plannedDate)} · {standing.previous.label} ({standing.previous.status})</span>}
        {standing.next && <span>Next: {fmt(standing.next.plannedDate)} · {standing.next.label}</span>}
      </div>
    </section>

    {pending && <section className="panel stack" aria-live="polite"><h2>Preview: {pending.title}</h2>
      {pending.preview.changes.length ? <><p>{pending.preview.changes.length} date change{pending.preview.changes.length > 1 ? 's' : ''}:</p>
        <ul className="changes">{pending.preview.changes.map((c: any) => <li key={c.id}>{c.label}: {c.before ? fmt(c.before) : 'new'} → {fmt(c.after)}</li>)}</ul></> : <p>No dates change.</p>}
      {pending.preview.warnings.map((w: string, i: number) => <p key={i} className="notice warn">{w}</p>)}
      {pending.op.op === 'skip' && <label className="check"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} />I want to skip this lesson. It stays in the history as skipped.</label>}
      <div className="row"><button className="btn primary" disabled={busy || (pending.op.op === 'skip' && !confirm)} onClick={apply}>Apply</button><button className="btn ghost" onClick={() => setPending(null)}>Cancel</button></div>
    </section>}
    {msg && <p className="notice" role="status">{msg}</p>}

    <section className="panel stack"><div className="row spread"><h2>Pacing plan · {className}</h2>
      <ClosureForm onPreview={d => preview({ op: 'closure', date: d }, `Close ${fmt(d)} for this class`)} /></div>
      <div className="table-wrap"><table><thead><tr><th>Date</th><th>Lesson / Activity</th><th className="hide-narrow">Opening</th><th>Status</th><th>Change</th></tr></thead><tbody>
        {rows.map(r => <PlanRow key={r.id} r={r} day={day} busy={busy} preview={preview} dates={calendar.dates} />)}
      </tbody></table></div>
    </section>
  </div>
}

function ClosureForm({ onPreview }: { onPreview: (d: string) => void }) {
  const [d, setD] = useState('')
  return <div className="row"><label>Closure / snow day<input type="date" value={d} onChange={e => setD(e.target.value)} /></label><button className="btn ghost" disabled={!d} onClick={() => onPreview(d)}>Preview shift</button></div>
}

function PlanRow({ r, day, busy, preview, dates }: { r: Row; day: string; busy: boolean; preview: (op: any, title: string) => void; dates: string[] }) {
  const [op, setOp] = useState(''), [to, setTo] = useState(r.planned_date ?? ''), st = statusOf(r), locked = st !== 'planned'
  const optional = (r.tags ?? []).includes('optional') && r.kind !== 'flex'
  const go = () => {
    const title = r.label
    if (op === 'repeat') preview({ op: 'repeat', id: r.id }, `Repeat “${title}”`)
    else if (op === 'postpone') preview({ op: 'postpone', id: r.id }, `Postpone “${title}” one day`)
    else if (op === 'skip') preview({ op: 'skip', id: r.id }, `Skip “${title}”`)
    else if (op === 'to-flex') preview({ op: 'to-flex', id: r.id }, `Use “${title}” as a flex day`)
    else if (op === 'move' && to) preview({ op: 'move', id: r.id, to }, `Move “${title}” to ${fmt(to)}`)
    else if (op.startsWith('insert-')) preview({ op: 'insert', afterId: r.id, kind: op.slice(7), label: '' }, `Insert a ${op.slice(7)} day after “${title}”`)
    else if (op === 'complete') preview({ op: 'complete', id: r.id, on: day }, `Mark “${title}” complete`)
  }
  return <tr className={(r.planned_date === day ? 'is-today ' : '') + (locked ? 'is-done' : '')}>
    <td>{fmt(r.planned_date)}</td>
    <td>{r.item_id ? <a href={`/teacher/curriculum/item?id=${r.item_id}`}><strong>{r.label}</strong></a> : <strong>{r.label}</strong>}{r.location && <div className="small"><span className="badge">📍 {r.location}</span></div>}{r.origin !== 'curriculum' && <div className="muted small">{r.origin === 'repeat' ? 'Repeat' : 'Inserted'}</div>}</td>
    <td className="hide-narrow small">{r.opening_mode ? OPENING_LABEL[r.opening_mode as OpeningMode] : '—'}</td>
    <td><span className={'badge ' + st}>{st}</span></td>
    <td><div className="row-actions"><select aria-label={`Change ${r.label}`} value={op} onChange={e => setOp(e.target.value)} disabled={busy}>
      <option value="">Choose…</option>
      {!locked && <option value="complete">Mark complete</option>}
      <option value="repeat">Repeat next day</option>
      {!locked && <><option value="postpone">Postpone one day</option><option value="move">Move to a date…</option><option value="skip">Skip…</option></>}
      {!locked && optional && <option value="to-flex">Not needed → flex day</option>}
      <option value="insert-flex">Insert flex day after</option><option value="insert-makeup">Insert makeup day after</option><option value="insert-review">Insert review day after</option>
    </select>{op === 'move' && <select aria-label="Move to date" value={to} onChange={e => setTo(e.target.value)}>{dates.map(d => <option key={d} value={d}>{fmt(d)}</option>)}</select>}
      <button className="btn" disabled={busy || !op} onClick={go}>Preview</button></div></td>
  </tr>
}
