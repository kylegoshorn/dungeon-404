import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { curriculumReady, loadImport } from '@/lib/curriculum/import'
import { ImportReview } from './review'
import { summarizeGrade } from '@/lib/curriculum/reconcile-model'
import './curriculum.css'

export const dynamic = 'force-dynamic'
export default async function Page({ searchParams }: { searchParams: Promise<{ import?: string; error?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await curriculumReady(db))) return <div className="stack"><h1>Pacing Guide &amp; Curriculum</h1>
    <p className="notice warn">Unavailable · migration 011_curriculum_engine.sql requires approval and application. The Lesson Library and Bell Work keep working as before.</p></div>
  const preview = sp.import ? await loadImport(db, user, sp.import).catch(() => null) : null
  const [imports, quarters, items] = await Promise.all([
    db.query(`select id, filename, byte_size, status, receipt, created_at, applied_at from curriculum_imports where owner_id=$1 order by created_at desc limit 10`, [user.id]),
    db.query(`select id, name, starts_on::text as starts_on, ends_on::text as ends_on, days_off from curriculum_quarters where owner_id=$1 order by created_at desc limit 5`, [user.id]),
    db.query(`select grade, count(*)::int as total, count(day_number)::int as numbered, count(*) filter (where kind='flex')::int as flex,
      count(*) filter (where opening_mode='written-required')::int as required, max(version)::int as max_version
      from curriculum_items where owner_id=$1 and retired_at is null group by grade order by grade`, [user.id]),
  ])
  return <div className="stack curriculum">
    <header><div className="kicker">Quarterly curriculum engine</div><h1>Pacing Guide &amp; Curriculum</h1>
      <p className="muted">Upload the pacing-guide workbook, review exactly what it contains, then apply it. Nothing changes until you apply, and nothing is ever deleted.</p></header>
    {sp.error && <p className="notice err" role="alert">{sp.error}</p>}
    <SetupSteps applied={items.length > 0} grades={items.map(r => String(r.grade))} plans={(await db.query(`select count(*)::int n from pacing_plans p join classrooms c on c.id=p.classroom_id where c.active and (c.teacher_id=$1 or $2)`, [user.id, user.role === 'admin']))[0].n} previewing={Boolean(preview && preview.status === 'previewed')} />
    {!preview && <section className="panel stack">
      <h2>Upload a pacing guide</h2>
      <form method="post" action="/teacher/curriculum/upload" encType="multipart/form-data" className="row">
        <input type="file" name="workbook" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required aria-label="Pacing guide workbook (.xlsx)" />
        <button className="btn primary" type="submit">Upload and preview</button>
      </form>
      <p className="muted">Expected sheets: Quarter Setup, 6th Grade, 7th Grade, 8th Grade, Standards Key. The workbook is read as data: formulas are not calculated, macros never run, and the original file is kept with the import. Up to 4 MB.</p>
    </section>}
    {preview && <ChangeSummary preview={preview} plans={await db.query(`select c.campaign_grade as grade, c.name from classrooms c join pacing_plans p on p.classroom_id=c.id where c.teacher_id=$1 or $2 order by c.campaign_grade, c.period`, [user.id, user.role === 'admin'])} />}
    {preview && <ImportReview preview={JSON.parse(JSON.stringify(preview))} />}
    <section className="panel stack">
      <h2>Curriculum on file</h2>
      {!items.length ? <p className="muted">No curriculum yet.</p> : <div className="table-wrap"><table><thead><tr><th>Grade</th><th>Rows</th><th>Numbered days</th><th>Flex</th><th>Required written Bell Work</th></tr></thead>
        <tbody>{items.map(r => <tr key={r.grade}><td>{r.grade}</td><td>{r.total}</td><td>{r.numbered}</td><td>{r.flex}</td><td>{r.required}</td></tr>)}</tbody></table></div>}
      {quarters.length > 0 && <p className="muted">Quarters: {quarters.map(q => `${q.name} (${q.starts_on} – ${q.ends_on}, ${(q.days_off ?? []).length} days off)`).join(' · ')}</p>}
      <div className="row"><Link className="btn" href="/teacher/pacing">Class pacing &amp; today’s lesson</Link><Link className="btn ghost" href="/teacher/curriculum/dashboard">Quarterly pacing dashboard</Link><Link className="btn ghost" href="/teacher/curriculum/reconcile">Update class plans</Link></div>
    </section>
    {imports.length > 0 && <section className="panel stack"><h2>Import history</h2><div className="table-wrap"><table><thead><tr><th>Uploaded</th><th>File</th><th>Status</th><th>Receipt</th><th /></tr></thead><tbody>
      {imports.map(i => <tr key={i.id}><td>{new Date(i.created_at).toLocaleString('en-US', { timeZone: 'America/Indiana/Indianapolis' })}</td><td>{i.filename} · {Math.ceil(i.byte_size / 1024)} KB</td><td>{i.status}</td>
        <td>{i.receipt ? Object.entries(i.receipt.grades ?? {}).map(([g, t]: [string, any]) => `${g}: +${t.created} new, ${t.updated} updated, ${t.unchanged} unchanged, ${t.skipped} skipped${t.retired ? `, ${t.retired} retired` : ''}`).join(' · ') : ''}</td>
        <td><a className="btn ghost" href={`/teacher/curriculum/original?id=${i.id}`}>Original file</a>{i.status === 'previewed' && <Link className="btn ghost" href={`/teacher/curriculum?import=${i.id}`}>Review</Link>}</td></tr>)}
    </tbody></table></div></section>}
  </div>
}

/** Sprint 19 · What a revised workbook changes, before anything is applied, and which class plans it affects. */
function ChangeSummary({ preview, plans }: { preview: any; plans: { grade: string; name: string }[] }) {
  const wb = preview.parsed.workbook
  const grades = (['6th', '7th', '8th'] as const).filter(g => wb.grades[g] && preview.parsed.plans[g])
  const sums = grades.map(g => ({ g, s: summarizeGrade(preview.parsed.plans[g], wb.grades[g].rows, preview.parsed.existing?.[g], wb.quarter.instructionalDays ?? null) }))
  const first = sums.every(({ s }) => !s.updatedLessons.length && !s.retiredCandidates.length) && sums.every(({ g }) => !(preview.parsed.existing?.[g]?.length))
  if (first) return null
  const list = (xs: string[], n = 8) => xs.length ? xs.slice(0, n).join(' · ') + (xs.length > n ? ` · +${xs.length - n} more` : '') : 'none'
  return <section className="panel stack change-summary" aria-labelledby="chg">
    <h2 id="chg">What this revised workbook changes</h2>
    <p className="muted">Applying updates the curriculum only. Class pacing plans change afterwards, class by class, on <a href="/teacher/curriculum/reconcile">Update class plans</a>, where you preview new dates and confirm.</p>
    <div className="cards">{sums.map(({ g, s }) => { const affected = plans.filter(p => p.grade === g).map(p => p.name)
      return <div key={g} className="card stack">
        <div className="kicker">{g} grade</div>
        <small><strong>New lessons ({s.newLessons.length}):</strong> {list(s.newLessons)}</small>
        <small><strong>Updated lessons ({s.updatedLessons.length}):</strong> {list(s.updatedLessons.map(u => `${u.title} (${u.fields.join(', ')})`), 5)}</small>
        <small><strong>No longer in the guide ({s.retiredCandidates.length}):</strong> {list(s.retiredCandidates)} {s.retiredCandidates.length > 0 && <em>— retire them below if they should be dropped</em>}</small>
        <small><strong>Bell Work questions changed ({s.bellWork.length}):</strong> {list(s.bellWork.map(b => b.title), 5)}</small>
        <small><strong>Project lengths changed:</strong> {s.durations.length ? s.durations.map(d => `${d.project}: ${d.before} → ${d.after} days`).join(' · ') : 'none'}</small>
        <small><strong>Classroom locations changed ({s.locations.length}):</strong> {list(s.locations.map(l => `${l.title}: ${l.before || 'usual room'} → ${l.after || 'usual room'}`), 4)}</small>
        <small><strong>Class plans affected:</strong> {affected.length ? affected.join(' · ') : 'no class plan yet'}</small>
        {s.capacity && <small className="warn-text">{s.capacity}</small>}
      </div> })}</div>
    {preview.status === 'applied' && <p><a className="btn primary" href="/teacher/curriculum/reconcile">Next: update class plans</a></p>}
  </section>
}

/** The quarter's setup in four plain steps, each with its state, so no technical guide is needed. */
function SetupSteps({ applied, grades, plans, previewing }: { applied: boolean; grades: string[]; plans: number; previewing: boolean }) {
  const steps: [string, string, boolean, React.ReactNode][] = [
    ['Upload the pacing guide', 'The .xlsx workbook with the 6th, 7th and 8th Grade sheets. Nothing changes yet.', applied || previewing, null],
    ['Review and apply', 'Check each grade’s days, Bell Work, locations and matches; set the quarter dates and days off; then Apply. Your permanent lesson edits are kept, and any conflict is shown for you to decide.', applied, null],
    ['Create each class’s pacing plan', 'After applying, one plan per class period. Each period then keeps its own pace.', plans > 0, <Link key="p" href="/teacher/pacing">Class pacing</Link>],
    ['Teach from the classroom display', 'Bell Work & Display → Customize Display: pick a grade and day, edit for today or permanently, and publish to students when class starts.', false, <Link key="b" href="/teacher/bell-display?tab=customize">Customize Display</Link>],
  ]
  return <section className="panel stack setup-steps" aria-label="Quarter setup steps">
    <h2>Quarter setup</h2>
    <ol className="steps">{steps.map(([t, d, done, link], i) => <li key={t} className={done ? 'done' : ''}><strong>{done ? '✓ ' : `${i + 1}. `}{t}</strong> <span className="muted small">{d}</span> {link}</li>)}</ol>
    {applied && <p className="small muted">Curriculum on file for: {grades.join(', ')} grade · {plans} class pacing plan{plans === 1 ? '' : 's'}.</p>}
  </section>
}
