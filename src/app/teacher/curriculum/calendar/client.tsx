'use client'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { monthGrid } from '@/lib/calendar/academic-model'
import type { Board } from '@/lib/curriculum/pacing-calendar'
import { dayText, longDay, MONTHS, WEEKDAYS } from '../../calendar/dates'
import { KIND, lessonName, tone, TONE, type Row } from './rows'
import { LessonPanel, Preview, TargetPanel } from './panel'
import { Summary } from './summary'
import { usePacingChange } from './use-change'

const plus = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const dow = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay()
/** Monday to Friday of every week from the first to the last day. */
function weeksOf(start: string, end: string) {
  const out: string[][] = []
  for (let m = plus(start, 1 - (dow(start) || 7)); m <= end; m = plus(m, 7)) { const w = [0, 1, 2, 3, 4].map(n => plus(m, n)); if (w[4] >= start) out.push(w) }
  return out
}
type Picked = { row?: string; day?: string }

export function PacingCalendar({ board, grade, quarter, today }: { board: Board; grade: string; quarter: { id: string; name: string; start: string; end: string }; today: string }) {
  const first = today < quarter.start ? quarter.start : today > quarter.end ? quarter.end : today
  const [view, setView] = useState<'month' | 'quarter'>('month'), [ym, setYm] = useState({ y: Number(first.slice(0, 4)), m: Number(first.slice(5, 7)) })
  const [picked, setPicked] = useState<Picked>({}), [attention, setAttention] = useState<string | null>(null), [moving, setMoving] = useState<string | null>(null), [target, setTarget] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), [drag, setDrag] = useState(false)
  const change = usePacingChange(grade, quarter.id), grid = useRef<HTMLTableElement>(null), panel = useRef<HTMLElement>(null)
  const live = board.rows.filter(r => r.status !== 'skipped'), rowOf = (id?: string | null) => board.rows.find(r => r.id === id), on = (d: string) => live.filter(r => r.date === d), total = board.classes.length
  const editable = board.editable && board.aligned, mover = rowOf(moving), selected = rowOf(picked.row), undated = live.filter(r => !r.date), lessonsLeft = undated.filter(r => !['flex', 'makeup', 'review'].includes(r.kind)).length, skipped = board.rows.filter(r => r.status === 'skipped')
  const moved = new Map((change.plan?.data.changes ?? []).map(c => [c.after, c.label])), leaving = new Set((change.plan?.data.changes ?? []).map(c => c.before))
  const makeups = board.makeups.flatMap(m => { const c = board.classes.find(x => x.id === m.classroomId); return c && m.row ? [{ day: m.day, text: `${c.label} makeup${m.prepared ? ' ✓' : ''}`, row: m.row, label: c.label }] : [] })

  const showPanel = () => { if (window.matchMedia('(max-width: 1000px)').matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start', behavior: 'instant' })) }
  const stop = () => { setMoving(null); setTarget(null); setOver(null); setDrag(false); change.clear() }
  const pick = (p: Picked) => { stop(); setAttention(null); setPicked(p); showPanel() }
  const aim = (d: string) => { change.clear(); setAttention(null); setPicked({ row: moving ?? undefined }); setTarget(d); setOver(null); setDrag(false); showPanel() }
  const startMove = (id: string) => { change.clear(); setAttention(null); setPicked({ row: id }); setMoving(id); setTarget(null); grid.current?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus(); if (window.matchMedia('(max-width: 1000px)').matches) grid.current?.scrollIntoView({ block: 'start', behavior: 'instant' }) }
  const goto = (d: string) => setYm({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) })
  const canLand = (d: string) => board.dates.includes(d) && d >= today && !on(d).some(r => r.fixed || r.id === moving)
  const keys = (e: React.KeyboardEvent, d: string) => {
    if (e.key === 'Escape' && moving) { stop(); return }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!step) return
    e.preventDefault(); let to = plus(d, step); while (dow(to) === 0 || dow(to) === 6) to = plus(to, Math.sign(step))
    if (to < plus(quarter.start, -6) || to > plus(quarter.end, 6)) return
    if (view === 'month') flushSync(() => goto(to))
    grid.current?.querySelector<HTMLElement>(`[data-day="${to}"] button`)?.focus()
  }

  const card = (r: Row, d: string | null) => {
    const t = tone(r, today, total), can = editable && !r.fixed
    return <button key={r.id} type="button" data-row={r.id} className={`pp-card t-${t} k-${r.kind}${picked.row === r.id ? ' sel' : ''}${leaving.has(r.date) && change.plan ? ' leaving' : ''}`} draggable={can} aria-pressed={picked.row === r.id}
      aria-label={`${lessonName(r)}. ${d ? longDay(d) : 'No day yet'}.${TONE[t] ? ` ${TONE[t]}.` : ''}${KIND[r.kind] ? ` ${KIND[r.kind]}.` : ''}${r.original && r.original !== r.date ? ` Originally ${dayText(r.original)}.` : ''}`}
      onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.id); setTarget(null); setMoving(r.id); setDrag(true) }} onDragEnd={() => setTimeout(() => { setDrag(was => { if (was) { setMoving(null); setOver(null) } return false }) })}
      onClick={() => { if (moving && d && moving !== r.id) aim(d); else pick({ row: r.id }) }}>
      <span className="pp-line">{r.number != null && <b>{r.number}</b>}{r.origin === 'repeat' ? <i>Again</i> : KIND[r.kind] && r.kind !== 'project' && <i>{KIND[r.kind]}</i>}{t === 'taught' && <em aria-hidden="true">✓</em>}</span>
      <span className="pp-title">{r.title}</span>{TONE[t] && t !== 'taught' && <span className="pp-note">{TONE[t]}</span>}{r.original && r.original !== r.date && t !== 'taught' && <span className="pp-orig">was {dayText(r.original).replace(/^\w+, /, '')}</span>}</button>
  }
  const cell = (d: string | null, k: number) => {
    if (!d) return <td key={k} />
    const inside = d >= quarter.start && d <= quarter.end, state = board.days[d], here = on(d), open = inside && board.dates.includes(d) && !here.length, land = Boolean(moving) && !target && canLand(d), first = d === quarter.start, last = d === quarter.end
    return <td key={d} data-day={d} onKeyDown={e => keys(e, d)} aria-current={d === today ? 'date' : undefined}
      onDragOver={e => { if (moving && canLand(d)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== d) setOver(d) } }} onDragLeave={() => setOver(o => (o === d ? null : o))} onDrop={e => { if (moving && canLand(d)) { e.preventDefault(); aim(d) } }}
      className={['pp-cell', !inside && 'out', state?.tag === 'off' && 'off', d < today && 'past', d === today && 'today', land && 'land', (over === d || target === d) && 'over', moved.has(d) && 'gets', picked.day === d && 'sel'].filter(Boolean).join(' ')}>
      <div className="pp-date"><span>{Number(d.slice(8)) === 1 || view === 'quarter' && (dow(d) === 1 || Number(d.slice(8)) === 1) ? `${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)} ` : ''}{Number(d.slice(8))}</span>{d === today ? <span className="pp-today">Today</span> : first || last ? <span className="pp-bound">Quarter {first ? 'starts' : 'ends'}</span> : null}</div>
      {state && <span className={`pp-tag d-${state.tag}`}>{state.label}</span>}{!inside && <span className="sr-only">Outside this quarter</span>}
      {here.map(r => card(r, d))}
      {moved.has(d) && <span className="pp-gets">New: {moved.get(d)}</span>}
      {board.dates.includes(d) && board.classes.filter(c => c.off.includes(d)).map(c => <span key={c.id} className="pp-tag d-one">{c.label} off</span>)}
      {makeups.filter(m => m.day === d).map(m => <button key={m.label + m.row} type="button" className="pp-makeup" onClick={() => pick({ row: m.row })} aria-label={`${m.text}: ${lessonName(rowOf(m.row)!)}`}>{m.text}</button>)}
      {open && !moved.has(d) && (!moving || drag || land) && <button type="button" className="pp-open" disabled={!editable || d < today} onClick={() => (moving ? aim(d) : pick({ day: d }))} aria-label={moving ? `Move to ${longDay(d)}, open day` : `${longDay(d)}, open day`}>{moving && !drag ? 'Move here' : d >= today ? 'Open' : ''}</button>}
      {land && here.length > 0 && !drag && <button type="button" className="pp-here" onClick={() => aim(d)} aria-label={`Move to ${longDay(d)}, which has ${here.map(lessonName).join(' and ')}`}>Move here</button>}
    </td>
  }
  const weeks = view === 'month' ? monthGrid(ym.y, ym.m).map(w => w.slice(1, 6)).filter(w => w.some(d => d && d >= quarter.start && d <= quarter.end)) : weeksOf(quarter.start, quarter.end)
  const step = (n: number) => { const x = new Date(Date.UTC(ym.y, ym.m - 1 + n, 1)); setYm({ y: x.getUTCFullYear(), m: x.getUTCMonth() + 1 }) }, mk = `${ym.y}-${String(ym.m).padStart(2, '0')}`
  const behind = board.classes.filter(c => c.needs.length || c.differs), names = (ids: string[]) => ids.map(id => rowOf(id)!)

  return <>
    <Summary board={board} undated={lessonsLeft} quarterStart={quarter.start} today={today} />
    {change.msg && <p className={`notice ${change.msg.err ? 'err' : 'ok'} pp-msg`} role={change.msg.err ? 'alert' : 'status'}><span>{change.msg.t}</span>{change.msg.undo && <button type="button" className="btn ghost" disabled={change.busy} onClick={() => change.undo(change.msg!.undo!)}>Undo</button>}</p>}
    {board.unmarked.length > 0 && <section className="panel pp-classes" aria-label="Lessons nobody has marked"><h2>Not marked taught</h2><p className="muted">{board.unmarked.length === 1 ? 'Its day has' : 'Their days have'} passed. Mark {board.unmarked.length === 1 ? 'it' : 'each one'} taught, move it or skip it. Nothing is completed or skipped on its own.</p>
      <div className="pp-actions">{names(board.unmarked).map(r => <button key={r.id} type="button" className="btn ghost" onClick={() => pick({ row: r.id })}>{lessonName(r)}{r.date ? `, ${dayText(r.date)}` : ''}</button>)}</div></section>}
    {behind.length > 0 && <Classes open={attention} setOpen={k => { if (k) { setPicked({}); stop() } setAttention(k) }} board={board} change={change} editable={board.editable} today={today} onPick={id => pick({ row: id })} />}
    <div className="pp-main">
      <section className="panel" aria-label="Lesson calendar">
        <div className="pp-nav"><h2>{view === 'month' ? `${MONTHS[ym.m - 1]} ${ym.y}` : quarter.name}</h2>
          <div className="pp-seg" role="group" aria-label="View"><button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>Month</button><button type="button" aria-pressed={view === 'quarter'} onClick={() => setView('quarter')}>Quarter</button></div>
          {view === 'month' && <><button type="button" className="btn ghost pp-arrow" aria-label="Previous month" disabled={mk <= quarter.start.slice(0, 7)} onClick={() => step(-1)}>‹</button><button type="button" className="btn ghost pp-arrow" aria-label="Next month" disabled={mk >= quarter.end.slice(0, 7)} onClick={() => step(1)}>›</button></>}</div>
        {mover && !target && !drag && <p className="pp-moving" role="status"><span>Choose a new day for <strong>{lessonName(mover)}</strong></span><button type="button" className="btn ghost" onClick={stop}>Cancel</button></p>}
        <table ref={grid} className={`pp-grid ${view}${moving && !drag ? ' moving' : ''}`}><thead><tr>{WEEKDAYS.slice(1, 6).map(w => <th key={w} scope="col"><span aria-hidden="true">{w.slice(0, 3)}</span><span className="sr-only">{w}</span></th>)}</tr></thead>
          <tbody>{weeks.map((w, i) => <tr key={i}>{w.map(cell)}</tr>)}</tbody></table>
        {undated.length > 0 && <div className="pp-tray"><h3>No day yet</h3><p className="small muted">Select a lesson, then choose Move. A flex, makeup or review day can make room.</p><div>{undated.map(r => card(r, null))}</div></div>}
      </section>
      <aside ref={panel} className="panel pp-panel" aria-label="Selected lesson">
        {mover && target ? <TargetPanel key={mover.id + target} row={mover} day={target} board={board} today={today} change={change} onCancel={stop} onDone={() => { setMoving(null); setTarget(null); if (view === 'month') goto(target) }} />
          : selected ? <LessonPanel key={selected.id} row={selected} board={board} today={today} change={change} onMove={() => startMove(selected.id)} onTarget={d => { aim(d); setMoving(selected.id); setPicked({ row: selected.id }) }} onDone={() => undefined} />
            : picked.day ? <OpenDay day={picked.day} change={change} onDone={() => setPicked({})} />
              : <><h2>Choose a lesson</h2><p className="muted">{editable ? 'Select a lesson to move it, mark it taught or teach it again to the whole grade. With a mouse you can also drag it to another day.' : 'Select a lesson to see its details.'}</p></>}
      </aside>
    </div>
    {(board.changes.length > 0 || skipped.length > 0) && <section className="panel pp-log">
      {board.changes.length > 0 && <><h2>Recent changes</h2><ul>{board.changes.map(c => <li key={c.id}><span>{c.summary}{c.undone && <em> · undone</em>}</span>{c.undoable && <button type="button" className="btn ghost" disabled={change.busy} aria-label={`Undo: ${c.summary}`} onClick={() => { stop(); change.undo(c.id) }}>Undo</button>}</li>)}</ul></>}
      {skipped.length > 0 && <details><summary>Skipped lessons ({skipped.length})</summary><ul>{skipped.map(r => <li key={r.id}>{lessonName(r)}</li>)}</ul></details>}
    </section>}
  </>
}

function OpenDay({ day, change, onDone }: { day: string; change: ReturnType<typeof usePacingChange>; onDone: () => void }) {
  return <><div><h2>Open day</h2><p className="muted pp-status">{longDay(day)}</p></div><p>No lesson is planned. To put a lesson here, select the lesson, then choose Move.</p>
    <div className="pp-actions">{(['makeup', 'review', 'flex'] as const).map(k => <button key={k} type="button" className="btn ghost" onClick={() => change.preview({ op: 'add', kind: k, to: day })}>Add {k} day</button>)}</div>
    <Preview change={change} onSaved={onDone} onCancel={change.clear} /></>
}

type ClassRow = Board['classes'][number]
type Needed = ClassRow['needs'][number]
/** Why this class still needs the lesson, in the words of a teacher. */
function reasonText(c: ClassRow, n: Needed) {
  const day = n.date ? dayText(n.date) : ''
  return n.reason === 'off' ? `${c.label} is off on ${day}.` : n.reason === 'makeup-took-its-day' ? `On ${day} it has the makeup of ${n.instead} instead.` : n.reason === 'other-lesson-prepared' ? `On ${day} it had ${n.instead} instead.`
    : n.reason === 'not-prepared' ? `It was not prepared for this class${day ? ` on ${day}` : ''}.` : n.reason === 'makeup' ? '' : `It was taught to the other classes${day ? `, planned for ${day}` : ''}.`
}
function makeupText(n: Needed, today: string) {
  const m = n.makeup!, day = dayText(m.day)
  return !m.open ? `Its makeup day, ${day}, is off now.` : m.day < today ? `Its makeup was ${m.prepared ? 'prepared' : 'planned'} for ${day}. Mark it taught or choose a new day.` : m.prepared ? `Its makeup is prepared for ${day}.` : `Makeup planned for ${day}.`
}

/** Classes that missed a lesson the others had, or follow their own plan. Nothing moves them along on its own. */
function Classes({ open, setOpen, board, change, editable, today, onPick }: { open: string | null; setOpen: (k: string | null) => void; board: Board; change: ReturnType<typeof usePacingChange>; editable: boolean; today: string; onPick: (id: string) => void }) {
  const [day, setDay] = useState(''), close = () => { setOpen(null); change.clear() }
  return <section className="panel pp-classes" aria-label="Classes that need attention"><h2>Classes that need attention</h2><ul>
    {board.classes.flatMap(c => [
      ...(c.differs ? [<li key={c.id}><div><strong>{c.label}</strong> has its own lesson {c.sameLessons ? 'dates' : 'plan'}. The grade cannot be moved together until it matches.{!c.sameLessons && ` ${c.differences.length} ${c.differences.length === 1 ? 'lesson differs' : 'lessons differ'}; you decide each one.`} <Link href={`/teacher/pacing?c=${c.id}`}>Open Class Pacing</Link></div>
        {editable && <button type="button" className="btn ghost" aria-expanded={open === 'a' + c.id} onClick={() => { if (open === 'a' + c.id) return close(); setOpen('a' + c.id); change.preview({ op: 'align', classroomId: c.id, answers: {} }) }}>{c.sameLessons ? 'Use the grade’s dates' : 'Match the grade’s plan'}</button>}
        {open === 'a' + c.id && <Align c={c} change={change} onDone={() => setOpen(null)} onCancel={close} />}</li>] : []),
      ...c.needs.map(n => { const r = board.rows.find(x => x.id === n.row)!, k = c.id + n.row, taken = new Set(board.makeups.filter(m => m.classroomId === c.id && m.row !== n.row).map(m => m.day)), days = board.dates.filter(d => d >= today && !c.off.includes(d) && !taken.has(d)), ask = (d: string) => { setDay(d); change.clear(); if (d) change.preview({ op: 'class-makeup', id: n.row, classroomId: c.id, to: d }) }, ahead = Boolean(n.makeup?.open && n.makeup.day >= today)
        return <li key={k}><div><strong>{c.label}</strong> still needs <button type="button" className="pp-linkish" onClick={() => onPick(n.row)}>{lessonName(r)}</button>. {reasonText(c, n)} {n.makeup ? <span className={ahead ? 'pp-good' : 'pp-warn'}>{makeupText(n, today)}</span> : <span className="pp-warn">No makeup is planned.</span>}</div>
          {editable && <div className="row wrap">{!(n.makeup?.prepared && ahead) && <button type="button" className="btn ghost" aria-expanded={open === k} onClick={() => { if (open === k) return close(); setOpen(k); ask(ahead ? '' : days.find(d => d > today) ?? '') }}>{n.makeup ? 'Change makeup day' : 'Plan a makeup'}</button>}
            {ahead && !n.makeup!.prepared && <button type="button" className="btn ghost" onClick={() => { setOpen('t' + k); change.preview({ op: 'class-makeup', id: n.row, classroomId: c.id, to: null }) }}>Remove makeup</button>}
            <button type="button" className="btn ghost" onClick={() => { setOpen('t' + k); change.preview({ op: 'complete', id: n.row, classes: [c.id], on: n.makeup && n.makeup.day <= today ? n.makeup.day : today }) }}>Mark taught</button>
            {!n.prepared && <button type="button" className="btn ghost" onClick={() => { setOpen('t' + k); change.preview({ op: 'class-skip', id: n.row, classroomId: c.id }) }}>Not needed</button>}</div>}
          {open === k && <label className="pp-field">Makeup day, only for {c.label}<input type="date" value={day} min={today} max={board.dates.at(-1)} onChange={e => ask(e.target.value)} /></label>}
          {(open === k || open === 't' + k) && <Preview change={change} onSaved={() => setOpen(null)} onCancel={close} />}</li> })])}
  </ul></section>
}

/** A class follows the grade again. Lessons that differ are decided one by one; nothing can be saved before every one has an answer. */
function Align({ c, change, onDone, onCancel }: { c: ClassRow; change: ReturnType<typeof usePacingChange>; onDone: () => void; onCancel: () => void }) {
  const [answers, setAnswers] = useState<Record<string, 'teach' | 'leave-out'>>({}), decide = (key: string, a: 'teach' | 'leave-out') => { const next = { ...answers, [key]: a }; setAnswers(next); if (c.differences.every(d => next[d.key])) change.preview({ op: 'align', classroomId: c.id, answers: next }) }
  const left = c.differences.filter(d => !answers[d.key]).length
  return <div className="pp-align">
    {c.differences.length > 0 && <ul>{c.differences.map(d => <li key={d.key}><div><strong>{d.label}</strong>{d.date ? `, ${dayText(d.date)}` : ''}<br /><span className="muted">{d.kind === 'missing' ? `The grade has this lesson. ${c.label}’s plan does not.` : d.kind === 'extra' ? `Only ${c.label} has this day in its plan. The record stays.` : `${c.label} has a different kind of day here.`}</span></div>
      <div className="pp-seg" role="group" aria-label={`Decision for ${d.label}`}>{d.kind !== 'extra' && <button type="button" aria-pressed={answers[d.key] === 'teach'} onClick={() => decide(d.key, 'teach')}>{d.kind === 'missing' ? `Add it for ${c.label}` : 'Use the grade’s'}</button>}
        <button type="button" aria-pressed={answers[d.key] === 'leave-out'} onClick={() => decide(d.key, 'leave-out')}>{d.kind === 'extra' ? 'Leave it out' : `${c.label} does not need it`}</button></div></li>)}</ul>}
    {left > 0 ? <div className="row"><span className="muted" role="status">{left} {left === 1 ? 'decision' : 'decisions'} left</span><button type="button" className="btn ghost" onClick={onCancel}>Cancel</button></div> : <Preview change={change} onSaved={onDone} onCancel={onCancel} />}
  </div>
}
