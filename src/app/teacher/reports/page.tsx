import { Fragment } from 'react'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { gradingReady } from '@/lib/grading/policy'
import { studentReport, parseRange, schoolTime, type ReportType, type StudentReport } from '@/lib/grading/reports'
import { WORLDS } from '@/lib/worlds'
import { PrintButton, StudentPicker } from './print'
import './reports.css'

export const dynamic = 'force-dynamic'
const TYPES: [ReportType, string][] = [['weekly', 'Weekly Bell Work Summary'], ['detailed', 'Detailed Bell Work Record'], ['quarter', 'Quarterly Overview'], ['combined', 'Summary + Detailed (combined)']]
const pct = (v: number | null) => (v == null ? '—' : `${v}%`)

function Report({ r, type }: { r: StudentReport; type: ReportType }) {
  return <article className="report-doc">
    <header><h2>{TYPES.find(t => t[0] === type)![1]}</h2><p><strong>{r.name}</strong> · Grade {r.grade.replace(/\D/g, '')} · {r.rangeLabel}</p>
      <p className="report-muted">Prepared {schoolTime(r.generatedAt)} (school time). Completion counts on-time and late submissions; quality is graded separately by the teacher.</p></header>
    {!r.weeks.length && <p>No Bell Work activities were assigned in this period.</p>}
    {(type === 'weekly' || type === 'combined') && r.weeks.map(w => <section key={`${w.seasonId}-${w.week}-${w.classroom}`} className="report-week">
      <h3>Week {w.week} · {w.world} · {w.classroom}</h3>
      <table><thead><tr><th>Required</th><th>Submitted</th><th>On time</th><th>Late</th><th>Missing</th><th>Excused</th><th>Completion</th><th>Approved grade</th></tr></thead>
        <tbody><tr><td>{w.required}</td><td>{w.submitted}</td><td>{w.onTime}</td><td>{w.late}</td><td>{w.missing}</td><td>{w.excused}</td><td>{w.summary} ({pct(w.completionPct)})</td><td>{w.grade ? `${w.grade.points}/${w.grade.maxPoints}` : 'Not yet approved'}</td></tr></tbody></table>
      <table><thead><tr><th>Date</th><th>Status</th><th>Submitted (school time)</th></tr></thead><tbody>{w.days.map(d => <tr key={d.date}><td>{d.date}</td><td>{d.status}</td><td>{d.submittedAt ? schoolTime(d.submittedAt) : '—'}</td></tr>)}</tbody></table>
      {w.grade?.comment && <p><strong>Teacher comment:</strong> {w.grade.comment}</p>}
    </section>)}
    {(type === 'detailed' || type === 'combined') && <section className={type === 'combined' ? 'report-break' : ''}>{type === 'combined' && <h3>Detailed record</h3>}
      {r.weeks.flatMap(w => w.days.map(d => <div key={`${w.week}-${d.date}`} className="report-day">
        <h4>{d.date} · {d.lesson}</h4>
        <p><strong>Question:</strong> {d.question}</p>
        <p><strong>Original response</strong>{d.submittedAt ? ` (${schoolTime(d.submittedAt)})` : ''}: <span className="report-resp">{d.original ?? 'No response'}</span></p>
        {d.revised != null && <p><strong>Revised response</strong> ({schoolTime(d.revisedAt)}): <span className="report-resp">{d.revised}</span></p>}
        <p className="report-muted">On-time deadline {schoolTime(d.deadline)} · Status: {d.status} · Evaluation: {d.points != null ? `${d.points}/${d.maxPoints}` : 'not yet approved'}</p>
        {d.comment && <p><strong>Teacher comment:</strong> {d.comment}</p>}
      </div>))}</section>}
    {type === 'quarter' && <section>
      <table><thead><tr><th>Week</th><th>World</th><th>Completion</th><th>Late</th><th>Missing</th><th>Approved grade</th></tr></thead>
        <tbody>{r.weeks.map(w => <tr key={`${w.week}-${w.classroom}`}><td>{w.week}</td><td>{w.world}</td><td>{w.summary} ({pct(w.completionPct)})</td><td>{w.late}</td><td>{w.missing}</td><td>{w.grade ? `${w.grade.points}/${w.grade.maxPoints}` : '—'}</td></tr>)}</tbody></table>
      <h3>Quarter progress</h3>
      <div className="report-bars">{[{ label: `Overall ${r.totals.submitted}/${r.totals.required} (${pct(r.totals.completionPct)})`, f: r.totals.required ? r.totals.submitted / r.totals.required : 0 }, ...r.weeks.map(w => ({ label: `Week ${w.week}: ${w.summary}`, f: w.required ? w.submitted / w.required : 0 }))].map(b =>
        <Fragment key={b.label}><span>{b.label}</span><span className="report-bar" role="img" aria-label={`${Math.round(b.f * 100)}% complete`}><span style={{ width: `${Math.round(b.f * 100)}%` }} /></span></Fragment>)}</div>
      <p>Approved Bell Work points this period: <strong>{r.totals.points}/{r.totals.maxPoints || '—'}</strong> · Late: {r.totals.late} · Missing: {r.totals.missing} · Excused: {r.totals.excused}</p>
    </section>}
  </article>
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await gradingReady(db))) return <div className="stack"><h1>Bell Work Reports</h1><p className="notice warn">Unavailable · migrations 008–010 require approval.</p></div>
  const classes = await staffClassrooms(db, user)
  const cls = classes.find(c => c.id === sp.c) ?? classes[0]
  const seasons = await db.query<{ id: string; name: string; status: string }>("select id, name, status from seasons order by (status='active') desc, created_at desc limit 12")
  const roster = cls ? await db.query<{ user_id: string; real_name: string }>('select s.user_id, s.real_name from students s where s.classroom_id = $1 order by s.real_name', [cls.id]) : []
  const chosen = (sp.students ?? '').split(',').filter(id => roster.some(r => r.user_id === id))
  const type = (TYPES.some(t => t[0] === sp.type) ? sp.type : 'weekly') as ReportType
  let reports: StudentReport[] = [], error = ''
  if (chosen.length) {
    try { const range = parseRange({ ...sp, season: sp.season ?? seasons[0]?.id }); for (const id of chosen) reports.push(await studentReport(db, user, id, range)) }
    catch (e) { error = e instanceof Error ? e.message : 'Unable to build the report'; reports = [] }
  }
  const q = new URLSearchParams(Object.entries({ ...sp, season: sp.season ?? seasons[0]?.id, students: chosen.join(','), type }).filter(([, v]) => v) as [string, string][])
  return <div className="stack reports">
    <header className="page-head no-print"><div><div className="kicker">Private teacher workspace · family reports</div><h1>Bell Work Reports</h1>
      <p className="muted">Reports show facts and teacher-approved results only. They never include AI suggestions or review flags, private check-in reasons, exception or accommodation notes, or any other student.</p></div></header>
    <form className="panel no-print report-form">
      <label>Class<select name="c" defaultValue={cls?.id}>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · P{c.period}</option>)}</select></label>
      <label>Report<select name="type" defaultValue={type}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label>Range<select name="range" defaultValue={sp.range ?? 'week'}><option value="week">Instructional week</option><option value="world">World</option><option value="quarter">Quarter</option><option value="custom">Custom dates</option></select></label>
      <label>Season<select name="season" defaultValue={sp.season ?? seasons[0]?.id}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Week or world #<select name="n" defaultValue={sp.n ?? '1'}>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>{i + 1}{i < 3 ? ` (or World ${i + 1}: ${WORLDS[i].name})` : ''}</option>)}</select></label>
      <label>From<input type="date" name="from" defaultValue={sp.from} /></label><label>To<input type="date" name="to" defaultValue={sp.to} /></label>
      <fieldset className="report-students"><legend>Students (each gets a separate report)</legend>
        <StudentPicker roster={roster} chosen={chosen} /></fieldset>
      <button className="btn primary">Preview</button>
    </form>
    {error && <p className="notice err" role="alert">{error}</p>}
    {reports.length > 0 && <>
      <div className="row no-print"><PrintButton /><a className="btn" href={`/teacher/reports/download?${q}&format=pdf`}>Download PDF{reports.length > 1 ? 's (zip)' : ''}</a><a className="btn" href={`/teacher/reports/download?${q}&format=csv`}>Download CSV{reports.length > 1 ? 's (zip)' : ''}</a></div>
      {reports.map(r => <Report key={r.studentId} r={r} type={type} />)}
    </>}
  </div>
}
