'use client'
// The Anarchist's Cookbook (Phase D). Sequence (drag, keyboard, up/down), filters, lesson editor with private notes on top,
// save scopes, classroom preview, undo and backups. Every change is previewed or version-checked on the server.
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import * as A from '@/app/actions/cookbook'
import { NOTE_FIELDS, SCOPE_LABEL, moveItem, hasNotes, type LessonNotes, type ReorderScope, type SaveScope } from '@/lib/cookbook/model'
import { sectionsOf, type LessonFields } from '@/lib/curriculum/lesson-edit-model'

type Row = { entryId: string; position: number; itemId: string | null; key: string | null; kind: string; origin: string; title: string; plannedDate: string | null; week: number | null; world: number | null;
  worldName: string; status: string; movable: boolean; hasNotes: boolean; quarterVersion: boolean; past: boolean }
type Data = { grade: string; today: string; quarter: { id: string; name: string; start: string; end: string } | null; consistent: boolean; classes: { id: string; name: string; version: number }[]
  sequence: Row[]; master: { id: string; key: string; sequence: number; kind: string; title: string; world: string; hasNotes: boolean }[]
  notes: Record<string, { notes: LessonNotes; version: number; updatedAt: string }>; history: { id: string; scope: string; created_at: string; undone_at: string | null; undo_of: string | null; moved: number }[] }
type Lesson = { id: string; grade: string; key: string; version: number; title: string; fields: LessonFields; quarter: { quarterId: string; version: number; fields: LessonFields } | null; quarterId: string | null
  notes: LessonNotes; notesVersion: number; reflections: { id: string; taught_on: string; body: string; classroom: string | null }[]; links: { kind: string; label: string; url: string | null }[]; openingMode: string }
type Preview = { token: string; changed: boolean; scope: string; moved: number; classes: { id: string; name: string; changes: { label: string; before: string | null; after: string | null }[]; overflow: number }[]; sequence: { id: string; title: string; before: number; after: number }[] }

const STATUS: Record<string, string> = { planned: 'Planned', published: 'Published', completed: 'Taught', skipped: 'Skipped' }
const fmt = (d: string | null) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'No date'
const REORDER_SCOPE: Record<ReorderScope, string> = {
  quarter: 'This quarter only (all my classes in this grade)',
  permanent: 'Permanent curriculum only (future quarters and years)',
  both: 'Both: this quarter and the permanent curriculum',
}
const FIELD_LABELS: [keyof LessonFields, string, boolean][] = [
  ['title', 'Lesson title', false], ['objective', 'Learning objective', false], ['successCriteria', 'Success criteria', false], ['opening', 'Bell Work question / opening', false],
  ['expectedAnswer', 'Expected answer', true], ['gradingGuidance', 'Grading guidance', true], ['agenda', 'Today’s plan / agenda', false], ['turnIn', 'Assignments / Turn In', false],
  ['resources', 'Resources and links', false], ['standards', 'Standards', false], ['location', 'Location (e.g. Lab)', false], ['teacherNotes', 'Lesson teacher notes (from the workbook)', true],
]

export function Cookbook({ data, classes, initialLesson }: { data: Data; classes: { id: string; name: string }[]; initialLesson: string | null }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [world, setWorld] = useState<number | 0>(0)
  const [week, setWeek] = useState<number | 0>(0)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState<string[]>(() => data.sequence.map(s => s.entryId))
  const [scope, setScope] = useState<ReorderScope>('quarter')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [undo, setUndo] = useState<{ id: string; p: Preview } | null>(null)
  const [selected, setSelected] = useState<string | null>(initialLesson ?? data.sequence.find(s => s.plannedDate && s.plannedDate >= data.today && s.itemId)?.itemId ?? data.sequence.find(s => s.itemId)?.itemId ?? null)
  useEffect(() => { setOrder(data.sequence.map(s => s.entryId)); setPreview(null) }, [data])

  const byId = useMemo(() => new Map(data.sequence.map(s => [s.entryId, s])), [data])
  const rows = order.map(id => byId.get(id)!).filter(Boolean)
  const dirty = order.some((id, i) => id !== data.sequence[i]?.entryId)
  const firstMovable = rows.findIndex(r => r.movable)
  const shown = rows.filter(r => (!world || r.world === world) && (!week || r.week === week) && (!status || r.status === status)
    && (!query.trim() || `${r.title} ${r.key ?? ''} ${r.kind}`.toLowerCase().includes(query.trim().toLowerCase())))
  const filtered = Boolean(world || week || status || query.trim())

  const say = (r: { ok: boolean; error?: string }, ok: string) => setMsg(r.ok ? { kind: 'ok', text: ok } : { kind: 'err', text: r.error ?? 'Something went wrong.' })
  function move(entryId: string, delta: number) {
    const i = order.indexOf(entryId), j = i + delta
    if (j < firstMovable || j < 0 || j >= order.length || !byId.get(entryId)?.movable) return
    setOrder(moveItem(order, i, j)); setPreview(null)
  }
  function moveTo(entryId: string, j: number) {
    const i = order.indexOf(entryId)
    if (i < 0 || !byId.get(entryId)?.movable) return
    setOrder(moveItem(order, i, Math.max(firstMovable, Math.min(order.length - 1, j)))); setPreview(null)
  }
  function doPreview() {
    start(async () => {
      const r = await A.previewReorderAction(data.grade, scope, order.slice(firstMovable))
      if (r.ok) { setPreview(r.data as Preview); setMsg(null) } else say(r, '')
    })
  }
  function doSave() {
    if (!preview) return
    start(async () => {
      const r = await A.saveReorderAction(data.grade, scope, order.slice(firstMovable), preview.token)
      say(r, 'New order saved. You can undo it from Recent sequence changes.'); if (r.ok) { setPreview(null); router.refresh() }
    })
  }

  return (
    <div className="cb-layout">
      {msg && <p className={`notice ${msg.kind === 'ok' ? 'ok' : 'warn'}`} role="status">{msg.text}</p>}
      {!data.consistent && <p className="notice warn">Your class plans for this grade differ (for example a flex day added to one period). The sequence shown is {data.classes[0]?.name}. Reorder is blocked until the plans match; adjust them in Class Pacing.</p>}
      {!data.classes.length && <p className="notice warn">No pacing plans for this grade yet. Import the pacing guide and create class plans first. The permanent curriculum is listed below.</p>}

      <section className="card cb-seq" aria-labelledby="cb-seq-h">
        <div className="cb-head"><h2 id="cb-seq-h">Lesson sequence {data.quarter && <small className="muted"> · {data.quarter.name} ({fmt(data.quarter.start)} – {fmt(data.quarter.end)})</small>}</h2>
          <span className="muted">{data.classes.map(c => c.name).join(' · ')}</span></div>
        <div className="cb-filters" role="search">
          <label>World<select value={world} onChange={e => setWorld(Number(e.target.value))}><option value={0}>All worlds</option>{[1, 2, 3].map(w => <option key={w} value={w}>World {w}</option>)}</select></label>
          <label>Week<select value={week} onChange={e => setWeek(Number(e.target.value))}><option value={0}>All weeks</option>{Array.from({ length: 9 }, (_, i) => i + 1).filter(w => !world || Math.ceil(w / 3) === world).map(w => <option key={w} value={w}>Week {w}</option>)}</select></label>
          <label>Status<select value={status} onChange={e => setStatus(e.target.value)}><option value="">Any status</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="cb-search">Search<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Title or curriculum ID" /></label>
        </div>
        {filtered && <p className="muted small">Filtered view: {shown.length} of {rows.length}. Clear filters to drag; up/down buttons still work.</p>}
        <SequenceList rows={shown} all={rows} canDrag={!filtered && data.consistent} firstMovable={firstMovable} selected={selected} onSelect={setSelected} onMove={move} onMoveTo={moveTo} today={data.today} />
        {dirty && (
          <div className="cb-reorder card" role="region" aria-label="Unsaved new order">
            <strong>New order (not saved yet)</strong>
            <fieldset className="cb-scope"><legend>Where should this order apply?</legend>
              {(Object.keys(REORDER_SCOPE) as ReorderScope[]).map(s => <label key={s}><input type="radio" name="cb-scope" checked={scope === s} onChange={() => { setScope(s); setPreview(null) }} /> {REORDER_SCOPE[s]}</label>)}
            </fieldset>
            <p className="muted small">Lesson identities never change: Bell Work, expected answers, grading guidance, CFU links, resources, notes and student history stay with each lesson. Taught and published lessons stay where they are.</p>
            <div className="row">
              <button className="btn" onClick={doPreview} disabled={pending || !data.consistent}>Preview changes</button>
              <button className="btn primary" onClick={doSave} disabled={pending || !preview}>Save new order</button>
              <button className="btn ghost" onClick={() => { setOrder(data.sequence.map(s => s.entryId)); setPreview(null) }} disabled={pending}>Discard</button>
            </div>
            {preview && <PreviewView p={preview} />}
          </div>
        )}
        {data.history.length > 0 && (
          <details className="cb-history"><summary>Recent sequence changes ({data.history.length})</summary>
            <ul>{data.history.map(h => <li key={h.id}><span>{new Date(h.created_at).toLocaleString()} · {h.scope === 'quarter' ? 'This quarter' : h.scope === 'permanent' ? 'Permanent' : 'Quarter + permanent'} · {h.moved} moved</span>
              {h.undone_at ? <em className="muted"> undone</em> : <button className="btn ghost small" disabled={pending} onClick={() => start(async () => { const r = await A.previewUndoAction(h.id); if (r.ok) setUndo({ id: h.id, p: r.data as Preview }); else say(r, '') })}>Undo…</button>}</li>)}</ul>
            {undo && <div className="card cb-undo"><strong>Undo this change?</strong><PreviewView p={undo.p} />
              <div className="row"><button className="btn primary" disabled={pending} onClick={() => start(async () => { const r = await A.undoReorderAction(undo.id, undo.p.token); say(r, 'Change undone.'); setUndo(null); if (r.ok) router.refresh() })}>Confirm undo</button>
                <button className="btn ghost" onClick={() => setUndo(null)}>Keep it</button></div></div>}
          </details>
        )}
      </section>

      {selected && <LessonEditor key={selected} itemId={selected} grade={data.grade} classes={classes} onSaved={() => router.refresh()} />}

      <BackupPanel grade={data.grade} />
    </div>
  )
}

function PreviewView({ p }: { p: Preview }) {
  if (!p.changed && !p.sequence.length) return <p className="muted">Nothing would change.</p>
  return (
    <div className="cb-preview" aria-live="polite">
      {p.classes.map(c => <div key={c.id}><strong>{c.name}</strong> · {c.changes.length} date{c.changes.length === 1 ? '' : 's'} change{c.overflow ? ` · ${c.overflow} no longer fit before the quarter ends` : ''}
        <ul>{c.changes.slice(0, 12).map((x, i) => <li key={i}>{x.label}: {fmt(x.before)} → {fmt(x.after)}</li>)}{c.changes.length > 12 && <li>…and {c.changes.length - 12} more</li>}</ul></div>)}
      {p.sequence.length > 0 && <div><strong>Permanent curriculum order</strong><ul>{p.sequence.slice(0, 12).map(s => <li key={s.id}>{s.title}: #{s.before} → #{s.after}</li>)}</ul></div>}
    </div>
  )
}

function SequenceList({ rows, all, canDrag, firstMovable, selected, onSelect, onMove, onMoveTo, today }: { rows: Row[]; all: Row[]; canDrag: boolean; firstMovable: number; selected: string | null
  onSelect: (id: string) => void; onMove: (id: string, d: number) => void; onMoveTo: (id: string, j: number) => void; today: string }) {
  const list = useRef<HTMLOListElement>(null)
  const [drag, setDrag] = useState<{ id: string; over: number; from: number } | null>(null)
  const [live, setLive] = useState('')
  function indexAt(y: number) {
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[data-entry]') ?? [])]
    for (let i = 0; i < items.length; i++) { const r = items[i].getBoundingClientRect(); if (y < r.top + r.height / 2) return i }
    return items.length - 1
  }
  return (
    <>
      <p className="sr-only" aria-live="assertive">{live}</p>
      <ol className="cb-list" ref={list}>
        {rows.map(r => {
          const idx = all.findIndex(x => x.entryId === r.entryId)
          const isToday = r.plannedDate === today
          return (
            <li key={r.entryId} data-entry={r.entryId} className={`cb-row ${r.movable ? '' : 'frozen'} ${selected === r.itemId ? 'sel' : ''} ${drag?.id === r.entryId ? 'dragging' : ''} ${drag && drag.over === idx && drag.id !== r.entryId ? 'drop' : ''} ${isToday ? 'today' : ''}`}>
              {r.movable && canDrag
                ? <button className="cb-handle" aria-label={`Move ${r.title}. Use arrow keys to move up or down.`} title="Drag to reorder (or use arrow keys)"
                    onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onMove(r.entryId, e.key === 'ArrowUp' ? -1 : 1); setLive(`${r.title} moved ${e.key === 'ArrowUp' ? 'up' : 'down'}`); requestAnimationFrame(() => (document.querySelector(`[data-entry="${r.entryId}"] .cb-handle`) as HTMLElement | null)?.focus()) } }}
                    onPointerDown={e => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setDrag({ id: r.entryId, over: idx, from: e.clientY }) }}
                    onPointerMove={e => { if (drag?.id === r.entryId) setDrag({ ...drag, over: Math.max(firstMovable, indexAt(e.clientY)) }) }}
                    onPointerUp={e => { // Where the pointer is now: after a quick release, the last drawn position is one move behind.
                      const over = Math.max(firstMovable, indexAt(e.clientY)), dragged = Math.abs(e.clientY - (drag?.from ?? e.clientY)) > 6
                      if (drag?.id === r.entryId && dragged && over !== idx) { onMoveTo(r.entryId, over); setLive(`${r.title} moved to position ${over + 1}`) } setDrag(null) }}
                    onPointerCancel={() => setDrag(null)}>⠿</button>
                : <span className="cb-handle locked" aria-hidden="true">{r.movable ? '·' : '🔒'}</span>}
              <span className="cb-pos">{idx + 1}</span>
              <button className="cb-title" onClick={() => r.itemId && onSelect(r.itemId)} disabled={!r.itemId} aria-pressed={selected === r.itemId}>
                <span className="cb-name">{r.title}</span>
                <span className="cb-meta">{r.kind !== 'lesson' && <span className="tag">{r.kind}</span>}{r.key && <span className="muted">{r.key}</span>}</span>
              </button>
              <span className="cb-date">{isToday ? <strong>Today</strong> : fmt(r.plannedDate)}{r.week && <small> · W{r.week}</small>}</span>
              <span className={`cb-status s-${r.status}`}>{STATUS[r.status] ?? r.status}</span>
              <span className="cb-flags">{r.hasNotes && <span className="tag" title="Has private notes">📝 Notes</span>}{r.quarterVersion && <span className="tag" title="Edited for this quarter">Q edit</span>}</span>
              {r.movable && <span className="cb-ud">
                <button className="btn ghost small" aria-label={`Move ${r.title} up`} disabled={idx <= firstMovable} onClick={() => onMove(r.entryId, -1)}>↑</button>
                <button className="btn ghost small" aria-label={`Move ${r.title} down`} disabled={idx >= all.length - 1} onClick={() => onMove(r.entryId, 1)}>↓</button></span>}
            </li>
          )
        })}
        {!rows.length && <li className="muted">No lessons match.</li>}
      </ol>
    </>
  )
}

function LessonEditor({ itemId, grade, classes, onSaved }: { itemId: string; grade: string; classes: { id: string; name: string }[]; onSaved: () => void }) {
  const [pending, start] = useTransition()
  const [l, setL] = useState<Lesson | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [notes, setNotes] = useState<LessonNotes>({})
  const [fields, setFields] = useState<LessonFields | null>(null)
  const [scope, setScope] = useState<SaveScope>('quarter')
  const [quarterChoice, setQuarterChoice] = useState<'apply' | 'keep' | ''>('')
  const [targets, setTargets] = useState<string[]>([])
  const [reflection, setReflection] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  const load = () => start(async () => {
    const r = await A.cookbookLessonAction(itemId)
    if (!r.ok) { setErr(r.error); return }
    const d = r.data as Lesson
    setL(d); setNotes(d.notes); setFields(d.quarter?.fields ?? d.fields); setErr(null)
  })
  useEffect(load, [itemId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <section className="card"><p className="notice warn">{err}</p></section>
  if (!l || !fields) return <section className="card cb-editor"><p className="muted">Loading lesson…</p></section>
  const notesDirty = JSON.stringify(notes) !== JSON.stringify(l.notes)
  const base = l.quarter?.fields ?? l.fields
  const changed = (Object.keys(fields) as (keyof LessonFields)[]).filter(k => (fields[k] ?? '') !== (base[k] ?? ''))
  const set = (k: keyof LessonFields, v: string) => setFields({ ...fields, [k]: v })
  const sections = sectionsOf({ openingMode: l.openingMode, bellWork: fields.opening, opening: fields.opening, agenda: fields.agenda, successCriteria: fields.successCriteria, standards: fields.standards, turnIn: fields.turnIn, typingReminder: grade === '6th' ? fields.opening || 'Typing.com' : undefined }, grade)

  function saveNotes() {
    start(async () => {
      const r = await A.saveNotesAction(l!.key, notes, l!.notesVersion)
      if (r.ok) { setMsg('Private notes saved.'); load(); onSaved() } else setMsg(r.error)
    })
  }
  function saveLesson() {
    if (scope === 'permanent' && l!.quarter && !quarterChoice) { setMsg('Choose whether this quarter’s version should follow the permanent change.'); return }
    if (scope === 'today' && !targets.length) { setMsg('Choose at least one class for today.'); return }
    start(async () => {
      const version = scope === 'permanent' ? l!.version : scope === 'quarter' ? (l!.quarter?.version ?? 0) : 0
      const r = await A.saveLessonAction({ itemId, scope, fields, version, targets: targets.map(id => ({ classroomId: id, version: 0 })), quarterChoice: quarterChoice || 'apply' })
      if (r.ok) { setMsg(`Saved: ${SCOPE_LABEL[scope]}.`); setShowPreview(false); load(); onSaved() } else setMsg(r.error)
    })
  }

  return (
    <section className="card cb-editor" aria-labelledby="cb-ed-h">
      <div className="cb-head"><h2 id="cb-ed-h">{l.title}</h2><span className="muted">{l.key} · v{l.version}{l.quarter ? ' · has a this-quarter version' : ''}</span></div>
      {msg && <p className="notice" role="status">{msg}</p>}

      <div className="cb-private" aria-labelledby="cb-notes-h">
        <h3 id="cb-notes-h">🔒 Private teaching notes <small>Only you see these. Never shown to students, on the projector or in shareable exports. Avoid student names.</small></h3>
        <div className="cb-notes">
          {NOTE_FIELDS.map(([k, label]) => <label key={k}>{label}<textarea rows={k === 'reminders' ? 3 : 2} value={notes[k] ?? ''} maxLength={6000} onChange={e => setNotes({ ...notes, [k]: e.target.value })} /></label>)}
        </div>
        <div className="row"><button className="btn primary" disabled={pending || !notesDirty} onClick={saveNotes}>Save private notes</button>{!hasNotes(l.notes) && <span className="muted small">No notes yet for this lesson.</span>}</div>
        <details className="cb-reflect"><summary>After teaching: quick reflection ({l.reflections.length})</summary>
          <textarea rows={2} value={reflection} maxLength={4000} placeholder="What happened today? What will you change?" onChange={e => setReflection(e.target.value)} />
          <button className="btn" disabled={pending || !reflection.trim()} onClick={() => start(async () => { const r = await A.addReflectionAction(l.key, reflection); if (r.ok) { setReflection(''); setMsg('Reflection saved.'); load() } else setMsg(r.error) })}>Save reflection</button>
          <ul>{l.reflections.map(r => <li key={r.id}><strong>{fmt(r.taught_on)}</strong>{r.classroom ? ` · ${r.classroom}` : ''}: {r.body}</li>)}</ul>
        </details>
      </div>

      <h3>Lesson content</h3>
      <p className="muted small">Fields marked <span className="tag private">Private</span> are for you (answers and guidance). Everything else appears on the classroom display.</p>
      <div className="cb-fields">
        {FIELD_LABELS.map(([k, label, priv]) => (
          <label key={k} className={priv ? 'private' : ''}>{label} {priv ? <span className="tag private">Private</span> : <span className="tag">Student-visible</span>}
            {k === 'title' || k === 'location' ? <input value={fields[k] ?? ''} onChange={e => set(k, e.target.value)} maxLength={k === 'title' ? 300 : 120} /> : <textarea rows={k === 'agenda' || k === 'opening' ? 3 : 2} value={fields[k] ?? ''} onChange={e => set(k, e.target.value)} maxLength={6000} />}
          </label>
        ))}
      </div>
      {l.links.length > 0 && <p className="muted small">Linked: {l.links.map(x => `${x.kind}: ${x.label}`).join(' · ')}</p>}

      <fieldset className="cb-scope"><legend>Where should these changes apply?</legend>
        <label><input type="radio" checked={scope === 'today'} onChange={() => setScope('today')} /> <strong>{SCOPE_LABEL.today}</strong>: the chosen classes’ display today. The curriculum does not change.</label>
        {scope === 'today' && <div className="cb-targets">{classes.map(c => <label key={c.id}><input type="checkbox" checked={targets.includes(c.id)} onChange={e => setTargets(e.target.checked ? [...targets, c.id] : targets.filter(x => x !== c.id))} /> {c.name}</label>)}</div>}
        <label><input type="radio" checked={scope === 'quarter'} onChange={() => setScope('quarter')} /> <strong>{SCOPE_LABEL.quarter}</strong>: every class in this grade for the rest of this quarter. Future quarters use the permanent curriculum.</label>
        <label><input type="radio" checked={scope === 'permanent'} onChange={() => setScope('permanent')} /> <strong>{SCOPE_LABEL.permanent}</strong>: the master lesson for future quarters and years. Lessons already taught, published displays, Bell Work and student work keep their own copies.</label>
        {scope === 'permanent' && (l.quarter
          ? <div className="cb-qchoice" role="group" aria-label="This quarter">
              <p>This lesson has a version edited for this quarter. What should the rest of this quarter use?</p>
              <label><input type="radio" checked={quarterChoice === 'apply'} onChange={() => setQuarterChoice('apply')} /> Also use the permanent change for upcoming lessons this quarter</label>
              <label><input type="radio" checked={quarterChoice === 'keep'} onChange={() => setQuarterChoice('keep')} /> Keep this quarter’s version; the permanent change starts next quarter</label>
            </div>
          : <p className="muted small">Upcoming, not-yet-published lessons this quarter will also use the permanent change.</p>)}
      </fieldset>
      <div className="row">
        <button className="btn" onClick={() => setShowPreview(!showPreview)} aria-expanded={showPreview}>{showPreview ? 'Hide' : 'Preview'} classroom display</button>
        <button className="btn primary" disabled={pending || !changed.length} onClick={saveLesson}>Save · {SCOPE_LABEL[scope]}</button>
        <button className="btn ghost" disabled={pending || !changed.length} onClick={() => setFields(base)}>Reset</button>
        {l.quarter && <button className="btn ghost" disabled={pending} onClick={() => start(async () => { const r = await A.clearQuarterAction(itemId); setMsg(r.ok ? 'This quarter now follows the permanent lesson.' : r.error); load(); onSaved() })}>Remove this-quarter version</button>}
        {changed.length > 0 && <span className="muted small">{changed.length} field{changed.length === 1 ? '' : 's'} changed</span>}
      </div>
      {showPreview && (
        <div className="cb-display-preview" aria-label="Classroom display preview">
          <div className="kicker">Projector preview · students see this</div>
          <h3>{fields.title}</h3>{fields.objective && <p><strong>Objective:</strong> {fields.objective}</p>}
          {sections.map(s => <div key={s.key} className="cb-sec"><strong>{s.title}</strong><p>{s.text || <span className="muted">(blank)</span>}</p></div>)}
          {fields.resources && <p><strong>Resources:</strong> {fields.resources}</p>}
        </div>
      )}
    </section>
  )
}

function BackupPanel({ grade }: { grade: string }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  const [restore, setRestore] = useState<{ file: unknown; rows: { key: string; status: string }[] } | null>(null)
  const download = (name: string, text: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  return (
    <section className="card cb-backup" aria-labelledby="cb-bk-h">
      <h2 id="cb-bk-h">Backup, export and import</h2>
      <div className="row">
        <button className="btn" disabled={pending} onClick={() => start(async () => { const r = await A.backupAction(); if (r.ok) download(`cookbook-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(r.data, null, 2), 'application/json'); else setMsg(r.error) })}>Download private backup (JSON)</button>
        <button className="btn" disabled={pending} onClick={() => start(async () => { const r = await A.sequenceCsvAction(grade); if (r.ok) download(`sequence-${grade}.csv`, r.data as string, 'text/csv'); else setMsg(r.error) })}>Download {grade} sequence (CSV, no notes)</button>
        <a className="btn ghost" href="/teacher/curriculum">Import or update the pacing workbook (CSV/XLSX)</a>
      </div>
      <label className="cb-restore">Restore private notes from a backup
        <input type="file" accept="application/json,.json" onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return
          try { const file = JSON.parse(await f.text()); start(async () => { const r = await A.restoreNotesAction(file, false); if (r.ok) setRestore({ file, rows: (r.data as { rows: { key: string; status: string }[] }).rows }); else setMsg(r.error) }) } catch { setMsg('That file is not valid JSON.') }
        }} /></label>
      {restore && <div className="card"><p>{restore.rows.filter(r => r.status === 'new' || r.status === 'changed').length} lessons would get notes · {restore.rows.filter(r => r.status === 'same').length} unchanged · {restore.rows.filter(r => r.status === 'unknown lesson').length} not found</p>
        <div className="row"><button className="btn primary" disabled={pending} onClick={() => start(async () => { const r = await A.restoreNotesAction(restore.file, true); setMsg(r.ok ? 'Notes restored.' : r.error); setRestore(null) })}>Restore notes</button><button className="btn ghost" onClick={() => setRestore(null)}>Cancel</button></div></div>}
      {msg && <p className="notice" role="status">{msg}</p>}
      <p className="muted small">The backup contains your private notes: keep it in your own storage. Format: docs/classroom-experience/COOKBOOK_FORMAT.md.</p>
    </section>
  )
}
