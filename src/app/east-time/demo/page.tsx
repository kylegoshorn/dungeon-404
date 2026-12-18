import Link from 'next/link'
import { longDate, SUBJECTS, PROGRESS } from '@/lib/east-time/core'
import { DEMO_DATES, DEMO_TEAM, DEMO_MEMBERS, demoDay, demoHistory, filterDemoReports } from '@/lib/east-time/demo-data'
import { Report } from '../report'
import '../east-time.css'

export const metadata = { title: 'Sample East Time Team Portal', robots: { index: false, follow: false } }
type SP = { date?: string; q?: string; subject?: string; progress?: string; student?: string }

export default async function DemoPortal({ searchParams }: { searchParams: Promise<SP> }) {
  const raw = await searchParams
  const sp: SP = Object.fromEntries(Object.entries(raw).filter(([,value])=>typeof value==='string'))
  const date = DEMO_DATES.find(d=>d===sp.date) ?? DEMO_DATES[0]
  const day = demoDay(date)
  const shown = filterDemoReports(day.reports,sp.q,sp.subject,sp.progress)
  const needle = (sp.q ?? '').trim().toLowerCase().slice(0,40)
  const missing = day.missing.filter(m=>!needle || (m.first_name+' '+m.last_initial).toLowerCase().includes(needle))
  const student = DEMO_MEMBERS.find(m=>m.user_id===sp.student)
  const history = student ? demoHistory(student.user_id) : null
  const base = '/east-time/demo?date='+date
  return (
    <main className="et-main stack" id="main">
      <header className="et-head">
        <div><p className="dim">East Time Team Portal · read-only</p><h1>{DEMO_TEAM}</h1></div>
        <Link href="/east-time/portal" className="btn sm ghost">Staff sign-in</Link>
      </header>
      <p className="notice warn" role="note"><strong>DEMONSTRATION — fictional student data only.</strong> This is a sample of what your teachers will see. It is separate from the live portal.</p>
      <p className="notice" role="note"><strong>Self-reported.</strong> The live portal displays students’ own East Time reports, not verified grades or attendance. A missing report does not mean the student was absent or did no work.</p>
      <form className="et-filters panel" method="get" action="/east-time/demo">
        <label>Date<select name="date" defaultValue={date}>{DEMO_DATES.map(d=><option key={d} value={d}>{longDate(d)}</option>)}</select></label>
        <label>Search<input name="q" defaultValue={sp.q ?? ''} maxLength={40} placeholder="First name" /></label>
        <label>Subject<select name="subject" defaultValue={sp.subject ?? ''}><option value="">All</option>{SUBJECTS.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Progress<select name="progress" defaultValue={sp.progress ?? ''}><option value="">All</option>{PROGRESS.map(s=><option key={s}>{s}</option>)}</select></label>
        <button className="btn sm">Show</button>
        {(sp.q || sp.subject || sp.progress || student) && <Link href={base} className="btn sm ghost">Clear filters</Link>}
      </form>
      <h2>{longDate(date)}</h2>
      <div className="et-stats">
        <div className="et-stat"><strong>{day.enrolled}</strong>Students enrolled</div>
        <div className="et-stat"><strong>{day.submitted}</strong>Reports submitted</div>
        <div className="et-stat"><strong>{day.enrolled-day.submitted}</strong>No report submitted</div>
      </div>
      {student && history ? <section className="stack">
        <p><Link href={base}>← Back to {longDate(date)}</Link></p>
        <h2>Previous reports · {student.first_name} {student.last_initial}.</h2>
        {history.length ? history.map((r,i)=><div key={r.id}><h3>{longDate(r.report_date)}</h3><Report r={r} open={i===0} /></div>) : <p className="dim">No reports yet.</p>}
      </section> : <>
        <section className="stack">
          <h2>Reports ({shown.length})</h2>
          {shown.length ? shown.map((r,i)=><div key={r.id} className="stack"><Report r={r} open={i===0} /><Link className="dim" href={base+'&student='+r.user_id}>Previous reports for {r.first_name} {r.last_initial}.</Link></div>) : <p className="dim">No reports match.</p>}
        </section>
        <section className="stack">
          <h2>No report submitted ({missing.length})</h2>
          {missing.length ? <ul>{missing.map(m=><li key={m.user_id}>{m.first_name} {m.last_initial}. · <Link className="dim" href={base+'&student='+m.user_id}>previous reports</Link></li>)}</ul> : <p className="dim">Everyone submitted.</p>}
        </section>
      </>}
    </main>
  )
}
