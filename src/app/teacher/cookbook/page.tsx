import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { cookbookView } from '@/lib/cookbook/server'
import { staffClassrooms } from '@/lib/access'
import { Cookbook } from './client'
import './cookbook.css'

export const metadata = { title: 'The Anarchist’s Cookbook' }
export const dynamic = 'force-dynamic'

export default async function CookbookPage({ searchParams }: { searchParams: Promise<{ grade?: string; lesson?: string }> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  const grades = (['6th', '7th', '8th'] as const)
  let grade: string = grades.includes(sp.grade as never) ? sp.grade! : ''
  if (!grade) {
    const [first] = await db.query<{ g: string }>('select campaign_grade as g from classrooms where teacher_id=$1 and active order by campaign_grade desc limit 1', [user.id])
    grade = first?.g ?? '8th'
  }
  const data = await cookbookView(db, user, grade).catch(e => ({ error: (e as Error).message }))
  const classes = data && !('error' in data) ? (await staffClassrooms(db, user)).filter(c => c.campaign_grade === grade && c.teacher_id === user.id).map(c => ({ id: String(c.id), name: String(c.name) })) : []
  return (
    <div className="stack cookbook">
      <div className="page-head"><div><div className="kicker">Curriculum &amp; Pacing</div><h1>The Anarchist’s Cookbook</h1><p className="cb-sub">Your personal teaching playbook.</p></div>
        <p className="muted" style={{ maxWidth: 700 }}>Plan the sequence, see each lesson’s instructional date, edit what students see, and keep private notes. You choose where every change applies: today only, this quarter, or the permanent curriculum. Taught lessons, Bell Work and student work are never rewritten.</p></div>
      <nav className="cb-grades" aria-label="Grade">
        {grades.map(g => <Link key={g} href={`/teacher/cookbook?grade=${g}`} className={`btn ${g === grade ? 'primary' : 'ghost'}`} aria-current={g === grade ? 'page' : undefined}>{g} grade</Link>)}
      </nav>
      {!data
        ? <p className="notice warn">The Cookbook needs database migration 102 (pending review). Until then use <Link href="/teacher/pacing">Class Pacing</Link> and the <Link href="/teacher/lessons">Lesson Library</Link>.</p>
        : 'error' in data
          ? <p className="notice warn">{data.error}</p>
          : <Cookbook key={grade} data={JSON.parse(JSON.stringify(data))} classes={classes} initialLesson={sp.lesson ?? null} />}
    </div>
  )
}
