'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { gradingAction } from '@/app/actions/grading'
import type { StudentWeek, Day } from '@/lib/grading/ledger'

type Row = StudentWeek & { suggested: { points: number; maxPoints: number; undecided: number } | null }
type PolicyRef = { id: string; name: string; version: number; dailyPoints: number } | null
const TZ = { timeZone: 'America/Indiana/Indianapolis' } as const
const time = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-US', { ...TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'
const FLAGS = ['idk only', 'irrelevant', 'nonsense', 'insufficient', 'unusually similar', 'possible outside assistance', 'teacher note', 'other']

function useAct() {
  const router = useRouter(), [busy, start] = useTransition(), [msg, setMsg] = useState('')
  const act = (action: string, payload: Record<string, unknown>, ok: string) => start(async () => {
    const r = await gradingAction(action, payload); setMsg(r.ok ? ok : r.error); if (r.ok) router.refresh()
  })
  return { busy, msg, act }
}

function DayCard({ d, policy }: { d: Day; policy: PolicyRef }) {
  const { busy, msg, act } = useAct()
  const [pts, setPts] = useState(String(d.evaluation?.points ?? d.suggestion?.score ?? '')), [comment, setComment] = useState(d.evaluation?.comment ?? ''), [flag, setFlag] = useState('')
  return <article className={`day-card st-${d.status.replace(/\s/g, '-')}`}>
    <header><strong>{d.date}</strong> · {d.lesson} <span className="chip">{d.status}</span>{d.makeup && <span className="chip">makeup window</span>}{d.attendance !== 'unconfirmed' && <span className="chip">{d.attendance}</span>}{d.technical && <span className="chip warn">technical issue</span>}</header>
    <p className="q"><span className="muted">Question:</span> {d.question}</p>
    {d.original != null ? <>
      <p><span className="muted">Original ({time(d.submittedAt)}):</span> <span className="resp">{d.original}</span></p>
      {d.revision > 1 && <details><summary>{d.revision - 1} revision{d.revision > 2 ? 's' : ''} · latest {time(d.revisedAt)}</summary>
        <ol>{d.revisions.map(v => <li key={v.revision}><span className="muted">r{v.revision} · {time(v.submitted_at)} · {v.status}:</span> <span className="resp">{v.response}</span></li>)}</ol></details>}
    </> : <p className="muted">No response.</p>}
    <p className="muted small">Window {time(d.opensAt)} → on time until {time(d.deadline)} → closes {time(d.closesAt)}{d.exceptionNote ? ` · Exception: ${d.exceptionNote}` : ''}</p>
    {d.suggestion && <p className="suggestion">Gemini suggestion (provisional): <strong>{d.suggestion.score}/{d.suggestion.maxPoints}</strong>{d.suggestion.flag && <> · flag <em>{d.suggestion.flag}</em>: {d.suggestion.explanation}</>}{d.suggestion.stale && <span className="chip warn">response changed since export</span>}</p>}
    {d.flags.map(fl => <p key={fl.id} className="notice warn small">Review flag · {fl.category}{fl.explanation ? `: ${fl.explanation}` : ''} ({fl.source}) <button className="btn xs" disabled={busy} onClick={() => act('resolve', { flagId: fl.id }, 'Flag resolved.')}>Resolve</button></p>)}
    {policy && d.status !== 'open' && d.status !== 'excused' && d.status !== 'not required' && <div className="row approve">
      <label>Points (0–{policy.dailyPoints})<input type="number" min="0" max={policy.dailyPoints} step="0.25" value={pts} onChange={e => setPts(e.target.value)} /></label>
      <label className="grow">Comment<input value={comment} maxLength={1000} onChange={e => setComment(e.target.value)} /></label>
      <button className="btn sm primary" disabled={busy || pts === ''} onClick={() => act('daily', { sessionId: d.sessionId, studentId: d.studentId, policyId: policy.id, points: Number(pts), comment, source: d.suggestion && Number(pts) === d.suggestion.score ? 'suggestion accepted' : 'manual' }, 'Daily evaluation approved.')}>{d.evaluation ? 'Update approval' : 'Approve'}</button>
      {d.evaluation && <span className="chip on">approved {d.evaluation.points}/{d.evaluation.maxPoints}{d.evaluation.stale ? ' · response revised since' : ''}</span>}
    </div>}
    <div className="row"><select aria-label="Add review flag" value={flag} onChange={e => setFlag(e.target.value)}><option value="">Flag for review…</option>{FLAGS.map(x => <option key={x}>{x}</option>)}</select>
      <button className="btn xs ghost" disabled={busy || !flag} onClick={() => act('flag', { sessionId: d.sessionId, studentId: d.studentId, category: flag }, 'Flag added.')}>Add flag</button></div>
    {msg && <p className="notice small" role="status">{msg}</p>}
  </article>
}

function WeekApproval({ r, policy }: { r: Row; policy: NonNullable<PolicyRef> }) {
  const { busy, msg, act } = useAct()
  const max = r.suggested?.maxPoints ?? 0
  const fromDaily = Math.min(r.approvedDailyPoints, max)
  const [pts, setPts] = useState(String(r.weekGrade?.points ?? (r.approvedDailyCount ? fromDaily : r.suggested?.points ?? ''))), [comment, setComment] = useState(r.weekGrade?.comment ?? '')
  if (r.open) return <p className="muted small">Weekly approval opens after every activity this week has closed.</p>
  return <div className="row approve week">
    <span className="muted small">Completion-based suggestion {r.suggested?.points ?? '—'}/{max}{r.suggested?.undecided ? ` (${r.suggested.undecided} need your decision)` : ''} · approved daily total {r.approvedDailyPoints} ({r.approvedDailyCount} days)</span>
    <label>Weekly points (0–{max})<input type="number" min="0" max={max} step="0.25" value={pts} onChange={e => setPts(e.target.value)} /></label>
    <label className="grow">Teacher comment (appears on parent report)<input value={comment} maxLength={1000} onChange={e => setComment(e.target.value)} /></label>
    <button className="btn primary" disabled={busy || pts === '' || !max} onClick={() => { if (r.weekGrade && (Number(pts) !== r.weekGrade.points || comment !== r.weekGrade.comment) && !window.confirm('Replace the saved weekly grade or comment? This change is recorded in the audit log.')) return; act('week', { classroomId: r.classroomId, seasonId: r.seasonId, week: r.week, studentId: r.studentId, policyId: policy.id, points: Number(pts), comment }, 'Weekly grade approved.') }}>{r.weekGrade ? 'Update weekly approval' : 'Approve week'}</button>
    {msg && <span className="small" role="status">{msg}</span>}
  </div>
}

export function GradingClient({ rows, policy }: { rows: Row[]; policy: PolicyRef }) {
  const [open, setOpen] = useState<string | null>(null)
  return <div style={{ overflowX: 'auto' }}><table className="grading-table">
    <thead><tr><th>Student</th><th>Class</th><th>Week</th><th>Completion</th><th>On time</th><th>Late</th><th>Missing</th><th>Excused</th><th>%</th><th>Attendance exc.</th><th>Makeup</th><th>Suggested</th><th>Approved</th><th>Flags</th></tr></thead>
    <tbody>{rows.map(r => { const key = `${r.classroomId}|${r.week}|${r.studentId}`; const isOpen = open === key; return [
      <tr key={key} className={isOpen ? 'open' : ''}>
        <td><button className="linkish" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)}>{r.name}</button></td>
        <td>{r.grade} · P{r.period}</td><td>W{r.week}</td><td><strong>{r.summary}</strong></td><td>{r.onTime}</td><td>{r.late}</td><td>{r.missing}</td><td>{r.excused}</td>
        <td>{r.completionPct ?? '—'}</td><td>{r.attendanceExceptions}</td><td>{r.makeup}</td>
        <td>{r.suggested ? `${r.suggested.points}/${r.suggested.maxPoints}` : '—'}</td>
        <td>{r.weekGrade ? <span className={`chip ${r.weekGrade.stale ? 'warn' : 'on'}`} title={r.weekGrade.stale ? `Re-approve: ${r.weekGrade.staleReason}` : undefined}>{r.weekGrade.points}/{r.weekGrade.maxPoints}{r.weekGrade.stale ? ' · re-approve' : ''}</span> : '—'}</td><td>{r.flags || ''}</td>
      </tr>,
      isOpen && <tr key={key + ':d'} className="detail"><td colSpan={14}><div className="stack">
        {r.days.map(d => <DayCard key={d.sessionId} d={d} policy={policy} />)}
        {policy && <WeekApproval r={r} policy={policy} />}
      </div></td></tr>,
    ] })}</tbody></table></div>
}

const MODES = ['full credit', 'percent of daily', 'points deducted', 'no credit', 'teacher decides'] as const
export function PolicyEditor({ policies }: { policies: { id: string; policy_key: string; version: number; name: string; config: Record<string, any> }[] }) {
  const { busy, msg, act } = useAct()
  const [base, setBase] = useState(''), b = policies.find(p => p.policy_key === base)?.config
  const [form, setForm] = useState<Record<string, string>>({})
  const v = (k: string, d = '') => form[k] ?? d
  const set = (k: string) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  const pick = (key: string) => {
    setBase(key); const c = policies.find(p => p.policy_key === key)
    setForm(c ? { name: c.name, dailyPoints: String(c.config.dailyPoints), weeklyMax: c.config.weeklyMax == null ? '' : String(c.config.weeklyMax), lateMode: c.config.late.mode, lateValue: String(c.config.late.value), makeupMode: c.config.makeup.mode, makeupValue: String(c.config.makeup.value), excused: c.config.excused, rubric: c.config.rubric, levels: c.config.levels.map((l: any) => `${l.label} | ${l.points} | ${l.description}`).join('\n') } : {})
  }
  const save = () => {
    const levels = v('levels').split('\n').map(s => s.trim()).filter(Boolean).map(s => { const [label, points, ...d] = s.split('|').map(x => x.trim()); return { label, points: Number(points), description: d.join(' | ') } })
    act('policy', { name: v('name'), policyKey: base || null, config: { dailyPoints: Number(v('dailyPoints')), weeklyMax: v('weeklyMax') === '' ? null : Number(v('weeklyMax')), late: { mode: v('lateMode'), value: Number(v('lateValue', '0')) }, makeup: { mode: v('makeupMode'), value: Number(v('makeupValue', '0')) }, excused: v('excused'), rubric: v('rubric'), levels } }, base ? 'New policy version saved. Earlier approvals keep their version.' : 'Policy saved.')
  }
  return <section className="panel stack" aria-labelledby="policy-h"><h2 id="policy-h">Grading policies</h2>
    <p className="muted">Each save creates a new version; approved grades keep the version they were approved under. Enter your own values; nothing is assumed.</p>
    <label>Start from<select value={base} onChange={e => pick(e.target.value)}><option value="">New policy</option>{policies.map(p => <option key={p.policy_key} value={p.policy_key}>{p.name} · v{p.version} (new version)</option>)}</select></label>
    <div className="grading-filters">
      <label>Name<input value={v('name')} onChange={set('name')} maxLength={80} /></label>
      <label>Daily points<input type="number" min="0" step="0.25" value={v('dailyPoints')} onChange={set('dailyPoints')} /></label>
      <label>Weekly maximum (blank = daily × required)<input type="number" min="0" step="0.25" value={v('weeklyMax')} onChange={set('weeklyMax')} /></label>
      <label>Late work<select value={v('lateMode')} onChange={set('lateMode')}><option value="">Choose…</option>{MODES.map(m => <option key={m}>{m}</option>)}</select></label>
      <label>Late value (% or points)<input type="number" min="0" value={v('lateValue', '0')} onChange={set('lateValue')} /></label>
      <label>Makeup work<select value={v('makeupMode')} onChange={set('makeupMode')}><option value="">Choose…</option>{MODES.map(m => <option key={m}>{m}</option>)}</select></label>
      <label>Makeup value<input type="number" min="0" value={v('makeupValue', '0')} onChange={set('makeupValue')} /></label>
      <label>Excused activities<select value={v('excused')} onChange={set('excused')}><option value="">Choose…</option><option>exclude from denominator</option><option>count as full credit</option></select></label>
    </div>
    <label>Rubric (shared with Gemini in the workbook)<textarea value={v('rubric')} onChange={set('rubric')} maxLength={4000} rows={4} /></label>
    <label>Rubric levels · one per line: label | points | description (optional)<textarea value={v('levels')} onChange={set('levels')} rows={3} /></label>
    <div className="row"><button className="btn primary" disabled={busy} onClick={save}>{base ? 'Save new version' : 'Save policy'}</button>{b && <span className="muted small">Editing creates v{(policies.find(p => p.policy_key === base)?.version ?? 0) + 1}.</span>}</div>
    {msg && <p className="notice" role="status">{msg}</p>}
  </section>
}
