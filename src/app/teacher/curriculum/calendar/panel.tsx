'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Board } from '@/lib/curriculum/pacing-calendar'
import { dayText, longDay } from '../../calendar/dates'
import { lessonName, statusText, type Row } from './rows'
import type { Change, ChangeState } from './use-change'

/** What the preview would do, and the only button that saves it. */
export function Preview({ change, onSaved, onCancel }: { change: ChangeState; onSaved: () => void; onCancel: () => void }) {
  const { plan, busy, save } = change
  if (!plan) return busy ? <p className="muted" role="status">Checking…</p> : null
  const { summary, changes, overflow, note, classes } = plan.data
  return <div className="pp-preview" role="region" aria-label="Preview">
    <p><strong>{summary}</strong></p>
    {note.map(n => <p key={n} className="notice">{n}</p>)}
    {overflow.length > 0 && <p className="notice warn">{overflow.join(' and ')} no longer {overflow.length === 1 ? 'fits' : 'fit'} before the quarter ends. {overflow.length === 1 ? 'It stays' : 'They stay'} in the plan without a day.</p>}
    <div className="row"><button type="button" className="btn primary" disabled={busy} onClick={() => save(onSaved)}>{busy ? 'Saving…' : 'Save this change'}</button><button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>Cancel</button></div>
    {changes.length > 0 && <details open={changes.length <= 6}><summary>{changes.length} {changes.length === 1 ? 'lesson gets' : 'lessons get'} a new day</summary>
      <ul className="pp-moves">{changes.map(c => <li key={c.id}><span>{c.label}</span><span className="pp-fromto">{c.before ? dayText(c.before) : 'New'} → <strong>{dayText(c.after)}</strong></span></li>)}</ul></details>}
    <p className="small muted">For {classes.join(' and ')}. Taught lessons, opened Bell Work and student work do not change.</p>
  </div>
}

type Mode = 'repeat' | 'makeup' | 'review' | 'flex' | 'taught' | 'skip' | null
export function LessonPanel({ row, board, today, change, onMove, onTarget, onDone }: { row: Row; board: Board; today: string; change: ChangeState; onMove: () => void; onTarget: (d: string) => void; onDone: () => void }) {
  const [mode, setMode] = useState<Mode>(null), upcoming = board.dates.filter(d => d >= today), held = new Set(board.rows.filter(r => r.fixed && r.status !== 'skipped').map(r => r.date))
  const after = upcoming.find(d => d > (row.date ?? '') && !held.has(d)) ?? '', [to, setTo] = useState(after)
  const open = board.classes.filter(c => !row.taught.includes(c.id) && !row.excused.includes(c.id)), met = open.filter(c => !(row.date && c.off.includes(row.date)))
  const [chosen, setChosen] = useState<string[]>((met.length ? met : open).map(c => c.id)), taughtOn = row.date && row.date < today ? row.date : today, [on, setOn] = useState(taughtOn)
  const pick = (m: Mode) => { setMode(m); change.clear(); if (m === 'repeat' && to) change.preview({ op: 'repeat', id: row.id, to }); else if (m && m !== 'taught' && m !== 'skip' && to) change.preview({ op: 'add', kind: m as 'makeup', to }); if (m === 'taught' && chosen.length) mark(chosen, on) }
  const mark = (classes: string[], day: string) => { change.clear(); if (classes.length) change.preview({ op: 'complete', id: row.id, classes, on: day }) }
  const day = (d: string) => { setTo(d); change.clear(); if (d) change.preview(mode === 'repeat' ? { op: 'repeat', id: row.id, to: d } : { op: 'add', kind: mode as 'makeup', to: d }) }
  const movable = board.editable && board.aligned && !row.fixed && row.status === 'planned', B = (m: Exclude<Mode, null>, t: string) => <button type="button" className="btn ghost" aria-pressed={mode === m} onClick={() => pick(m)}>{t}</button>
  return <>
    <div><h2>{lessonName(row)}</h2><p className="muted pp-status">{statusText(row, today, board.classes.length)}</p></div>
    <dl className="pp-facts"><div><dt>Scheduled</dt><dd>{row.date ? longDay(row.date) : 'No day yet'}</dd></div>{row.original && <div><dt>Originally</dt><dd>{row.original === row.date ? 'Same day' : dayText(row.original)}</dd></div>}
      {row.completedOn && <div><dt>Taught</dt><dd>{dayText(row.completedOn)}{row.taught.length < board.classes.length && board.sameLessons ? `, ${board.classes.filter(c => row.taught.includes(c.id)).map(c => c.label).join(' and ')} only` : ''}</dd></div>}</dl>
    {row.fixed && row.status === 'planned' && <p className="notice">Prepared for class, so it stays on this day. To continue it, use Teach again.</p>}
    {row.excused.length > 0 && <p className="notice">{board.classes.filter(c => row.excused.includes(c.id)).map(c => c.label).join(' and ')}: marked as not needed.</p>}
    {board.editable && board.aligned && <div className="pp-actions">
      {movable && <button type="button" className="btn primary" onClick={() => { setMode(null); onMove() }}>Move</button>}
      {movable && row.date && after && <button type="button" className="btn ghost" onClick={() => { setMode(null); change.preview({ op: 'delay', id: row.id, to: upcoming.find(d => d > row.date! && !held.has(d))! }) }}>One day later</button>}
      {open.length > 0 && row.status !== 'skipped' && B('taught', 'Mark taught')}
      {row.status !== 'skipped' && row.origin !== 'inserted' && after && B('repeat', board.classes.length > 1 ? 'Teach again (whole grade)' : 'Teach again')}
      {after && B('makeup', board.classes.length > 1 ? 'Add makeup day (whole grade)' : 'Add makeup day')}
      {movable && B('skip', 'Skip')}
    </div>}
    {movable && <label className="pp-field">Move to a date<input type="date" min={today} max={board.dates.at(-1)} onChange={e => { if (/^20\d\d-/.test(e.target.value)) { setMode(null); onTarget(e.target.value) } }} /></label>}
    {(mode === 'repeat' || mode === 'makeup' || mode === 'review' || mode === 'flex') && <div className="pp-form">
      {board.classes.length > 1 && <p className="small muted">This gives every class of the grade another day. If only one class missed the lesson, use Plan a makeup under Classes that need attention.</p>}
      {mode !== 'repeat' && <label className="pp-field">Kind of day<select value={mode} onChange={e => { const m = e.target.value as 'makeup'; setMode(m); change.clear(); if (to) change.preview({ op: 'add', kind: m, to }) }}><option value="makeup">Makeup day</option><option value="review">Review day</option><option value="flex">Flex day</option></select></label>}
      <label className="pp-field">{mode === 'repeat' ? 'Teach it again on' : 'Add it on'}<input type="date" value={to} min={today} max={board.dates.at(-1)} onChange={e => day(e.target.value)} /></label></div>}
    {mode === 'skip' && <div className="pp-choices"><button type="button" onClick={() => change.preview({ op: 'skip', id: row.id, close: true })}><strong>Skip and move later lessons up</strong><span>Up to the next open day.</span></button><button type="button" onClick={() => change.preview({ op: 'skip', id: row.id, close: false })}><strong>Skip and leave the day open</strong><span>No other lesson moves.</span></button></div>}
    {mode === 'taught' && <div className="pp-form"><fieldset><legend>Which classes had this lesson?</legend>{open.map(c => <label key={c.id} className="pp-check"><input type="checkbox" checked={chosen.includes(c.id)} onChange={e => { const next = e.target.checked ? [...chosen, c.id] : chosen.filter(x => x !== c.id); setChosen(next); mark(next, on) }} />{c.label}{row.date && c.off.includes(row.date) ? ' (off that day)' : ''}</label>)}</fieldset>
      <label className="pp-field">Taught on<input type="date" value={on} max={today} onChange={e => { setOn(e.target.value); if (e.target.value) mark(chosen, e.target.value) }} /></label></div>}
    <Preview change={change} onSaved={onDone} onCancel={() => { setMode(null); change.clear() }} />
    {row.origin !== 'inserted' && <p className="small muted">Moves apply to this quarter. Edit the lesson or its order for every year in <Link href="/teacher/cookbook">the Cookbook</Link>.</p>}
  </>
}

/** After choosing a new day: what should happen to a lesson that is already there, or to the ones after it. */
export function TargetPanel({ row, day, board, today, change, onDone, onCancel }: { row: Row; day: string; board: Board; today: string; change: ChangeState; onDone: () => void; onCancel: () => void }) {
  const there: Row[] = board.rows.filter(r => r.date === day && r.status !== 'skipped' && r.id !== row.id), school = board.dates.includes(day), late = row.date != null && day > row.date, blocked = there.find(r => r.fixed)
  const upcomingFrom = row.date != null && row.date >= today, options: { change: Change; title: string; text: string }[] = []
  if (there.length) {
    if (there.every(r => ['flex', 'makeup', 'review'].includes(r.kind))) options.push({ change: { op: 'use', id: row.id, to: day }, title: `Use the ${there[0].kind} day`, text: `${there[0].title} leaves the plan. No other lesson moves.` })
    if (upcomingFrom) options.push({ change: { op: 'swap', id: row.id, with: there[0].id }, title: 'Swap the two lessons', text: `${lessonName(there[0])} moves to ${dayText(row.date)}.` })
    options.push({ change: { op: 'insert', id: row.id, to: day }, title: 'Put it here and shift the others', text: upcomingFrom && late ? 'The lessons in between move one school day earlier.' : 'Lessons from this day on move later, up to the next open day.' })
  } else options.push({ change: { op: 'place', id: row.id, to: day }, title: 'Move only this lesson', text: upcomingFrom ? `${dayText(row.date)} becomes an open day.` : 'No other lesson moves.' })
  if (late) options.push({ change: { op: 'delay', id: row.id, to: day }, title: 'Move this and every later lesson', text: 'The order stays the same.' })
  useEffect(() => { change.clear(); if (school && !blocked && !there.length && day >= today) change.preview(options[0].change) }, [row.id, day]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = change.plan?.change
  return <>
    <div><h2>{lessonName(row)}</h2><p className="muted pp-status">New day: <strong>{longDay(day)}</strong></p></div>
    {!school ? <p className="notice warn">There is no school for this grade on that day. Choose another day.</p> : day < today ? <p className="notice warn">Past days are teaching history. Choose today or a later day.</p>
      : blocked ? <p className="notice warn">{lessonName(blocked)} is already {blocked.status === 'completed' ? 'taught' : 'prepared for class'} on that day. Choose another day.</p>
        : <>{there.length > 0 && <p>{there.map(lessonName).join(' and ')} {there.length === 1 ? 'is' : 'are'} on this day. What should happen?</p>}
          <div className="pp-choices">{options.map(o => <button type="button" key={o.title} aria-pressed={JSON.stringify(current) === JSON.stringify(o.change)} onClick={() => change.preview(o.change)}><strong>{o.title}</strong><span>{o.text}</span></button>)}</div></>}
    <Preview change={change} onSaved={onDone} onCancel={onCancel} />
    {!change.plan && <div className="row"><button type="button" className="btn ghost" onClick={onCancel}>Cancel the move</button></div>}
  </>
}
