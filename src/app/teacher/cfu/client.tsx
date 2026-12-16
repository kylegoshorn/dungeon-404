'use client'
// Functional teacher UI for Check for Understanding. Visual design intentionally minimal (redesign pending).
import { usePoll } from '@/lib/client/use-poll'
import { useCallback, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  launchLessonAction, launchAdhocAction, controlAction, updateQuestionAction, saveNotesAction, archiveAction, addQuestionAction,
} from '@/app/actions/cfu'
import { Countdown } from './countdown'

type Res = { ok: boolean; error?: string }
function useAct() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const act = (fn: () => Promise<Res & { data?: unknown }>, ok: string, after?: (data: unknown) => void) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true })
    if (r.ok) after?.(r.data)
    router.refresh()
  })
  const note = msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>
  return { act, pending, note, router }
}

function Thresholds({ ready, review, set }: { ready: number; review: number; set: (r: number, v: number) => void }) {
  return (
    <span className="row" style={{ gap: '.4rem' }}>
      <label>Ready ≥ <input type="number" min={2} max={100} value={ready} onChange={e => set(Number(e.target.value), review)} style={{ width: '4.5rem' }} />%</label>
      <label>Quick review ≥ <input type="number" min={1} max={99} value={review} onChange={e => set(ready, Number(e.target.value))} style={{ width: '4.5rem' }} />%</label>
    </span>
  )
}

export function LaunchSet({ classroomId, lessonId, lessonArchived }: { classroomId: string; lessonId: string; lessonArchived: boolean }) {
  const { act, pending, note } = useAct()
  const [t, setT] = useState({ ready: 80, review: 60 })
  return (
    <div className="stack">
      <div className="row">
        <button className="btn primary" disabled={pending || lessonArchived || !classroomId} title={classroomId ? undefined : 'Choose a class period to launch'} onClick={() => act(() => launchLessonAction({ classroomId, lessonId, questionId: null, ...t }), 'Objective set (Q1–Q3) launched for 90 seconds.')}>Launch objective set Q1–Q3</button>
        <Thresholds ready={t.ready} review={t.review} set={(ready, review) => setT({ ready, review })} />
        <span className="spacer" />
        <button className="btn sm ghost" disabled={pending} onClick={() => act(() => archiveAction({ kind: 'lesson', id: lessonId, archived: !lessonArchived }), lessonArchived ? 'Lesson restored.' : 'Lesson archived.')}>{lessonArchived ? 'Restore lesson' : 'Archive lesson'}</button>
      </div>
      {note}
    </div>
  )
}

export type BankRow = {
  id: string; question_order: number; kind: string; prompt: string; choices: string[]; correct_choice: number | null
  archived: boolean; variant: string; teacher_notes: Record<string, unknown>; updated_at: string
}
const NOTE_FIELDS: [string, string][] = [['use_after', 'When to use'], ['students_need_first', 'Students need first'], ['purpose', 'Purpose'], ['phase', 'Phase'], ['label', 'Label']]

export function BankQuestion({ classroomId, lessonId, row, label, point }: { classroomId: string; lessonId: string; row: BankRow; label: string; point: string }) {
  const { act, pending, note } = useAct()
  const [mode, setMode] = useState<'view' | 'edit' | 'notes'>('view')
  const [t, setT] = useState({ ready: 80, review: 60 })
  const [draft, setDraft] = useState({ kind: row.kind, prompt: row.prompt, choices: row.choices.join('\n'), correct: row.correct_choice ?? 0 })
  const [notes, setNotes] = useState<Record<string, string>>(Object.fromEntries(NOTE_FIELDS.map(([k]) => [k, String(row.teacher_notes?.[k] ?? '')])))
  const needsReview = row.teacher_notes?.needs_review === true
  const diagnostics = (row.teacher_notes?.diagnostics ?? {}) as Record<string, string>
  const choices = draft.kind === 'boolean' ? ['True', 'False'] : draft.choices.split('\n').map(s => s.trim()).filter(Boolean)
  const notePayload = () => ({ ...Object.fromEntries(Object.entries(notes).filter(([, v]) => v.trim() !== '')), ...(Object.keys(diagnostics).length ? { diagnostics } : {}), ...(row.teacher_notes?.bubble_reference !== undefined ? { bubble_reference: row.teacher_notes.bubble_reference } : {}) })
  return (
    <article className="panel" style={{ opacity: row.archived ? .6 : 1 }}>
      <div className="row"><strong>{label}</strong><span className="chip">{row.kind === 'multiple' ? 'Multiple choice' : row.kind === 'boolean' ? 'True / False' : 'Reflection (written)'}</span>
        {row.archived && <span className="chip warn">archived</span>}{needsReview && <span className="chip warn">teaching point needs review</span>}</div>
      <p className="private"><strong>When to use (private):</strong> {point}</p>
      {mode === 'view' && <>
        <p>{row.prompt}</p>
        {row.choices.length > 0 && <ol type="A">{row.choices.map((c, i) => <li key={i}>{c}{i === row.correct_choice ? ' ✔ (key — private)' : ''}{diagnostics[c] ? <span className="dim"> — {diagnostics[c]}</span> : null}</li>)}</ol>}
        {(row.teacher_notes?.students_need_first || row.teacher_notes?.purpose) ? <details><summary>Private teaching notes</summary>
          {NOTE_FIELDS.map(([k, l]) => row.teacher_notes?.[k] ? <p key={k}><strong>{l}:</strong> {String(row.teacher_notes[k])}</p> : null)}</details> : null}
        <div className="row">
          <button className="btn sm primary" disabled={pending || row.archived || !classroomId} title={classroomId ? undefined : 'Choose a class period to launch'} onClick={() => act(() => launchLessonAction({ classroomId, lessonId, questionId: row.id, ...t }), `${label} launched (${row.kind === 'short' ? '60' : '30'} s).`)}>Launch {label}</button>
          {row.kind !== 'short' && <Thresholds ready={t.ready} review={t.review} set={(ready, review) => setT({ ready, review })} />}
          <span className="spacer" />
          <button className="btn xs ghost" onClick={() => setMode('edit')}>Edit</button>
          <button className="btn xs ghost" onClick={() => setMode('notes')}>Teaching point</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => addQuestionAction({ baseId: row.id, variant: 'recheck' }), 'Recheck added (copy — edit it).')}>+ Recheck</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => addQuestionAction({ baseId: row.id, variant: 'alternate' }), 'Alternate added (copy — edit it).')}>+ Alternate</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => addQuestionAction({ baseId: row.id, variant: 'primary' }), 'Extra question added.')}>+ Extra</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => archiveAction({ kind: 'question', id: row.id, archived: !row.archived }), row.archived ? 'Restored.' : 'Archived.')}>{row.archived ? 'Restore' : 'Archive'}</button>
        </div>
      </>}
      {mode === 'edit' && <form className="stack" onSubmit={e => { e.preventDefault(); act(() => updateQuestionAction({ id: row.id, updatedAt: row.updated_at, question: { kind: draft.kind, prompt: draft.prompt, choices: draft.kind === 'short' ? [] : choices, correct_choice: draft.kind === 'short' ? null : Number(draft.correct) } }), 'Saved. Review the teaching point if the content changed.', () => setMode('view')) }}>
        <label>Type <select value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value })}><option value="multiple">Multiple choice</option><option value="boolean">True / False</option><option value="short">Reflection (written)</option></select></label>
        <label>Prompt <textarea required maxLength={1000} rows={3} value={draft.prompt} onChange={e => setDraft({ ...draft, prompt: e.target.value })} /></label>
        {draft.kind === 'multiple' && <label>Choices (one per line, 2–6) <textarea rows={4} value={draft.choices} onChange={e => setDraft({ ...draft, choices: e.target.value })} /></label>}
        {draft.kind !== 'short' && <label>Correct answer <select value={draft.correct} onChange={e => setDraft({ ...draft, correct: Number(e.target.value) })}>{choices.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>}
        <div className="row"><button className="btn sm primary" disabled={pending}>Save question</button><button type="button" className="btn sm ghost" onClick={() => setMode('view')}>Cancel</button></div>
      </form>}
      {mode === 'notes' && <form className="stack" onSubmit={e => { e.preventDefault(); act(() => saveNotesAction({ id: row.id, notes: { ...notePayload(), ...(needsReview ? { needs_review: true } : {}) } }), 'Teaching point saved.', () => setMode('view')) }}>
        {NOTE_FIELDS.map(([k, l]) => <label key={k}>{l} <textarea rows={k === 'purpose' ? 3 : 2} value={notes[k]} onChange={e => setNotes({ ...notes, [k]: e.target.value })} /></label>)}
        <div className="row"><button className="btn sm primary" disabled={pending}>Save teaching point</button>
          {needsReview && <button type="button" className="btn sm" disabled={pending} onClick={() => act(() => saveNotesAction({ id: row.id, notes: notePayload(), acknowledge: true }), 'Teaching point marked reviewed.', () => setMode('view'))}>Save &amp; mark reviewed</button>}
          <button type="button" className="btn sm ghost" onClick={() => setMode('view')}>Cancel</button></div>
      </form>}
      {note}
    </article>
  )
}

export function AdhocForm({ classroomId }: { classroomId: string }) {
  const { act, pending, note } = useAct()
  const [f, setF] = useState({ mode: 'check', kind: 'multiple', question: '', choices: 'A\nB\nC\nD', correct: '0', showLive: false, ready: 80, review: 60 })
  const choices = f.kind === 'boolean' ? ['True', 'False'] : f.choices.split('\n').map(s => s.trim()).filter(Boolean)
  const scored = f.mode === 'check' && (f.kind === 'multiple' || f.kind === 'boolean')
  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); act(() => launchAdhocAction({ classroomId, config: { ...f, choices, correct: scored ? f.correct : null } }), 'Launched.') }}>
      <div className="row">
        <label>Mode <select value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}><option value="check">Live Check (scored)</option><option value="poll">Live Poll (unscored)</option></select></label>
        <label>Type <select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="multiple">Multiple choice</option><option value="boolean">True / False</option><option value="short">Short response</option><option value="confidence">Confidence (10 s)</option></select></label>
        {f.mode === 'poll' && <label><input type="checkbox" checked={f.showLive} onChange={e => setF({ ...f, showLive: e.target.checked })} /> Show results live</label>}
      </div>
      <label>Question <textarea required maxLength={1000} rows={2} value={f.question} onChange={e => setF({ ...f, question: e.target.value })} /></label>
      {f.kind === 'multiple' && <label>Choices (one per line, 2–6) <textarea rows={4} value={f.choices} onChange={e => setF({ ...f, choices: e.target.value })} /></label>}
      {scored && <div className="row"><label>Correct answer <select value={f.correct} onChange={e => setF({ ...f, correct: e.target.value })}>{choices.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>
        <Thresholds ready={f.ready} review={f.review} set={(ready, review) => setF({ ...f, ready, review })} /></div>}
      <div className="row"><button className="btn primary" disabled={pending}>Launch {f.mode === 'poll' ? 'Live Poll' : 'Live Check'}</button><span className="dim">Launching archives whatever is currently live for this class.</span></div>
      {note}
    </form>
  )
}

type Board = { id: string; mode: string; kind: string; question: string; choices: string[]; status: string; expiresAt: string | null; serverNow: number; round: number; attempt: number; responded: number; expected: number; revealed: boolean; counts: number[] | null; correctChoice: number | null; classPercent: number | null; understanding: string | null; reflectionBonusXp: number; setOrder: number | null; lesson: { title: string; objective: string } | null }
type View = {
  question: { id: string; round: number; status: string; kind: string; mode: string; show_live: boolean; teacher_notes_snapshot: Record<string, unknown>; objective_set_id: string | null; curriculum_order: number | null }
  board: Board; preview: Board
  roster: { name: string; studentId: string; response: { id: string; choice: number | null; response_text: string | null; correct: boolean | null; attempt: number } | null }[]
  cards: { response_id: string; body: string }[]; bonusStudentIds: string[]
  set: { ids: string[]; summary: { questions: { order: number; responded: number; expected: number; percent: number | null }[]; submitted: number; correct: number | null; percent: number | null; understanding: string | null } } | null
}

export function LivePanel({ id }: { id: string }) {
  const { act, pending, note } = useAct()
  const [current, setCurrent] = useState(id)
  const [round, setRound] = useState<number | null>(null)
  const [view, setView] = useState<View | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const load = useCallback(async () => {
    const r = await fetch(`/api/checkpoint?q=${current}${round ? `&round=${round}` : ''}`, { cache: 'no-store' })
    const body = await r.json().catch(() => ({ error: 'Bad response' }))
    if (!r.ok) setErr(body.error ?? 'Unavailable'); else { setErr(null); setView(body) }
  }, [current, round])
  useEffect(() => { void load() }, [load])
  usePoll(load, 3000, { immediate: false }) // paused while the tab is hidden
  if (err) return <p className="notice err">{err}</p>
  if (!view) return <p className="muted">Loading…</p>
  const q = view.question, p = view.preview, b = view.board
  const ctl = (action: string, extra: { responseId?: string; text?: string } = {}, set = false) => act(() => controlAction({ id: current, action, set, ...extra }), `Done: ${action}.`, () => load())
  const viewingOld = round !== null && round !== q.round
  const notes = q.teacher_notes_snapshot ?? {}
  return (
    <div className="stack">
      {view.set && <div className="row">
        <strong>Objective set:</strong>{view.set.ids.map((sid, i) => <button key={sid} className={`btn xs ${sid === current ? '' : 'ghost'}`} onClick={() => { setCurrent(sid); setRound(null) }}>Q{i + 1}</button>)}
        <span className="spacer" />
        {(['close', 'reveal', 'hide', 'reopen', 'reset', 'archive'] as const).map(a => <button key={a} className="btn xs" disabled={pending} onClick={() => ctl(a, {}, true)}>{a === 'close' ? 'End all' : `${a[0].toUpperCase()}${a.slice(1)} all`}</button>)}
      </div>}
      {view.set && <p className="private">Set result (private): {view.set.summary.correct ?? '—'} correct of {view.set.summary.submitted} submitted{view.set.summary.percent !== null ? ` · ${view.set.summary.percent}%` : ''} {view.set.summary.understanding ?? ''}
        <span className="dim"> · {view.set.summary.questions.map(x => `Q${x.order}: ${x.responded}/${x.expected}${x.percent !== null ? ` ${x.percent}%` : ''}`).join(' · ')}</span></p>}
      <div className="row">
        <span className="chip">{q.mode === 'poll' ? 'Live Poll' : 'Check for Understanding'}</span><span className="chip">{q.status}</span>
        <Countdown expiresAt={b.expiresAt} serverNow={b.serverNow} status={b.status} />
        <span className="chip">{p.responded}/{p.expected} responded</span>
        {q.round > 1 && <label>Round <select value={round ?? q.round} onChange={e => setRound(Number(e.target.value))}>{Array.from({ length: q.round }, (_, i) => i + 1).map(r => <option key={r} value={r}>{r}{r === q.round ? ' (current)' : ''}</option>)}</select></label>}
        <span className="dim">Projector: {b.revealed ? 'results shown' : b.counts ? 'live results shown' : 'results hidden'}</span>
      </div>
      {p.lesson && <p className="dim">{p.lesson.title} — {p.lesson.objective}</p>}
      <p><strong>{p.question}</strong></p>
      {Boolean(notes.use_after || notes.purpose) && <details className="private"><summary>Private teaching point</summary>
        {notes.use_after ? <p><strong>When to use:</strong> {String(notes.use_after)}</p> : null}
        {notes.students_need_first ? <p><strong>Students need first:</strong> {String(notes.students_need_first)}</p> : null}
        {notes.purpose ? <p><strong>Purpose:</strong> {String(notes.purpose)}</p> : null}</details>}
      {p.counts && p.choices.length > 0 && <ul className="list">{p.choices.map((c, i) => <li key={i}>{c}{i === p.correctChoice ? ' ✔' : ''} — <span className="mono">{p.counts![i]}</span></li>)}</ul>}
      {p.classPercent !== null && <p className="private">Private preview: {p.classPercent}% correct · {p.understanding}</p>}
      {!viewingOld && <div className="row">
        <button className="btn sm" disabled={pending || q.status !== 'open'} onClick={() => ctl('close')}>End responses</button>
        <button className="btn sm" disabled={pending || (q.mode === 'check' && q.status === 'open')} onClick={() => ctl('reveal')}>Reveal results</button>
        <button className="btn sm ghost" disabled={pending} onClick={() => ctl('hide')}>Hide results</button>
        <button className="btn sm ghost" disabled={pending || q.status !== 'closed'} onClick={() => ctl('reopen')}>Reopen (same round)</button>
        <button className="btn sm ghost" disabled={pending} onClick={() => ctl('reset')}>Reset (new round)</button>
        <button className="btn sm ghost" disabled={pending} onClick={() => ctl('archive')}>Archive</button>
        {q.kind === 'short' && <button className="btn sm ghost" disabled={pending} onClick={() => ctl('clear_cards')}>Clear board</button>}
      </div>}
      {view.cards.length > 0 && <div><strong>Approved board cards (anonymous):</strong><ul className="list">{view.cards.map(c => <li key={c.response_id}>{c.body} {!viewingOld && <button className="btn xs ghost" disabled={pending} onClick={() => ctl('remove', { responseId: c.response_id })}>Remove</button>}</li>)}</ul></div>}
      <div className="table-wrap"><table>
        <thead><tr><th>Student (private)</th><th>Response</th><th>Result</th>{q.kind === 'short' && <th>Moderate</th>}</tr></thead>
        <tbody>{view.roster.map(r => {
          const resp = r.response
          const answer = resp ? (resp.choice !== null ? p.choices[resp.choice] : resp.response_text) : null
          return (
            <tr key={r.studentId}>
              <td>{r.name}{view.bonusStudentIds.includes(r.studentId) ? <span className="chip">+XP bonus</span> : null}</td>
              <td>{answer ?? <span className="dim">—</span>}{resp && resp.attempt > 1 ? <span className="dim"> (attempt {resp.attempt})</span> : null}</td>
              <td>{resp?.correct === true ? '✔' : resp?.correct === false ? '✘' : ''}</td>
              {q.kind === 'short' && <td>{resp?.response_text && !viewingOld ? <span className="row" style={{ gap: '.3rem' }}>
                <input aria-label={`Board text for ${r.name}`} value={drafts[resp.id] ?? resp.response_text} maxLength={500} onChange={e => setDrafts({ ...drafts, [resp.id]: e.target.value })} />
                <button className="btn xs" disabled={pending} onClick={() => ctl('approve', { responseId: resp.id, text: drafts[resp.id] ?? resp.response_text! })}>{view.cards.some(c => c.response_id === resp.id) ? 'Update' : 'Approve'}</button>
              </span> : null}</td>}
            </tr>)
        })}</tbody>
      </table></div>
      {note}
    </div>
  )
}
