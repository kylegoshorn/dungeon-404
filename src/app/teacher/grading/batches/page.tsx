import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { gradingReady, listPolicies } from '@/lib/grading/policy'
import { listBatches } from '@/lib/grading/gemini'
import { gradeWeeks } from '@/lib/grading/weeks'
import { weeklyLedger } from '@/lib/grading/ledger'
import { schoolDate } from '@/lib/season/calendar'
import { GeminiWorkflow } from './client'
import { EarlierTools } from '../earlier'
import '../grading.css'

export const dynamic = 'force-dynamic'

export default async function GeminiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await gradingReady(db))) return <div className="stack"><h1>Earlier Grading Batches</h1><p className="notice warn">Unavailable · migrations 008–010 require approval.</p></div>
  const classes = (await staffClassrooms(db, user)).map(c => ({ id: c.id as string, name: c.name as string, grade: c.campaign_grade as string, period: c.period as string }))
  const seasons = await db.query<{ id: string; name: string; status: string }>("select id, name, status from seasons order by (status='active') desc, created_at desc limit 12")
  const policies = (await listPolicies(db, user)).map(p => ({ id: p.id, label: `${p.name} · v${p.version}` }))
  const batches = JSON.parse(JSON.stringify(await listBatches(db, user)))
  const grades = ['7th', '8th'].filter(g => classes.some(c => c.grade === g))
  const grade = grades.includes(sp.grade ?? '') ? sp.grade! : grades.find(g => g === classes.find(c => c.id === sp.c)?.grade) ?? grades[0] ?? ''
  const season = seasons.find(s => s.id === sp.season)?.id ?? seasons[0]?.id ?? ''
  const { weeks, current } = grade && season ? await gradeWeeks(db, user, season, grade, schoolDate(new Date())) : { weeks: [], current: null }
  const week = weeks.find(w => String(w.week) === sp.week)?.week ?? current
  const ids = classes.filter(c => c.grade === grade).map(c => c.id)
  const ledger = week && ids.length ? await weeklyLedger(db, user, { classroomIds: ids, seasonId: season, week }) : []
  const review = [...new Set(ledger.map(g => g.period))].sort((a, b) => Number(a) - Number(b)).map(period => {
    const rows = ledger.filter(g => g.period === period), sum = (k: 'onTime' | 'late' | 'makeup' | 'missing' | 'excused' | 'open') => rows.reduce((n, g) => n + g[k], 0)
    return { period, students: rows.length, onTime: sum('onTime'), late: sum('late'), makeup: sum('makeup'), missing: sum('missing'), excused: sum('excused'), open: sum('open'), approved: rows.filter(g => g.weekGrade && !g.weekGrade.stale).length }
  })
  return <div className="stack grading">
    <header className="page-head"><div><div className="kicker">Optional · needs a grading policy</div><h1>Earlier Grading Batches</h1>
      <p className="muted">One workbook per grade, every period included. It uses random reference IDs in place of names, and Dungeon 404 never contacts Gemini or any AI service. Sixth grade is graded in Typing.com, outside Dungeon 404.</p></div></header>
    <EarlierTools />
    {grades.length ? <GeminiWorkflow key={`${grade}:${season}:${week}`} classes={classes} seasons={seasons} policies={policies} batches={batches} weeks={weeks} current={current} review={review} initial={{ grade, season, week: week ? String(week) : '', policy: sp.policy }} /> : <p className="notice">No 7th or 8th grade classes are assigned to you.</p>}
  </div>
}
