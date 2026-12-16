'use client'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { applyImportAction, discardImportAction } from '@/app/actions/curriculum'
import { OPENING_LABEL, OPENING_MODES, type OpeningMode } from '@/lib/curriculum/opening'

const GRADES = ['6th', '7th', '8th'] as const
const ACTION_LABEL: Record<string, string> = { new: 'New', unchanged: 'Unchanged', update: 'Updated', review: 'Check match' }

export function ImportReview({ preview }: { preview: any }) {
  const router = useRouter(), [busy, start] = useTransition()
  const wb = preview.parsed.workbook, plans = preview.parsed.plans
  const present = GRADES.filter(g => wb.grades[g])
  const [grades, setGrades] = useState<string[]>(present)
  const [quarter, setQuarter] = useState({ name: wb.quarter.start ? `Quarter starting ${wb.quarter.start}` : 'New quarter', start: wb.quarter.start ?? '', end: wb.quarter.end ?? '', daysOff: (wb.quarter.daysOff ?? []).join('\n') })
  const [rows, setRows] = useState<Record<string, { action?: string; openingMode?: OpeningMode }>>({})
  const [retire, setRetire] = useState<string[]>([])
  const [tab, setTab] = useState<string>(present[0] ?? '6th')
  const [message, setMessage] = useState(''), [receipt, setReceipt] = useState<any>(null)
  const applied = preview.status !== 'previewed'
  const errors = wb.issues.filter((i: any) => i.level === 'error'), warnings = wb.issues.filter((i: any) => i.level === 'warning'), infos = wb.issues.filter((i: any) => i.level === 'info')
  const daysOff = quarter.daysOff.split(/[\s,]+/).filter(Boolean)
  const badDates = daysOff.filter((d: string) => !/^\d{4}-\d{2}-\d{2}$/.test(d))
  const totals = useMemo(() => present.reduce((n, g) => n + wb.grades[g].counts.numbered, 0), [present, wb])

  const apply = () => start(async () => {
    const r = await applyImportAction({ importId: preview.id, quarter: { name: quarter.name, start: quarter.start, end: quarter.end, daysOff }, grades: grades as any, rows: rows as any, retire })
    if (!r.ok) { setMessage(r.error); return }
    setReceipt(r.data); setMessage('Applied. The receipt below lists every change; the original workbook is kept with this import.'); router.refresh()
  })
  return <section className="panel stack import-review">
    <div className="row spread"><h2>Review: {preview.filename}</h2><span className="muted">{Math.ceil(preview.byte_size / 1024)} KB · SHA-256 {preview.sha256.slice(0, 12)}… · {applied ? preview.status : 'not applied yet'}</span></div>
    <div className="cards">
      {present.map(g => { const c = wb.grades[g].counts; return <div key={g} className="card">
        <div className="kicker">{g} grade · “{wb.grades[g].sheet}”</div><strong className="big">{c.numbered}</strong><span>numbered days</span>
        <small>{c.flex} flex · {c.otherUnnumbered} other unnumbered · {c.makeup} makeup · {c.boss} Boss · {c.optionalProject} optional project</small>
        <small>Openings: {c.writtenRequired} required written · {c.writtenOptional} optional · {c.typing} Typing.com · {c.otherOpening} other · {c.noOpening} none</small>
        {c.withLocation > 0 && <small>{c.withLocation} with a classroom location</small>}
        {c.proposedDone > 0 && <small>{c.proposedDone} marked Done in the workbook (proposed only; you confirm completion per class)</small>}
      </div> })}
      <div className="card"><div className="kicker">Whole workbook</div><strong className="big">{totals}</strong><span>numbered lessons</span><small>{wb.quarter.instructionalDays ?? '—'} instructional days · {wb.formulaCells} formula cells read as stored values</small></div>
    </div>
    <fieldset className="stack" disabled={applied}><legend>Quarter calendar</legend>
      <div className="row"><label>Name<input value={quarter.name} onChange={e => setQuarter({ ...quarter, name: e.target.value })} /></label>
        <label>Start<input type="date" value={quarter.start} onChange={e => setQuarter({ ...quarter, start: e.target.value })} /></label>
        <label>End<input type="date" value={quarter.end} onChange={e => setQuarter({ ...quarter, end: e.target.value })} /></label></div>
      <label>Days off (one date per line)<textarea rows={4} value={quarter.daysOff} onChange={e => setQuarter({ ...quarter, daysOff: e.target.value })} /></label>
      {Object.entries(wb.quarter.daysOffSources ?? {}).length > 0 && <p className="muted">Found: {Object.entries(wb.quarter.daysOffSources).map(([d, why]) => `${d} (${why})`).join(' · ')}</p>}
      {badDates.length > 0 && <p className="notice err">Use YYYY-MM-DD dates: {badDates.join(', ')}</p>}
    </fieldset>
    {(errors.length > 0 || warnings.length > 0) && <div className="stack"><h3>Check before applying</h3><ul className="issues">
      {[...errors, ...warnings].slice(0, 200).map((i: any, k: number) => <li key={k} className={i.level}>{i.level === 'error' ? 'Error' : 'Warning'} · {i.grade ? `${i.grade}${i.row ? ` row ${i.row}` : ''}: ` : ''}{i.message}</li>)}
    </ul></div>}
    {infos.length > 0 && <details><summary>{infos.length} notes</summary><ul className="issues">{infos.map((i: any, k: number) => <li key={k}>{i.grade ? `${i.grade}${i.row ? ` row ${i.row}` : ''}: ` : ''}{i.message}</li>)}</ul></details>}
    <fieldset disabled={applied} className="row apply-grades"><legend>Grades to apply</legend>{present.map(g => <label key={g} className="check"><input type="checkbox" checked={grades.includes(g)} onChange={e => setGrades(e.target.checked ? [...grades, g] : grades.filter(x => x !== g))} />{g} grade</label>)}</fieldset>
    <div className="row tabs" role="tablist">{present.map(g => <button key={g} role="tab" aria-selected={tab === g} className={'btn' + (tab === g ? ' primary' : ' ghost')} onClick={() => setTab(g)}>{g} grade rows</button>)}</div>
    {wb.grades[tab] && <GradeRows sheet={wb.grades[tab]} plan={plans[tab]} rows={rows} setRows={setRows} disabled={applied} retire={retire} setRetire={setRetire} />}
    {wb.standardsKey && <details><summary>Standards Key ({wb.standardsKey.rows.length} rows, kept as written)</summary><div className="table-wrap"><table><tbody>{wb.standardsKey.rows.slice(0, 80).map((r: string[], k: number) => <tr key={k}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div></details>}
    {!applied && <div className="row sticky-actions">
      <button className="btn primary" disabled={busy || !grades.length || errors.length > 0 || badDates.length > 0 || !quarter.start || !quarter.end} onClick={apply}>Apply {grades.join(', ')} grade curriculum</button>
      <button className="btn ghost" disabled={busy} onClick={() => start(async () => { const r = await discardImportAction(preview.id); if (r.ok) router.push('/teacher/curriculum'); else setMessage(r.error) })}>Discard preview</button>
      {errors.length > 0 && <span className="notice err">Fix the errors in the workbook and upload it again.</span>}
    </div>}
    {message && <p className="notice" role="status">{message}</p>}
    {(receipt ?? preview.receipt) && <div className="stack"><h3>Receipt</h3><ul>{Object.entries((receipt ?? preview.receipt).grades).map(([g, t]: [string, any]) => <li key={g}>{g}: {t.created} created · {t.updated} updated (earlier versions kept) · {t.unchanged} unchanged{t.replaced ? ` · ${t.replaced} replaced your edits with the workbook` : ''} · {t.skipped} skipped · {t.retired} retired · {t.rescheduled} with new workbook dates</li>)}</ul>
      <p className="muted">Published displays, Bell Work questions and student responses were not changed. Class pacing plans are not changed yet: <a href="/teacher/curriculum/reconcile">update class plans</a> class by class, with a preview.</p></div>}
  </section>
}

function GradeRows({ sheet, plan, rows, setRows, disabled, retire, setRetire }: any) {
  const byRow = new Map(plan.rows.map((p: any) => [p.row, p]))
  return <div className="stack">
    <div className="table-wrap"><table className="rows"><thead><tr><th>Row</th><th>Date</th><th>Day</th><th>Lesson / Activity</th><th>Opening</th><th>Location</th><th>Match</th></tr></thead><tbody>
      {sheet.rows.map((r: any) => { const p: any = byRow.get(r.row), key = p.key, choice = rows[key] ?? {}
        const defaultAction = p.action === 'new' ? 'new' : p.action === 'unchanged' ? 'keep' : p.action === 'update' ? 'update' : 'skip'
        return <tr key={r.row} className={r.numbered ? '' : 'unnumbered'}>
          <td>{r.row}</td><td>{r.date ?? <span className="warn-text">{r.dateText || '—'}</span>}</td><td>{r.dayNumber ?? (r.kind === 'flex' ? 'Flex' : '—')}</td>
          <td><strong>{r.title || <em>blank</em>}</strong><div className="muted small">{r.world}{r.tags.length ? ` · ${r.tags.join(', ')}` : ''}</div>
            {r.bellWork && <div className="small">Q: {r.bellWork.slice(0, 140)}{r.bellWork.length > 140 ? '…' : ''}</div>}</td>
          <td><select disabled={disabled} aria-label={`Opening for row ${r.row}`} value={choice.openingMode ?? r.openingMode} onChange={e => setRows({ ...rows, [key]: { ...choice, openingMode: e.target.value } })}>
            {OPENING_MODES.map(m => <option key={m} value={m}>{OPENING_LABEL[m]}</option>)}</select><div className="muted small">{r.openingReason}</div></td>
          <td>{r.location ? <><strong>{r.location}</strong><div className="muted small">from {r.locationSource}</div></> : ''}</td>
          <td><span className={'badge ' + p.action}>{ACTION_LABEL[p.action]}</span>{p.matchedBy && <div className="muted small">{p.matchedBy}</div>}
            {p.action !== 'new' && <select disabled={disabled} aria-label={`Decision for row ${r.row}`} value={choice.action ?? defaultAction} onChange={e => setRows({ ...rows, [key]: { ...choice, action: e.target.value } })}>
              <option value="update">{p.edited?.length ? 'Update, keep my edits (keeps its history)' : 'Update the matched item (keeps its history)'}</option>{p.edited?.length > 0 && <option value="replace">Use the workbook (replace my edits)</option>}<option value="keep">Keep the existing version</option><option value="new">Treat as a new item</option><option value="skip">Skip this row</option></select>}
            {p.action === 'new' && <select disabled={disabled} aria-label={`Decision for row ${r.row}`} value={choice.action ?? 'new'} onChange={e => setRows({ ...rows, [key]: { ...choice, action: e.target.value } })}><option value="new">Create</option><option value="skip">Skip this row</option></select>}
            {p.changes.length > 0 && <details><summary>{p.changes.length} changed field{p.changes.length > 1 ? 's' : ''}</summary><dl className="diff">{p.changes.map((c: any) => <div key={c.field}><dt>{c.label}</dt><dd><del>{String(c.before) || '(blank)'}</del><ins>{String(c.after) || '(blank)'}</ins></dd></div>)}</dl></details>}
            {p.edited?.length > 0 && <div className="small le-edited">✎ Has your permanent edits{p.conflicts?.length ? '' : ': kept'}</div>}
            {p.conflicts?.length > 0 && <details open className="conflicts"><summary className="warn-text">{p.conflicts.length} conflict{p.conflicts.length > 1 ? 's' : ''} with your edits</summary><dl className="diff">{p.conflicts.map((c: any) => <div key={c.field}><dt>{c.label}</dt><dd><div className="small">Yours (kept by default): <ins>{c.mine || '(blank)'}</ins></div><div className="small">Workbook now: <del>{c.workbookNow || '(blank)'}</del></div></dd></div>)}</dl></details>}
            {p.tooLong.length > 0 && <div className="warn-text small">Too long: {p.tooLong.join(', ')}</div>}
          </td></tr> })}
    </tbody></table></div>
    {plan.notInWorkbook.length > 0 && <fieldset disabled={disabled} className="stack"><legend>Existing items not in this workbook ({plan.notInWorkbook.length})</legend>
      <p className="muted">They stay in the curriculum unless you retire them. Retiring never deletes anything and never affects past lessons or grades.</p>
      {plan.notInWorkbook.map((x: any) => <label key={x.id} className="check"><input type="checkbox" checked={retire.includes(x.id)} onChange={e => setRetire(e.target.checked ? [...retire, x.id] : retire.filter((y: string) => y !== x.id))} />Retire “{x.title}”</label>)}
    </fieldset>}
  </div>
}
