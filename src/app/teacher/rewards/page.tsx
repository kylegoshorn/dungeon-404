import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { ClassTabs } from '@/components/teacher/nav'
import { Rewards } from './rewards'

export const metadata = { title: 'Achievements & Loot' }

export default async function RewardsPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireStaff()
  const { c } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = pickClass(classes, c)
  if (!cls) return <p>No classes.</p>
  const [roster, achievements, boxes, earned] = await Promise.all([
    rosterFor(db, cls.id),
    db.query<Row>(`select id, kind, name, rarity, description, data from content where kind = 'achievement' and status = 'published' order by (data->'trigger'->>'type' <> 'teacher'), data->>'category', name`),
    db.query<Row>(`select id, name, data from content where kind = 'box' and status = 'published' order by sort_order`),
    db.query<Row>(`select e.achievement_id, count(*)::int as n from achievements_earned e join students s on s.user_id = e.student_id where s.classroom_id = $1 group by 1`, [cls.id]),
  ])
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Recognition</div><h1>Achievements & Loot</h1></div>
        <p className="muted" style={{ maxWidth: 520 }}>Award teacher-confirmed achievements (academic, behavior, collaboration) to one student or many. Loot is cosmetic only and never affects grades.</p></div>
      <ClassTabs classes={classes as never} current={cls.id} base="/teacher/rewards" />
      <Rewards roster={roster.map(r => ({ id: r.user_id as string, name: r.real_name as string }))} achievements={achievements as never} boxes={boxes as never} earned={Object.fromEntries(earned.map(e => [e.achievement_id, e.n]))} />
    </div>
  )
}
