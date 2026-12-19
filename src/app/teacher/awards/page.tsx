import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { AWARD_CATEGORIES, MIGRATION_NOTICE, recognitionReady, teacherAwards, weekOf, defaultWeekLabel } from '@/lib/recognition/awards'
import { recommendations } from '@/lib/recognition/recommend'
import { ClassSwitch } from '@/components/recognition/class-switch'
import { AwardsDesk } from './desk'

export const metadata = { title: 'Weekly Awards' }

export default async function AwardsPage({ searchParams }: { searchParams: Promise<{ grade?: string; c?: string }> }) {
  const user = await requireStaff()
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, (await searchParams).c, (await searchParams).grade)
  if (!cls) return <p className="notice">No authorized classroom.</p>
  const head = (
    <div className="page-head"><div><div className="kicker">{String(cls.name)} · Recognition</div><h1>Weekly Awards</h1></div></div>
  )
  if (!(await recognitionReady(db))) return <div className="stack">{head}<p className="notice warn" role="status">{MIGRATION_NOTICE} Existing XP, achievements and rankings keep working.</p></div>
  const [roster, awards, cfg, recs] = await Promise.all([rosterFor(db, cls.id), teacherAwards(db, user, cls.id), getConfig(db), recommendations(db, user, cls.id)])
  const week = weekOf()
  return (
    <div className="stack">
      {head}
      <ClassSwitch classes={classes.map(c => ({ id: c.id as string, name: c.name as string }))} current={cls.id} path="/teacher/awards" />
      <p className="dim">Awards are private to the crawler unless the Hall of Legends is on for this class. Improvement and academic awards never appear publicly. XP bonuses are optional, capped at your custom XP limit ({cfg.maxCustomXp}) and go through the normal XP ledger, so corrections and undo work exactly like Quick XP.</p>
      <AwardsDesk
        classroomId={cls.id}
        week={week}
        weekLabel={defaultWeekLabel(week)}
        maxBonus={cfg.maxCustomXp}
        categories={AWARD_CATEGORIES.map(c => ({ id: c.id, label: c.label, title: c.title }))}
        roster={roster.map(r => ({ id: r.user_id as string, tag: r.crawler_name as string, name: r.real_name as string }))}
        recs={recs.map(({ strength, ...r }) => (void strength, r))}
        awards={(awards ?? []).map(a => ({ id: a.id, studentId: a.student_id, tag: a.crawler_name, name: a.real_name, category: a.category, title: a.title, detail: a.detail, week: a.week_label, weekStart: a.week_start, xp: a.xp_bonus, status: a.status, publishOn: a.publish_on, hall: a.hall_visible, featured: a.featured, revokeReason: a.revoke_reason }))}
      />
    </div>
  )
}
