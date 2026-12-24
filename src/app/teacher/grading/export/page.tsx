import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { gradingReady } from '@/lib/grading/policy'
import { schoolDate } from '@/lib/season/calendar'
import { EXPORT_GRADES, mondayOf, pastExports, schoolWeeks, weekReview } from '@/lib/bell-work/weekly-export'
import { WeeklyExportView } from './client'
import '../grading.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Weekly Bell Work Export' }

export default async function WeeklyExportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await gradingReady(db))) return <div className="stack"><h1>Weekly Bell Work Export</h1><p className="notice warn">Unavailable · migrations 008–010 require approval.</p></div>
  const classes = await staffClassrooms(db, user), today = schoolDate(new Date())
  const taught = EXPORT_GRADES.filter(g => classes.some(c => c.campaign_grade === g)), grades = taught.length ? taught : [...EXPORT_GRADES]
  const grade = grades.find(g => g === sp.grade) ?? grades.find(g => g === classes.find(c => c.id === sp.c)?.campaign_grade) ?? grades[0]
  const { weeks, current } = await schoolWeeks(db, user, grade, today)
  const week = weeks.find(w => w.monday === sp.week) ?? weeks.find(w => w.monday === current) ?? null
  const review = week ? await weekReview(db, user, grade, week.monday) : []
  return <div className="stack grading">
    <header className="page-head"><div><div className="kicker">7th and 8th grade</div><h1>Weekly Bell Work Export</h1>
      <p className="muted">Download one Excel workbook for a whole grade, then grade it in your own Gemini and Canvas. Dungeon 404 stores no scores here and never contacts Gemini or any AI service.</p></div></header>
    <WeeklyExportView key={`${grade}:${week?.monday}`} grades={grades} grade={grade} periods={Object.fromEntries(grades.map(g => [g, classes.filter(c => c.campaign_grade === g).length]))}
      weeks={weeks} week={week} thisWeek={mondayOf(today)} review={review} past={(await pastExports(db, user))} />
  </div>
}
