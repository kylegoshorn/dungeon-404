'use client'
// Quarterly Setup Wizard: nine steps, saved as a draft; activation only after the preview and a typed phrase.
import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { saveQuarterAction, previewQuarterAction, activateQuarterAction, cancelQuarterAction } from '@/app/actions/quarter'
import type { QuarterConfig } from '@/lib/intake/quarter'
import type { RolloverItem } from '@/lib/season/rollover'

type Cls = { id: string; name: string; grade: string; period: string; teacher: string; students: number }
type Preview = Extract<Awaited<ReturnType<typeof previewQuarterAction>>, { ok: true }>['data']
const STEPS = ['Name', 'Dates & holidays', 'Grade levels', 'Classes', 'Rosters', 'Returning students', 'Starting conditions', 'Preview', 'Activate']
const GRADES = ['6th', '7th', '8th']
const SIX: [string, string][] = [['8th', '1'], ['8th', '2'], ['7th', '3'], ['7th', '4'], ['6th', '5'], ['6th', '6']]

export function QuarterWizard({ planId: initialId, initial, classes, teachers }: { planId: string | null; initial: QuarterConfig; classes: Cls[]; teachers: { id: string; display_name: string }[] }) {
  const router = useRouter()
  const [planId, setPlanId] = useState(initialId)
  const [cfg, setCfg] = useState<QuarterConfig>(initial)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [phrase, setPhrase] = useState(''), [holidayText, setHolidayText] = useState(initial.holidays.join('\n'))
  const [activated, setActivated] = useState<string | null>(null)
  const requestId = useRef(crypto.randomUUID())
  const set = <K extends keyof QuarterConfig>(k: K, v: QuarterConfig[K]) => { setCfg(c => ({ ...c, [k]: v })); setPreview(null) }

  async function save() {
    setBusy(true); setMsg(null)
    const r = await saveQuarterAction(planId, cfg)
    if (r.ok) { setPlanId(r.data.id); setMsg({ t: r.data.problems.length ? `Draft saved. Still needed: ${r.data.problems.length} item(s).` : 'Draft saved.' }); window.history.replaceState(null, '', `/teacher/quarter-setup?plan=${r.data.id}`) }
    else setMsg({ t: r.error, err: true })
    setBusy(false)
    return r.ok
  }
  async function go(n: number) {
    if (n >= 7 && (await save())) {
      setBusy(true)
      const r = await previewQuarterAction(cfg)
      if (r.ok) setPreview(r.data); else setMsg({ t: r.error, err: true })
      setBusy(false)
    }
    setStep(n)
  }
  async function activate() {
    if (!preview || !planId) return
    setBusy(true); setMsg(null)
    const r = await activateQuarterAction({ planId, requestId: requestId.current, previewHash: preview.hash, confirm: phrase })
    if (r.ok) { setActivated(`Quarter started. ${r.data.calendars} grade calendar(s) and ${r.data.classesCreated} new class(es) created.${r.data.replayed ? ' (Already activated earlier; nothing ran twice.)' : ''}`); router.refresh() }
    else setMsg({ t: r.error, err: true })
    setBusy(false)
  }
  async function cancel() {
    if (!planId || !confirm('Cancel this draft? Nothing else changes.')) return
    const r = await cancelQuarterAction(planId)
    if (r.ok) router.replace('/teacher/quarter-setup'); else setMsg({ t: r.error, err: true })
  }

  if (activated) return <section className="panel"><p className="notice ok" role="status">{activated}</p><p>Next: import rosters for any new classes and review returning students.</p><div className="row"><Link className="btn primary" href="/teacher/roster-import">Roster Import</Link><Link className="btn" href="/teacher/students">Student Management</Link><Link className="btn" href="/teacher/season-control">Season Control</Link></div></section>

  const field = (label: string, el: React.ReactNode, hint?: string) => <label className="stack" style={{ gap: '.25rem' }}><span>{label}</span>{el}{hint && <span className="muted" style={{ fontSize: '.8rem' }}>{hint}</span>}</label>
  return (
    <section className="panel" aria-labelledby="qw-h">
      <div className="panel-title"><h2 id="qw-h">Step {step + 1} of 9 · {STEPS[step]}</h2>{planId && <span className="chip">draft saved</span>}</div>
      <ol className="row" aria-label="Wizard steps" style={{ flexWrap: 'wrap', gap: '.3rem', listStyle: 'none', padding: 0 }}>
        {STEPS.map((s, i) => <li key={s}><button type="button" className={`btn xs ${i === step ? 'primary' : 'ghost'}`} aria-current={i === step ? 'step' : undefined} disabled={busy} onClick={() => void go(i)}>{i + 1}. {s}</button></li>)}
      </ol>
      <div className="stack" style={{ marginTop: '.8rem', maxWidth: 760 }}>
        {step === 0 && <>
          {field('Quarter name', <input value={cfg.name} maxLength={80} onChange={e => set('name', e.target.value)} placeholder="Quarter 3 · The Lower Vaults" />, 'Shown to students as the season name.')}
          {field('Reporting period', <input value={cfg.reportingPeriod} maxLength={40} onChange={e => set('reportingPeriod', e.target.value)} placeholder="Q3 2026–27" />, 'For your records and future grade-report integration.')}
          {field('Theme (optional)', <textarea value={cfg.theme} maxLength={400} rows={2} onChange={e => set('theme', e.target.value)} />)}
        </>}
        {step === 1 && <>
          <div className="row" style={{ gap: '1rem', flexWrap: 'wrap' }}>
            {field('First day', <input type="date" value={cfg.startsOn} onChange={e => set('startsOn', e.target.value)} />)}
            {field('Last day', <input type="date" value={cfg.endsOn} onChange={e => set('endsOn', e.target.value)} />)}
          </div>
          {field('Holidays and no-school days', <textarea rows={4} value={holidayText} onChange={e => { setHolidayText(e.target.value); set('holidays', e.target.value.split(/[\s,]+/).filter(Boolean)) }} placeholder="2027-01-18" />, 'One date per line (YYYY-MM-DD). The existing Season Control calendar turns these into nine five-day instructional weeks.')}
        </>}
        {step === 2 && <fieldset className="stack"><legend>Grade levels running this quarter</legend>
          {GRADES.map(g => <label key={g} className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={cfg.grades.includes(g)} onChange={e => set('grades', e.target.checked ? [...cfg.grades, g].sort() : cfg.grades.filter(x => x !== g))} /> {g} grade</label>)}
          <p className="muted">Each selected grade gets its own season calendar. Floor states are created for every grade, as today.</p>
        </fieldset>}
        {step === 3 && <>
          <fieldset className="stack"><legend>Reuse classes from last quarter</legend>
            {classes.map(c => <label key={c.id} className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={cfg.keepClassrooms.includes(c.id)} onChange={e => set('keepClassrooms', e.target.checked ? [...cfg.keepClassrooms, c.id] : cfg.keepClassrooms.filter(x => x !== c.id))} />
              <span>{c.name} <span className="muted">· {c.grade} P{c.period} · {c.teacher} · {c.students} active</span></span></label>)}
            <p className="muted">Reused classes keep their settings, seating charts and students. Unticked classes are not changed or removed.</p>
          </fieldset>
          <fieldset className="stack"><legend>New classes</legend>
            {cfg.newClassrooms.map((c, i) => <div key={i} className="row" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
              <input aria-label="Class name" value={c.name} placeholder="7th Grade · Period 4" onChange={e => set('newClassrooms', cfg.newClassrooms.map((x, n) => n === i ? { ...x, name: e.target.value } : x))} />
              <select aria-label="Grade" value={c.grade} onChange={e => set('newClassrooms', cfg.newClassrooms.map((x, n) => n === i ? { ...x, grade: e.target.value } : x))}>{GRADES.map(g => <option key={g}>{g}</option>)}</select>
              <input aria-label="Period" value={c.period} maxLength={4} style={{ width: '5rem' }} placeholder="4" onChange={e => set('newClassrooms', cfg.newClassrooms.map((x, n) => n === i ? { ...x, period: e.target.value } : x))} />
              <select aria-label="Teacher" value={c.teacherId} onChange={e => set('newClassrooms', cfg.newClassrooms.map((x, n) => n === i ? { ...x, teacherId: e.target.value } : x))}><option value="">Teacher…</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select>
              <button type="button" className="btn xs ghost" onClick={() => set('newClassrooms', cfg.newClassrooms.filter((_, n) => n !== i))}>Remove</button>
            </div>)}
            <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => set('newClassrooms', [...cfg.newClassrooms, { name: '', grade: '7th', period: '', teacherId: teachers[0]?.id ?? '' }])}>Add a class</button>
              <button type="button" className="btn sm" onClick={() => {
                // Six-class template (8.1, 8.2, 7.3, 7.4, 6.5, 6.6): adds the rows that are not already planned or kept.
                const taken = (g: string, p: string) => cfg.newClassrooms.some(c => c.grade === g && c.period === p) || classes.some(c => cfg.keepClassrooms.includes(c.id) && c.grade === g && String(c.period).toUpperCase() === p)
                const rows = SIX.filter(([g, p]) => !taken(g, p)).map(([g, p]) => ({ name: `${g.slice(0, 1)}.${p}`, grade: g, period: p, teacherId: teachers[0]?.id ?? '' }))
                set('newClassrooms', [...cfg.newClassrooms, ...rows])
              }}>Use the six-class template</button>
              <Link className="btn sm ghost" href="/teacher/classrooms">Classroom Management</Link>
            </div>
          </fieldset>
        </>}
        {step === 4 && <div className="stack">
          <p>Rosters are imported per teacher in <Link href="/teacher/roster-import">Roster Import</Link>, with a full dry-run preview before anything changes. Students are matched by their school ID, so returning students keep their accounts and collections.</p>
          <p className="muted">You can import before or after activation. New classes created by this plan appear in Roster Import once the plan is activated.</p>
          <ul className="list">{classes.filter(c => cfg.keepClassrooms.includes(c.id)).map(c => <li key={c.id}>{c.name} <span className="muted">· {c.students} active student{c.students === 1 ? '' : 's'}</span></li>)}</ul>
        </div>}
        {step === 5 && <div className="stack">
          <p><strong>Returning students</strong> are recognized by their school ID on import. Their account is restored and everything they earned stays: crawler identity, collections, achievements, awards and history.</p>
          <p className="muted">These are the existing rules; the wizard does not add new carryover policies. Students who leave are deactivated (never deleted) from Roster Import or Student Management, and can be restored later.</p>
        </div>}
        {step === 6 && <fieldset className="stack"><legend>Season starting conditions (existing rules)</legend>
          <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={!cfg.carryXp} onChange={e => set('carryXp', !e.target.checked)} /><span>Reset seasonal XP, level, keycards and floor for every student <span className="muted">(the standard new-season rule; lifetime XP and collections are kept)</span></span></label>
          <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={cfg.copyObjectives} onChange={e => set('copyObjectives', e.target.checked)} /><span>Copy academic objectives from the current season</span></label>
          <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={cfg.automationPaused} onChange={e => set('automationPaused', e.target.checked)} /><span>Start with calendar automation paused <span className="muted">(recommended: unpause in Season Control when ready)</span></span></label>
          <details><summary>Intelligent Classroom integration (reserved)</summary>
            <p className="muted">Lesson templates, schedules and rubrics will come from Dungeon 404 Intelligent Classroom. These references are stored with the plan only.</p>
            {(['lessonTemplates', 'schedule', 'rubrics'] as const).map(k => <input key={k} aria-label={k} placeholder={`${k} reference (optional)`} value={cfg.integrations[k] ?? ''} maxLength={80} onChange={e => set('integrations', { ...cfg.integrations, [k]: e.target.value || null })} />)}
          </details>
        </fieldset>}
        {step === 7 && (preview ? <PreviewView p={preview} /> : <p className="muted">{busy ? 'Building preview…' : 'Open this step to build the preview.'}</p>)}
        {step === 8 && (preview ? (preview.problems.length
          ? <p className="notice warn">Fix the items in the preview before activating.</p>
          : <div className="stack">
            <p className="notice warn">Activating archives the current season and starts <strong>{preview.config.name}</strong> using the rules shown in the preview. Take a database backup first. This cannot be undone from the app.</p>
            {field(`Type ${preview.confirmPhrase} to confirm`, <input value={phrase} onChange={e => setPhrase(e.target.value)} autoComplete="off" />)}
            <div><button type="button" className="btn danger" disabled={busy || phrase.trim().toUpperCase() !== preview.confirmPhrase} onClick={() => void activate()}>{busy ? 'Starting…' : 'Activate quarter'}</button></div>
          </div>) : <p className="muted">Review the preview (step 8) first.</p>)}
      </div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role={msg.err ? 'alert' : 'status'} style={{ marginTop: '.6rem' }}>{msg.t}</p>}
      <div className="row" style={{ marginTop: '.8rem' }}>
        <button type="button" className="btn" disabled={busy || step === 0} onClick={() => void go(step - 1)}>Back</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>Save draft</button>
        {step < 8 && <button type="button" className="btn primary" disabled={busy} onClick={() => void go(step + 1)}>Next</button>}
        <span className="grow" />
        {planId && <button type="button" className="btn ghost sm" onClick={() => void cancel()}>Cancel draft</button>}
      </div>
    </section>
  )
}

function Items({ title, items, empty }: { title: string; items: RolloverItem[]; empty: string }) {
  return <div><h3>{title}</h3>{items.length ? <ul className="list">{items.map(i => <li key={i.key}><strong>{i.label}</strong> <span className="muted">({i.count.toLocaleString()})</span><div className="muted" style={{ fontSize: '.85rem' }}>{i.detail}</div></li>)}</ul> : <p className="muted">{empty}</p>}</div>
}

function PreviewView({ p }: { p: Preview }) {
  return (
    <div className="stack">
      {p.problems.length > 0 && <div className="notice warn" role="alert"><strong>Before activating:</strong><ul>{p.problems.map(x => <li key={x}>{x}</li>)}</ul></div>}
      <p><strong>{p.config.name}</strong> {p.config.reportingPeriod && <span className="muted">· {p.config.reportingPeriod}</span>} · {p.config.startsOn} → {p.config.endsOn} · grades {p.config.grades.join(', ')}</p>
      {p.weeks.length === 9 && <details><summary>Nine instructional weeks</summary><ol>{p.weeks.map(w => <li key={w.start}>{w.start} → {w.end}</li>)}</ol></details>}
      {!p.calendars && <p className="notice warn">Season calendars need migration 005; the season will start without one.</p>}
      <p className="muted">Classes: {p.config.keepClassrooms.length} reused, {p.config.newClassrooms.length} new.</p>
      <Items title="Stays as history" items={p.rollover.historical} empty="Nothing recorded yet." />
      <Items title="Carries forward" items={p.rollover.carried} empty="—" />
      <Items title="Resets (existing rule)" items={p.rollover.reset} empty="Nothing resets: seasonal XP is kept." />
      <Items title="Needs your confirmation" items={p.rollover.confirm} empty="Nothing else." />
    </div>
  )
}
