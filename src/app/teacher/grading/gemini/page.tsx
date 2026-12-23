// The older Gemini hand-off: the school's nine-column Gemini CSV for 7th and 8th grade.
// The weekly workbook (/teacher/grading/export) is the normal Friday workflow; this file stays for schools that need it.
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { gradingReady } from '@/lib/grading/policy'
import { SchoolGeminiCsv } from '../school-csv'
import { schoolDate } from '@/lib/season/calendar'
import '../grading.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Gemini CSV' }
/** Monday–Friday of the current school week, so the download works without choosing dates first. */
function thisWeek(): [string, string] {
  const t = new Date(schoolDate(new Date()) + 'T12:00:00Z'), dow = (t.getUTCDay() + 6) % 7
  const at = (n: number) => new Date(t.getTime() + n * 86400000).toISOString().slice(0, 10)
  return [at(-dow), at(4 - dow)]
}
const int = (v?: string) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 9 ? n : undefined }

export default async function GeminiCsvPage({ searchParams }: { searchParams: Promise<{ season?: string; grade?: string; week?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await gradingReady(db))) return <div className="stack"><h1>Gemini CSV</h1><p className="notice warn">Unavailable · migrations 008–010 require approval.</p></div>
  const classes = await staffClassrooms(db, user)
  const seasons = await db.query<{ id: string; name: string; status: string }>("select id, name, status from seasons order by (status='active') desc, created_at desc limit 12")
  const season = seasons.find(s => s.id === sp.season) ?? seasons.find(s => s.status === 'active') ?? seasons[0]
  const periods = [...new Set(classes.filter(c => ['7th', '8th'].includes(String(c.campaign_grade))).map(c => String(c.period)).filter(v => /^\d{1,3}$/.test(v)))].sort((x, y) => Number(x) - Number(y))
  return <div className="stack grading">
    <header className="page-head"><div><div className="kicker">Grading & Reports · Friday workflow</div><h1>Gemini CSV</h1>
      <p className="muted">Download the week’s written Bell Work for the school-approved Gemini account, then match the results to Canvas on this device.</p></div></header>
    {seasons.length > 1 && <form className="row" method="get"><label>Season<select name="season" defaultValue={season?.id}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}{s.status === 'active' ? ' (active)' : ''}</option>)}</select></label><button className="btn sm ghost">Change</button></form>}
    {season ? <SchoolGeminiCsv seasonId={season.id} periods={periods} grade={['7th', '8th'].includes(sp.grade ?? '') ? sp.grade! : '8th'} week={int(sp.week)} from={int(sp.week) ? undefined : thisWeek()[0]} to={int(sp.week) ? undefined : thisWeek()[1]} />
      : <p className="notice">No season yet. Create one in Quarterly Setup.</p>}
    <section className="panel stack">
      <h2>Next steps</h2>
      <ol className="onboard-steps">
        <li>Approve or adjust grades in the <Link href="/teacher/grading">Weekly Bell Work Grading</Link> center.</li>
        <li>Match Gemini’s results to Canvas with <Link href="/teacher/grading/canvas-mapping">Local Canvas Mapping</Link> (stays on this device).</li>
      </ol>
      <p className="small muted">The normal Friday workflow is the <Link href="/teacher/grading/export">Weekly Grading Center</Link>: one workbook per grade, with guidance, missing and excused work, and both submission times. Sixth-grade Typing.com grading stays entirely outside Dungeon 404.</p>
    </section>
  </div>
}
