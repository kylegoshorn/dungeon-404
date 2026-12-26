'use client'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { previewCalendarAction, saveCalendarAction } from '@/app/actions/calendar'
import { tooEarlyNotice } from '@/lib/bell-work/school-day-model'
import {
  CLOSURE_KINDS, MODIFIED_KINDS, KIND_LABEL, KIND_TAG, applyChanges, datesInRange, isClosure, isWeekend, monthGrid, validDay,
  type CalendarException, type ExceptionChange, type ExceptionKind,
} from '@/lib/calendar/academic-model'

type Data = {
  today: string
  exceptions: CalendarException[]
  history: { day: string; kind: string; label: string; removed_at: string }[]
  semesters: { id: string; name: string; start: string; end: string }[]
  quarters: { id: string; name: string; start: string; end: string; daysOff: string[]; plans: number }[]
  classes: { id: string; name: string }[]
  bellTypes: Record<string, string[]>
}
type Preview = Awaited<ReturnType<typeof previewCalendarAction>> extends { ok: true; data: infer D } | unknown ? D : never
type Sem = { id: string | null; name: string; start: string; end: string; remove?: boolean }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const long = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const short = (d: string | null) => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'not scheduled'

export function AcademicCalendar({ data }: { data: Data }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [ym, setYm] = useState({ y: Number(data.today.slice(0, 4)), m: Number(data.today.slice(5, 7)) })
  const [sel, setSel] = useState<string[]>([])
  const [anchor, setAnchor] = useState<string | null>(null)
  const [changes, setChanges] = useState<Map<string, ExceptionChange>>(new Map())
  const [kind, setKind] = useState<ExceptionKind>('holiday')
  const [label, setLabel] = useState('')
  const [customType, setCustomType] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [sems, setSems] = useState<Sem[]>(data.semesters.map(s => ({ ...s })))
  const [quarters, setQuarters] = useState(data.quarters.map(q => ({ id: q.id, start: q.start, end: q.end })))
  const [preview, setPreview] = useState<Preview | null>(null)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)

  const live = useMemo(() => new Map(data.exceptions.map(e => [e.day, e])), [data.exceptions])
  const shown = useMemo(() => new Map(applyChanges(data.exceptions, [...changes.values()]).map(e => [e.day, e])), [data.exceptions, changes])
  const legacyOff = useMemo(() => new Set(data.quarters.flatMap(q => q.daysOff)), [data.quarters])
  const customTypes = useMemo(() => [...new Set(Object.values(data.bellTypes).flat())].filter(t => !['standard', 'wednesday', 'delay'].includes(t)).sort(), [data.bellTypes])
  const editable = (d: string) => d >= data.today && !isWeekend(d)
  const stale = () => { setPreview(null); setMsg(null) }

  const pick = (d: string, shift: boolean) => {
    if (!editable(d)) return
    if (shift && anchor) { const r = datesInRange(anchor, d, true).filter(editable); setSel([...new Set([...sel, ...r])]) }
    else { setSel(sel.includes(d) ? sel.filter(x => x !== d) : [...sel, d]); setAnchor(d) }
  }
  const stage = (remove: boolean) => {
    if (!sel.length) return
    if (!remove && kind === 'custom' && !customType) { setMsg({ t: 'Choose the custom bell schedule first.', err: true }); return }
    const next = new Map(changes)
    for (const day of sel) {
      if (remove) { if (live.has(day)) next.set(day, { day, kind: null }); else next.delete(day) }
      else next.set(day, { day, kind, label: label.trim(), customType: kind === 'custom' ? customType : null })
    }
    setChanges(next); setSel([]); stale()
  }
  const undo = (day: string) => { const next = new Map(changes); next.delete(day); setChanges(next); stale() }
  const edit = (e: CalendarException) => { setSel([e.day]); setKind(e.kind); setLabel(e.label); setCustomType(e.customType ?? ''); setYm({ y: Number(e.day.slice(0, 4)), m: Number(e.day.slice(5, 7)) }) }

  const semChanged = JSON.stringify(sems) !== JSON.stringify(data.semesters.map(s => ({ ...s })))
  const qChanged = quarters.filter(q => { const o = data.quarters.find(x => x.id === q.id)!; return o.start !== q.start || o.end !== q.end })
  const input = () => ({
    changes: [...changes.values()],
    semesters: semChanged ? [...sems.filter(s => s.remove && s.id).map(s => ({ id: s.id, remove: true })), ...sems.filter(s => !s.remove).filter(s => { const o = data.semesters.find(x => x.id === s.id); return !o || o.name !== s.name || o.start !== s.start || o.end !== s.end }).map(s => ({ id: s.id, name: s.name, start: s.start, end: s.end }))] : [],
    quarters: qChanged,
  })
  const dirty = changes.size > 0 || semChanged || qChanged.length > 0
  const runPreview = () => start(async () => {
    const r = await previewCalendarAction(input())
    if (r.ok) { setPreview(r.data as Preview); setMsg(null) } else { setPreview(null); setMsg({ t: r.error, err: true }) }
  })
  const save = () => start(async () => {
    if (!preview) return
    const r = await saveCalendarAction(input(), (preview as { token: string }).token)
    if (r.ok) { setChanges(new Map()); setPreview(null); setMsg({ t: 'Calendar saved. Lessons and bell schedules are updated.' + tooEarlyNotice(r.data.tooEarly) }); router.refresh() }
    else { setPreview(null); setMsg({ t: r.error, err: true }) }
  })

  const grid = monthGrid(ym.y, ym.m)
  const move = (n: number) => { const m = ym.m + n; setYm(m < 1 ? { y: ym.y - 1, m: 12 } : m > 12 ? { y: ym.y + 1, m: 1 } : { y: ym.y, m }) }
  const term = (d: string) => [...data.quarters.filter(q => d >= q.start && d <= q.end).map(q => q.name), ...sems.filter(s => !s.remove && d >= s.start && d <= s.end).map(s => s.name)]
  const p = preview as null | { summary: { added: number; changed: number; removed: number; warnings: string[] }; pacing: { quarterId: string; name: string; daysBefore: number; daysAfter: number; classes: { name: string; grade: string; overflow: number; changes: { label: string; before: string | null; after: string | null }[] }[] }[]; bell: { day: string; kind: string; classes: { name: string; effect: string; warning: string | null }[] }[]; semesters: number }

  return (
    <div className="cal-layout">
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role={msg.err ? 'alert' : 'status'}>{msg.t}</p>}
      <section className="panel stack cal-month" aria-labelledby="cal-m">
        <div className="row cal-nav">
          <button type="button" className="btn sm ghost" onClick={() => move(-1)} aria-label="Previous month">‹ Previous</button>
          <h2 id="cal-m">{MONTHS[ym.m - 1]} {ym.y}</h2>
          <button type="button" className="btn sm ghost" onClick={() => move(1)} aria-label="Next month">Next ›</button>
          <button type="button" className="btn sm ghost" onClick={() => setYm({ y: Number(data.today.slice(0, 4)), m: Number(data.today.slice(5, 7)) })}>Today</button>
        </div>
        <p className="small muted">Tap days to select them. Shift-tap selects every weekday between two days. Past days and weekends cannot be selected.</p>
        <table className="cal-grid" role="grid" aria-labelledby="cal-m">
          <thead><tr>{WEEK.map(w => <th key={w} scope="col">{w}</th>)}</tr></thead>
          <tbody>{grid.map((w, i) => <tr key={i}>{w.map((d, j) => {
            if (!d) return <td key={j} />
            const e = shown.get(d), ch = changes.has(d), off = !e && legacyOff.has(d)
            const status = isWeekend(d) ? 'weekend' : e ? (isClosure(e.kind) ? 'closure' : 'modified') : off ? 'closure' : 'school'
            const t = term(d)
            const desc = `${long(d)}: ${isWeekend(d) ? 'Weekend' : e ? KIND_LABEL[e.kind] + (e.label ? ` — ${e.label}` : '') : off ? 'Day off (quarter setup)' : 'School day'}${ch ? ' (unsaved)' : ''}${t.length ? ` · ${t.join(', ')}` : ''}`
            return <td key={j}><button type="button" className={`cal-day ${status}${sel.includes(d) ? ' sel' : ''}${ch ? ' changed' : ''}${d === data.today ? ' today' : ''}${d < data.today ? ' past' : ''}${t.length ? '' : ' outside'}`}
              aria-pressed={sel.includes(d)} aria-label={desc} title={desc} disabled={!editable(d)} onClick={ev => pick(d, ev.shiftKey)}>
              <span className="cal-num">{Number(d.slice(8))}</span>
              {e && <span className="cal-tag">{KIND_TAG[e.kind]}</span>}
              {off && <span className="cal-tag">Off</span>}
            </button></td>
          })}</tr>)}</tbody>
        </table>
        <ul className="cal-legend" aria-label="Legend">
          <li><span className="cal-swatch school" /> School day</li><li><span className="cal-swatch closure" /> No school (lessons move)</li>
          <li><span className="cal-swatch modified" /> Modified schedule (lessons stay)</li><li><span className="cal-swatch weekend" /> Weekend</li><li><span className="cal-swatch changed" /> Unsaved change</li>
        </ul>
      </section>

      <section className="panel stack" aria-labelledby="cal-mark">
        <h2 id="cal-mark">Mark selected days {sel.length ? `(${sel.length})` : ''}</h2>
        <fieldset className="row cal-range"><legend className="small">Or select a range</legend>
          <label>From<input type="date" value={range.from} min={data.today} onChange={e => setRange({ ...range, from: e.target.value })} /></label>
          <label>To<input type="date" value={range.to} min={data.today} onChange={e => setRange({ ...range, to: e.target.value })} /></label>
          <button type="button" className="btn sm" disabled={!validDay(range.from) || !validDay(range.to)} onClick={() => { try { setSel([...new Set([...sel, ...datesInRange(range.from, range.to, true).filter(editable)])]) } catch (e) { setMsg({ t: (e as Error).message, err: true }) } }}>Select weekdays</button>
        </fieldset>
        <label>Day type<select value={kind} onChange={e => setKind(e.target.value as ExceptionKind)}>
          <optgroup label="No school (lessons move to the next school day)">{CLOSURE_KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</optgroup>
          <optgroup label="School with a different schedule (lessons stay)">{MODIFIED_KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</optgroup>
        </select></label>
        {kind === 'custom' && <label>Bell schedule<select value={customType} onChange={e => setCustomType(e.target.value)}>
          <option value="">Choose…</option>{customTypes.map(t => <option key={t}>{t}</option>)}
        </select>{!customTypes.length && <span className="small muted">No custom bell schedules yet. Add one in Bell Work → Schedule, or use Wednesday / Two-hour delay.</span>}</label>}
        <label>Note (optional)<input value={label} maxLength={80} placeholder="e.g. Winter Break, Snow day" onChange={e => setLabel(e.target.value)} /></label>
        <div className="row wrap">
          <button type="button" className="btn primary" disabled={!sel.length} onClick={() => stage(false)}>Mark {sel.length || ''} day{sel.length === 1 ? '' : 's'}</button>
          <button type="button" className="btn ghost" disabled={!sel.length} onClick={() => stage(true)}>Remove exception</button>
          <button type="button" className="btn ghost" disabled={!sel.length} onClick={() => setSel([])}>Clear selection</button>
        </div>
        {changes.size > 0 && <div className="stack"><h3>Unsaved changes</h3><ul className="list cal-changes">{[...changes.values()].sort((a, b) => a.day.localeCompare(b.day)).map(c =>
          <li key={c.day}><span>{short(c.day)}: {c.kind ? KIND_LABEL[c.kind] + (c.label ? ` — ${c.label}` : '') : <em>remove {live.get(c.day) ? KIND_LABEL[live.get(c.day)!.kind] : 'exception'}</em>}</span>
            <button type="button" className="btn xs ghost" onClick={() => undo(c.day)} aria-label={`Undo change on ${long(c.day)}`}>Undo</button></li>)}</ul></div>}
      </section>

      <section className="panel stack" aria-labelledby="cal-terms">
        <h2 id="cal-terms">Semesters and quarters</h2>
        <table className="cal-terms"><thead><tr><th>Name</th><th>Starts</th><th>Ends</th><th /></tr></thead><tbody>
          {sems.map((s, i) => s.remove ? null : <tr key={s.id ?? `new${i}`}>
            <td><input aria-label="Semester name" value={s.name} maxLength={60} onChange={e => { setSems(sems.map((x, n) => n === i ? { ...x, name: e.target.value } : x)); stale() }} /></td>
            <td><input type="date" aria-label={`${s.name || 'Semester'} start`} value={s.start} onChange={e => { setSems(sems.map((x, n) => n === i ? { ...x, start: e.target.value } : x)); stale() }} /></td>
            <td><input type="date" aria-label={`${s.name || 'Semester'} end`} value={s.end} onChange={e => { setSems(sems.map((x, n) => n === i ? { ...x, end: e.target.value } : x)); stale() }} /></td>
            <td><button type="button" className="btn xs ghost" onClick={() => { setSems(s.id ? sems.map((x, n) => n === i ? { ...x, remove: true } : x) : sems.filter((_, n) => n !== i)); stale() }}>Remove</button></td>
          </tr>)}
          {quarters.map((q, i) => { const o = data.quarters[i], past = o.end < data.today; return <tr key={q.id}>
            <td>{o.name} <span className="chip">quarter{o.plans ? ` · ${o.plans} class plan${o.plans === 1 ? '' : 's'}` : ''}</span></td>
            <td><input type="date" aria-label={`${o.name} start`} value={q.start} disabled={past || o.start < data.today} onChange={e => { setQuarters(quarters.map((x, n) => n === i ? { ...x, start: e.target.value } : x)); stale() }} /></td>
            <td><input type="date" aria-label={`${o.name} end`} value={q.end} disabled={past} onChange={e => { setQuarters(quarters.map((x, n) => n === i ? { ...x, end: e.target.value } : x)); stale() }} /></td>
            <td>{past && <span className="chip">archived</span>}</td></tr> })}
        </tbody></table>
        {!data.quarters.length && <p className="small muted">No curriculum quarter yet. Import your curriculum to plan lessons by date; exceptions still update bell schedules.</p>}
        <div><button type="button" className="btn sm ghost" disabled={sems.filter(s => !s.remove).length >= 6} onClick={() => { setSems([...sems, { id: null, name: sems.length ? 'Spring Semester' : 'Fall Semester', start: '', end: '' }]); stale() }}>Add a semester</button></div>
      </section>

      <section className="panel stack cal-preview" aria-labelledby="cal-pv">
        <h2 id="cal-pv">Preview and save</h2>
        <div className="row wrap">
          <button type="button" className="btn" disabled={!dirty || pending} onClick={runPreview}>{pending && !p ? 'Working…' : 'Preview changes'}</button>
          <button type="button" className="btn primary" disabled={!p || pending} onClick={save}>Save calendar</button>
          {dirty && <button type="button" className="btn ghost" disabled={pending} onClick={() => { setChanges(new Map()); setSems(data.semesters.map(s => ({ ...s }))); setQuarters(data.quarters.map(q => ({ id: q.id, start: q.start, end: q.end }))); stale() }}>Discard changes</button>}
        </div>
        {!dirty && <p className="small muted">Mark days or change dates, then preview. Nothing is saved until you choose Save calendar.</p>}
        {p && <div className="stack" aria-live="polite">
          <p><strong>{p.summary.added}</strong> new, <strong>{p.summary.changed}</strong> changed, <strong>{p.summary.removed}</strong> removed exception{p.summary.removed === 1 ? '' : 's'}{p.semesters ? `; ${p.semesters} semester change${p.semesters === 1 ? '' : 's'}` : ''}.</p>
          {p.summary.warnings.map(w => <p key={w} className="notice warn">{w}</p>)}
          {p.pacing.map(q => <div key={q.quarterId} className="stack">
            <h3>{q.name}: {q.daysBefore} → {q.daysAfter} instructional days</h3>
            {q.classes.map(c => <details key={c.name} open={c.changes.length > 0 && c.changes.length <= 12}>
              <summary>{c.name}: {c.changes.length ? `${c.changes.length} lesson${c.changes.length === 1 ? '' : 's'} move` : 'no lessons move'}{c.overflow ? ` · ${c.overflow} lesson${c.overflow === 1 ? '' : 's'} no longer fit before the quarter ends` : ''}</summary>
              {c.changes.length > 0 && <table className="cal-moves"><thead><tr><th>Lesson</th><th>From</th><th>To</th></tr></thead><tbody>
                {c.changes.map((m, i) => <tr key={i}><td>{m.label}</td><td>{short(m.before)}</td><td>{short(m.after)}</td></tr>)}</tbody></table>}
            </details>)}
          </div>)}
          {p.bell.length > 0 && <details><summary>Bell schedules on {p.bell.length} day{p.bell.length === 1 ? '' : 's'}</summary>
            <ul className="list">{p.bell.map(b => <li key={b.day}><strong>{short(b.day)}</strong> · {b.kind}: {b.classes.map(c => `${c.name}: ${c.effect}`).join('; ') || 'no classes'}</li>)}</ul></details>}
        </div>}
      </section>

      <section className="panel stack" aria-labelledby="cal-list">
        <h2 id="cal-list">Exceptions ({data.exceptions.length})</h2>
        {data.exceptions.length ? <ul className="list cal-exc">{data.exceptions.map(e => <li key={e.day} className={isClosure(e.kind) ? 'closure' : 'modified'}>
          <span><strong>{short(e.day)}</strong> · {KIND_LABEL[e.kind]}{e.customType ? ` (${e.customType})` : ''}{e.label ? ` — ${e.label}` : ''}</span>
          {e.day >= data.today && <span className="row"><button type="button" className="btn xs ghost" onClick={() => edit(e)}>Edit</button>
            <button type="button" className="btn xs ghost" onClick={() => { setChanges(new Map(changes).set(e.day, { day: e.day, kind: null })); stale() }}>Remove</button></span>}
        </li>)}</ul> : <p className="muted">No exceptions yet. No district calendar is preloaded: add your school&apos;s holidays and breaks here.</p>}
        {data.history.length > 0 && <details><summary>History ({data.history.length} earlier version{data.history.length === 1 ? '' : 's'})</summary>
          <ul className="list small">{data.history.map((h, i) => <li key={i}>{short(h.day)} · {KIND_LABEL[h.kind as ExceptionKind] ?? h.kind}{h.label ? ` — ${h.label}` : ''} <span className="muted">(changed {h.removed_at.slice(0, 10)})</span></li>)}</ul></details>}
      </section>
    </div>
  )
}
