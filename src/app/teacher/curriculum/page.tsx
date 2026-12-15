import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { curriculumReady, loadImport } from '@/lib/curriculum/import'
import { ImportReview } from './review'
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
    {!preview && <section className="panel stack">
      <h2>Upload a pacing guide</h2>
      <form method="post" action="/teacher/curriculum/upload" encType="multipart/form-data" className="row">
        <input type="file" name="workbook" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required aria-label="Pacing guide workbook (.xlsx)" />
        <button className="btn primary" type="submit">Upload and preview</button>
      </form>
      <p className="muted">Expected sheets: Quarter Setup, 6th Grade, 7th Grade, 8th Grade, Standards Key. The workbook is read as data: formulas are not calculated, macros never run, and the original file is kept with the import. Up to 4 MB.</p>
    </section>}
    {preview && <ImportReview preview={JSON.parse(JSON.stringify(preview))} />}
    <section className="panel stack">
      <h2>Curriculum on file</h2>
      {!items.length ? <p className="muted">No curriculum yet.</p> : <div className="table-wrap"><table><thead><tr><th>Grade</th><th>Rows</th><th>Numbered days</th><th>Flex</th><th>Required written Bell Work</th></tr></thead>
        <tbody>{items.map(r => <tr key={r.grade}><td>{r.grade}</td><td>{r.total}</td><td>{r.numbered}</td><td>{r.flex}</td><td>{r.required}</td></tr>)}</tbody></table></div>}
      {quarters.length > 0 && <p className="muted">Quarters: {quarters.map(q => `${q.name} (${q.starts_on} – ${q.ends_on}, ${(q.days_off ?? []).length} days off)`).join(' · ')}</p>}
      <div className="row"><Link className="btn" href="/teacher/pacing">Class pacing &amp; today’s lesson</Link><Link className="btn ghost" href="/teacher/curriculum/dashboard">Quarterly pacing dashboard</Link></div>
    </section>
    {imports.length > 0 && <section className="panel stack"><h2>Import history</h2><div className="table-wrap"><table><thead><tr><th>Uploaded</th><th>File</th><th>Status</th><th>Receipt</th><th /></tr></thead><tbody>
      {imports.map(i => <tr key={i.id}><td>{new Date(i.created_at).toLocaleString('en-US', { timeZone: 'America/Indiana/Indianapolis' })}</td><td>{i.filename} · {Math.ceil(i.byte_size / 1024)} KB</td><td>{i.status}</td>
        <td>{i.receipt ? Object.entries(i.receipt.grades ?? {}).map(([g, t]: [string, any]) => `${g}: +${t.created} new, ${t.updated} updated, ${t.unchanged} unchanged, ${t.skipped} skipped${t.retired ? `, ${t.retired} retired` : ''}`).join(' · ') : ''}</td>
        <td><a className="btn ghost" href={`/teacher/curriculum/original?id=${i.id}`}>Original file</a>{i.status === 'previewed' && <Link className="btn ghost" href={`/teacher/curriculum?import=${i.id}`}>Review</Link>}</td></tr>)}
    </tbody></table></div></section>}
  </div>
}
