'use client'
import { useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  CALENDAR_GRADES, CLOSURE_KINDS, KIND_LABEL, STATE_LABEL, STATE_TAG, addDays, classDay, datesInRange, exceptionFor, isClosure, isWeekend, monthGrid, scopeKey, validDay,
  type CalendarException, type ClassDay, type DayScope, type DayState, type ExceptionKind,
} from '@/lib/calendar/academic-model'
import type { CalendarData } from '@/lib/calendar/academic'
import { dayText, longDay, MONTHS, WEEKDAYS } from './dates'
import { Effects } from './effects'
import { SchoolYears } from './school-year'
import { Semesters } from './semesters'
import { useCalendarPlan } from './use-plan'

type Choice = 'off' | 'delay' | 'normal' | 'automatic'
const CHOICES: { id: Choice; title: string; text: string; kind: ExceptionKind | null }[] = [
  { id: 'off', title: 'Off', text: 'No class and no new Bell Work. Lessons move to the next school day.', kind: 'non-instructional' },
  { id: 'delay', title: 'Two-hour delay', text: 'Your delay bell times. Lessons stay on this day.', kind: 'two-hour-delay' },
  { id: 'normal', title: 'Normal', text: 'Your standard bell times, also on a Wednesday.', kind: 'normal' },
  { id: 'automatic', title: 'Automatic', text: 'Remove the change. The weekly schedule applies again.', kind: null },
]
const stateOf = (e: CalendarException): DayState => (isClosure(e.kind) ? 'off' : e.kind === 'two-hour-delay' ? 'delay' : (e.kind as DayState))
/** A grade whose classes differ: which state, and for how many of its classes. */
const classParts = (g: string, states: ClassDay[]) => [...new Set(states.filter(s => s.grade === g && s.state !== 'automatic' && s.state !== 'late-start').map(s => s.state))]
  .map(state => { const n = states.filter(s => s.grade === g && s.state === state).length; return { key: g + state, state, text: `${g.slice(0, 1)} · ${n} class${n === 1 ? '' : 'es'} ${STATE_TAG[state].toLowerCase()}` } })
/** Days in a row with the same setting are one line: a break is one thing to the teacher. */
function inRows(list: CalendarException[]) {
  const out: CalendarException[][] = [], next = (d: string) => { let n = addDays(d, 1); while (isWeekend(n)) n = addDays(n, 1); return n }
  for (const e of [...list].sort((a, b) => scopeKey(a).localeCompare(scopeKey(b)) || a.day.localeCompare(b.day))) {
    const row = out[out.length - 1], last = row?.[row.length - 1]
    if (last && scopeKey(last) === scopeKey(e) && last.kind === e.kind && last.label === e.label && last.customType === e.customType && next(last.day) === e.day) row.push(e); else out.push([e])
  }
  return out.sort((a, b) => a[0].day.localeCompare(b[0].day))
}
const ofClass = (d: ClassDay) => d.name

export function AcademicCalendar({ data }: { data: CalendarData }) {
  const [ym, setYm] = useState({ y: Number(data.today.slice(0, 4)), m: Number(data.today.slice(5, 7)) })
  const [sel, setSel] = useState<string[]>([]), [anchor, setAnchor] = useState<string | null>(null), [several, setSeveral] = useState(false)
  const [scope, setScope] = useState<DayScope>({}), [choice, setChoice] = useState<Choice | 'more' | null>(null)
  const [note, setNote] = useState(''), [reason, setReason] = useState<ExceptionKind>('non-instructional'), [other, setOther] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const plan = useCalendarPlan(), grid = useRef<HTMLTableElement>(null), panel = useRef<HTMLElement>(null)

  const grades = CALENDAR_GRADES.filter(g => data.classes.some(c => c.campaign_grade === g))
  const customTypes = useMemo(() => [...new Set(Object.values(data.bellTypes).flat())].filter(t => !['standard', 'wednesday', 'delay'].includes(t)).sort(), [data.bellTypes])
  const day = (d: string) => data.classDays.map(c => classDay(c, d, data.exceptions))
  const marks = useMemo(() => {
    const out = new Map<string, string[]>(), add = (d: string | null, t: string) => { if (d) out.set(d, [...(out.get(d) ?? []), t]) }
    const linked = new Set<string>()
    for (const y of data.schoolYears ?? []) for (const s of y.slots) { if (s.curriculumQuarterId) linked.add(s.curriculumQuarterId); add(s.start, `Quarter ${s.number} starts`); add(s.end, `Quarter ${s.number} ends`) }
    for (const q of data.quarters) if (!linked.has(q.id)) { add(q.start, `${q.name} starts`); add(q.end, `${q.name} ends`) }
    return out
  }, [data.schoolYears, data.quarters])

  const past = sel.some(d => d < data.today), usable = sel.length > 0 && !past
  const reset = () => { setChoice(null); setNote(''); setReason('non-instructional'); setOther(''); plan.clear() }
  const pick = (d: string, shift: boolean) => {
    if (isWeekend(d)) return
    reset()
    if (shift && anchor) { setSel(datesInRange(anchor, d, true).filter(x => x >= data.today)); return }
    setAnchor(d)
    if (several) setSel(sel.includes(d) ? sel.filter(x => x !== d) : [...sel.filter(x => x >= data.today), d].sort())
    else setSel([d])
  }
  const goto = (d: string) => setYm({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) })
  const move = (n: number) => { const m = ym.m + n; setYm(m < 1 ? { y: ym.y - 1, m: 12 } : m > 12 ? { y: ym.y + 1, m: 1 } : { y: ym.y, m }) }
  const onKey = (e: React.KeyboardEvent, d: string) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!step) return
    e.preventDefault()
    const to = addDays(d, step); flushSync(() => goto(to))
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${to}"]`)?.focus()
  }
  const changes = (kind: ExceptionKind | null, over: { note?: string; scope?: DayScope; customType?: string | null } = {}) => ({ changes: sel.map(d => ({ day: d, kind, ...(kind ? { label: over.note ?? note, customType: over.customType ?? null } : {}), ...(over.scope ?? scope) })) })
  const choose = (c: Choice, over: { note?: string; scope?: DayScope; reason?: ExceptionKind } = {}) => {
    setChoice(c)
    plan.preview(changes(c === 'off' ? over.reason ?? reason : CHOICES.find(x => x.id === c)!.kind, over))
  }
  const chooseScope = (s: DayScope) => { setScope(s); if (choice && choice !== 'more') choose(choice, { scope: s }); else { setChoice(null); plan.clear() } }
  const chooseOther = (v: string) => { setOther(v); if (!v) { reset(); return } setChoice('more'); plan.preview(v === 'wednesday' ? changes('wednesday') : changes('custom', { customType: v })) }

  const scopeName = scope.classroomId ? data.classes.find(c => c.id === scope.classroomId)?.name ?? 'One class' : scope.grade ? `${scope.grade} grade` : 'All grades'
  const chosen = choice === 'more' ? (other === 'wednesday' ? 'Wednesday late start' : `“${other}” bell times`) : CHOICES.find(c => c.id === choice)?.title
  const what = sel.length === 1 ? dayText(sel[0]) : `${sel.length} days`
  const now = sel.length === 1 ? day(sel[0]) : []
  const current = sel.length ? [...new Set(sel.map(d => { const e = exceptionFor(data.exceptions, d, scope.classroomId ? data.classes.find(c => c.id === scope.classroomId)!.campaign_grade : scope.grade ?? '', scope.classroomId); return e && scopeKey(e) === scopeKey(scope) ? stateOf(e) : 'automatic' }))] : []
  const isNow = (c: Choice) => current.length === 1 && current[0] === c
  const upcoming = data.exceptions.filter(e => e.day >= data.today), earlier = data.exceptions.length - upcoming.length
  const nameOf = (s: DayScope) => s.classroomId ? data.classes.find(c => c.id === s.classroomId)?.name ?? 'One class' : s.grade ? `${s.grade} grade` : 'All grades'
  const edit = (row: CalendarException[]) => { const e = row[0]; reset(); setSel(row.map(x => x.day)); setAnchor(e.day); setSeveral(false); setNote(e.label); if (isClosure(e.kind)) setReason(e.kind); setScope(e.classroomId ? { classroomId: e.classroomId } : e.grade ? { grade: e.grade } : {}); goto(e.day); panel.current?.scrollIntoView({ block: 'nearest' }) }

  const weeks = monthGrid(ym.y, ym.m), firstDay = weeks.flat().find(Boolean)!, focusDay = sel.find(d => d.slice(0, 7) === firstDay.slice(0, 7)) ?? (data.today.slice(0, 7) === firstDay.slice(0, 7) ? data.today : firstDay)
  return (
    <div className="ac">
      <section className="panel ac-month" aria-labelledby="ac-m">
        <div className="ac-nav">
          <h2 id="ac-m" aria-live="polite">{MONTHS[ym.m - 1]} {ym.y}</h2>
          <button type="button" className="btn ghost" onClick={() => goto(data.today)}>Today</button>
          <button type="button" className="btn ghost ac-arrow" onClick={() => move(-1)} aria-label="Previous month">‹</button>
          <button type="button" className="btn ghost ac-arrow" onClick={() => move(1)} aria-label="Next month">›</button>
        </div>
        <table className="ac-grid" ref={grid} aria-labelledby="ac-m">
          <thead><tr>{WEEKDAYS.map(w => <th key={w} scope="col"><abbr title={w}>{w.slice(0, 3)}</abbr></th>)}</tr></thead>
          <tbody>{weeks.map((w, i) => <tr key={i}>{w.map((d, j) => {
            if (!d) return <td key={j} />
            const states = day(d), weekend = isWeekend(d), bounds = marks.get(d) ?? []
            const byGrade = grades.map(g => ({ g, on: [...new Set(states.filter(s => s.grade === g).map(s => s.state))] }))
            const one = new Set(states.map(s => s.state)).size === 1 ? states[0]?.state : null
            const parts = one ? [] : byGrade.flatMap(x => x.on.length === 1 ? (x.on[0] === 'automatic' || x.on[0] === 'late-start' ? [] : [{ key: x.g, state: x.on[0], text: `${x.g.slice(0, 1)} · ${STATE_TAG[x.on[0]]}` }]) : classParts(x.g, states))
            const words = weekend ? 'Weekend, off' : one ? STATE_LABEL[one] : states.map(s => `${s.name}: ${STATE_LABEL[s.state]}`).join('; ') || 'School day'
            const notes = [...new Set(states.map(s => s.note).filter(Boolean))]
            return <td key={j}><button type="button" data-day={d} tabIndex={d === focusDay ? 0 : -1} aria-disabled={weekend || undefined}
              className={`ac-day is-${weekend ? 'weekend' : one ?? 'mixed'}${sel.includes(d) ? ' sel' : ''}${d === data.today ? ' today' : ''}${d < data.today ? ' past' : ''}`}
              aria-pressed={sel.includes(d)} aria-current={d === data.today ? 'date' : undefined}
              aria-label={`${longDay(d)}: ${words}${notes.length ? `. ${notes.join(', ')}` : ''}${bounds.length ? `. ${bounds.join(', ')}` : ''}`}
              onClick={e => pick(d, e.shiftKey)} onKeyDown={e => onKey(e, d)}>
              <span className="ac-num">{Number(d.slice(8))}{d === data.today && <span className="ac-today">Today</span>}</span>
              {!weekend && one && STATE_TAG[one] && <span className={`ac-tag t-${one}`}>{STATE_TAG[one]}</span>}
              {!weekend && parts.map(x => <span key={x.key} className={`ac-tag t-${x.state}`}>{x.text}</span>)}
              {bounds.map(b => <span key={b} className="ac-bound">{/^Quarter \d/.test(b) ? b.replace('Quarter ', 'Q') : b.replace(/^.* (starts|ends)$/, 'Quarter $1')}</span>)}
            </button></td>
          })}</tr>)}</tbody>
        </table>
        <ul className="ac-legend" aria-label="What the labels mean">
          <li><span className="ac-tag t-off">Off</span> no class</li><li><span className="ac-tag t-delay">2-hr delay</span> delay bell times</li>
          <li><span className="ac-tag t-normal">Normal</span> standard times, set by you</li><li><span className="ac-tag t-late-start">Late start</span> automatic on Wednesdays</li>
          <li><span className="ac-bound">Q3 starts</span> quarter dates</li>
        </ul>
      </section>

      <section className="panel ac-panel" ref={panel} aria-labelledby="ac-day">
        <h2 id="ac-day">{!sel.length ? 'Choose a day' : sel.length === 1 ? longDay(sel[0]) : `${sel.length} days selected`}</h2>
        {!sel.length && <p className="muted">Select a date to turn it off, set a two-hour delay, or return it to the weekly schedule.</p>}
        {sel.length > 1 && <p className="muted">{dayText(sel[0])} to {dayText(sel[sel.length - 1])}. Weekends are left out.</p>}
        {now.length > 0 && <ul className="ac-now" aria-label="This day now">{[...new Map(now.map(s => [s.state + s.source + s.note, now.filter(x => x.state === s.state && x.source === s.source && x.note === s.note)])).values()].map(g => <li key={g[0].id}>
          <span className={`ac-tag t-${g[0].state}`}>{STATE_TAG[g[0].state] || 'Normal'}</span>
          <span>{g.length === now.length ? 'All classes' : g.map(ofClass).join(', ')}: {STATE_LABEL[g[0].state]}{g[0].note ? ` · ${g[0].note}` : ''}
            {g[0].source === 'bell-work' && <em> · set on the Bell Work page</em>}{g[0].source === 'quarter' && <em> · from the lesson plan dates</em>}{g[0].source === 'season' && <em> · holiday in Season Control</em>}</span></li>)}</ul>}
        {past && sel.length > 0 && <p className="notice">This day is in the past. It is teaching history and cannot be changed.</p>}

        <div className="ac-seg" role="group" aria-label="Who this is for">
          <button type="button" aria-pressed={!scopeKey(scope)} onClick={() => chooseScope({})}>All grades</button>
          {grades.map(g => <button key={g} type="button" aria-pressed={scope.grade === g} disabled={!data.scopes} onClick={() => chooseScope({ grade: g })}>{g}</button>)}
        </div>
        {data.scopes ? <label className="ac-one">One class only
          <select value={scope.classroomId ?? ''} onChange={e => chooseScope(e.target.value ? { classroomId: e.target.value } : {})}><option value="">No, use the choice above</option>
            {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          : <p className="small muted">Normal days and days for one grade or class need database migration 103 (pending review).</p>}
        {scope.classroomId && <p className="small muted">Only {scopeName} changes. The other {data.classes.find(c => c.id === scope.classroomId)?.campaign_grade} grade classes keep their day and their lesson dates.</p>}

        <div className="ac-choices" role="group" aria-label={`Schedule for ${what}`}>
          {CHOICES.map(c => <button key={c.id} type="button" className={`ac-choice c-${c.id}`} aria-pressed={choice === c.id} disabled={!usable || (c.id === 'normal' && !data.scopes)} onClick={() => choose(c.id)}>
            <span className="ac-choice-t">{c.title}{isNow(c.id) && <span className="ac-is">Now</span>}</span><span className="ac-choice-x">{c.text}</span></button>)}
        </div>
        <div className="ac-result" aria-live="polite">
          {plan.msg && <p className={`notice ${plan.msg.err ? 'err' : 'ok'}`} role={plan.msg.err ? 'alert' : 'status'}>{plan.msg.t}</p>}
          {plan.busy && !plan.plan && <p className="muted">Checking lessons and Bell Work…</p>}
          {choice && plan.plan && <>
            <h3>{chosen} · {scopeName} · {what}</h3>
            <div className="row"><button type="button" className="btn primary" disabled={plan.busy} onClick={() => plan.save(`Saved: ${chosen} for ${scopeName}, ${what}.`, () => { setChoice(null); setNote(''); setOther('') })}>{plan.busy ? 'Saving…' : 'Save this change'}</button>
              <button type="button" className="btn ghost" disabled={plan.busy} onClick={reset}>Cancel</button></div>
            <Effects plan={plan.plan} /></>}
        </div>
        <details className="ac-more"><summary>Note, reason and other schedules</summary><div className="stack">
          <label>Note (optional)<input value={note} maxLength={80} placeholder="Snow day, ILEARN, Spring Break" onChange={e => setNote(e.target.value)} onBlur={() => { if (choice && choice !== 'more' && plan.plan) choose(choice) }} /></label>
          <label>Reason for a day off<select value={reason} onChange={e => { const r = e.target.value as ExceptionKind; setReason(r); if (choice === 'off') choose('off', { reason: r }) }}>
            {[...CLOSURE_KINDS].reverse().map(k => <option key={k} value={k}>{k === 'non-instructional' ? 'No reason given' : KIND_LABEL[k]}</option>)}</select></label>
          <label>Another bell schedule<select value={other} disabled={!usable} onChange={e => chooseOther(e.target.value)}><option value="">None</option><option value="wednesday">Wednesday late start</option>
            {customTypes.map(t => <option key={t} value={t}>{t}</option>)}</select>{!customTypes.length && <span className="small muted">Your own bell schedules, added on the Bell Work page, appear here.</span>}</label>
        </div></details>
        <details className="ac-more"><summary>Select several days</summary><div className="stack">
          <label className="ac-check"><input type="checkbox" checked={several} onChange={e => { setSeveral(e.target.checked); reset() }} /> Tap days in the month to add or remove them</label>
          <div className="ac-range"><label>From<input type="date" value={range.from} min={data.today} onChange={e => setRange({ ...range, from: e.target.value })} /></label>
            <label>To<input type="date" value={range.to} min={data.today} onChange={e => setRange({ ...range, to: e.target.value })} /></label>
            <button type="button" className="btn" disabled={!validDay(range.from) || !validDay(range.to)} onClick={() => { try { const r = datesInRange(range.from, range.to, true).filter(d => d >= data.today); reset(); setSel(r); setAnchor(r[0] ?? null); if (r[0]) goto(r[0]) } catch (e) { plan.setMsg({ t: (e as Error).message, err: true }) } }}>Select these days</button></div>
          <p className="small muted">With a keyboard: click the first day, hold Shift and click the last day.</p>
        </div></details>

      </section>

      <SchoolYears data={data} />

      <section className="panel ac-list" aria-labelledby="ac-l">
        <h2 id="ac-l">Changed days</h2>
        {upcoming.length ? <ul>{inRows(upcoming).map(row => ({ row, e: row[0], when: row.length > 1 ? `${dayText(row[0].day)} to ${dayText(row[row.length - 1].day)}` : dayText(row[0].day) })).map(({ row, e, when }) => <li key={e.day + scopeKey(e)}>
          <span className={`ac-tag t-${stateOf(e)}`}>{STATE_TAG[stateOf(e)]}</span>
          <span className="ac-list-t"><strong>{when}</strong> · {nameOf(e)}{e.customType ? ` · ${e.customType}` : ''}{isClosure(e.kind) && e.kind !== 'non-instructional' ? ` · ${KIND_LABEL[e.kind]}` : ''}{e.label ? ` · ${e.label}` : ''}</span>
          <button type="button" className="btn ghost" onClick={() => edit(row)} aria-label={`Change ${when}, ${nameOf(e)}`}>Change</button></li>)}</ul>
          : <p className="muted">Every school day follows the weekly schedule. Add your school’s holidays and breaks when you have the dates.</p>}
        {(data.history.length > 0 || earlier > 0) && <details className="ac-more"><summary>Earlier changes ({data.history.length + earlier})</summary><ul>
          {data.exceptions.filter(e => e.day < data.today).map(e => <li key={'p' + e.day + scopeKey(e)}><span className="ac-list-t">{dayText(e.day)} · {nameOf(e)} · {STATE_LABEL[stateOf(e)]}{e.label ? ` · ${e.label}` : ''}</span></li>)}
          {data.history.map((h, i) => <li key={i}><span className="ac-list-t muted">{dayText(h.day)} · {nameOf({ grade: h.grade ?? undefined, classroomId: h.classroom_id ?? undefined })} · {KIND_LABEL[h.kind as ExceptionKind] ?? h.kind}{h.label ? ` · ${h.label}` : ''} · replaced or removed {h.removed_at.slice(0, 10)}</span></li>)}</ul></details>}
        <Semesters data={data} />
      </section>
    </div>
  )
}
