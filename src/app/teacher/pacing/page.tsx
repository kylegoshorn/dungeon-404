import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { curriculumReady } from '@/lib/curriculum/import'
import { loadPlan } from '@/lib/curriculum/pacing'
import { reconcilePreview } from '@/lib/curriculum/reconcile'
import { schoolDate } from '@/lib/season/calendar'
import { PacingClient, CreatePlan } from './client'
import '../curriculum/curriculum.css'

export const dynamic = 'force-dynamic'
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; d?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const classes = await staffClassrooms(db, user), cls = await pickClass(classes, sp.c)
  if (!cls) return <p>No authorized classroom.</p>
  if (!(await curriculumReady(db))) return <div className="stack"><h1>Class Pacing &amp; Today’s Lesson</h1>
    <p className="notice warn">Unavailable · migration 011_curriculum_engine.sql requires approval and application. The Lesson Library keeps working as before.</p></div>
  const today = schoolDate(new Date()), day = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today
  const data = await loadPlan(db, user, cls.id, day)
  const tabs = <nav className="row class-tabs" aria-label="Class period">{classes.map(c => <Link key={c.id} className={'btn' + (c.id === cls.id ? ' primary' : ' ghost')} href={`/teacher/pacing?c=${c.id}${sp.d ? `&d=${day}` : ''}`}>{c.name}</Link>)}</nav>
  const head = <header><div className="kicker">{cls.name} · independent pacing</div><h1>Class Pacing &amp; Today’s Lesson</h1></header>
  if (!data.plan) {
    const quarters = await db.query(`select id, name, starts_on::text as starts_on, ends_on::text as ends_on from curriculum_quarters where owner_id=$1 order by created_at desc`, [user.id])
    const [{ n }] = await db.query('select count(*)::int as n from curriculum_items where owner_id=$1 and grade=$2 and retired_at is null', [user.id, cls.campaign_grade])
    return <div className="stack pacing">{head}{tabs}<section className="panel stack"><h2>No pacing plan for this class yet</h2>
      {!n ? <p>Import a pacing guide with a {cls.campaign_grade} grade sheet first. <Link href="/teacher/curriculum">Pacing Guide &amp; Curriculum</Link></p>
        : <CreatePlan classroomId={cls.id} quarters={quarters} items={n} grade={cls.campaign_grade} />}</section></div>
  }
  const [display] = await db.query('select version, mode, draft, published_at from classroom_lessons where classroom_id=$1', [cls.id])
  const pending = (await reconcilePreview(db, user, cls.id, [], today).catch(() => null))?.proposals.length ?? 0
  return <div className="stack pacing">{head}{tabs}
    {pending > 0 && <p className="notice warn" role="status">The curriculum changed since this plan was made: {pending} suggested {pending === 1 ? 'change' : 'changes'} for {cls.name}. <Link href={`/teacher/curriculum/reconcile?grade=${cls.campaign_grade}`}>Review and choose</Link> (nothing changes until you confirm).</p>}
    <PacingClient key={cls.id + day} classroomId={cls.id} className={cls.name} grade={cls.campaign_grade} day={day} isToday={day === today}
      plan={JSON.parse(JSON.stringify({ version: data.plan.version, quarter: data.plan.quarter_name }))} rows={JSON.parse(JSON.stringify(data.rows))}
      standing={JSON.parse(JSON.stringify(data.standing))} calendar={data.calendar} displayVersion={display?.version ?? 0} />
  </div>
}
