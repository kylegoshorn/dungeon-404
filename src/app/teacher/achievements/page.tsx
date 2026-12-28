import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, teacherScope } from '@/lib/teacher-data'
import { teacherView } from '@/lib/achievements/view'
import { PageHeader } from '@/components/ui/core'
import { AchievementDesk } from './desk'
import './achievements.css'

export const metadata = { title: 'Automatic Achievements' }

export default async function AutomaticAchievementsPage({ searchParams }: { searchParams: Promise<{ grade?: string; c?: string }> }) {
  const user = await requireStaff(), db = await getDb(), url = await searchParams
  const scope = await teacherScope(await staffClassrooms(db, user), url)
  if (!scope) return <p className="notice">No authorized classroom.</p>
  const first = scope.cls ? scope.cls.id : scope.grade
  return (
    <div className="stack aa">
      <PageHeader title="Automatic Achievements" context="Dungeon Management" />
      <p className="muted aa-lead">Badges for things you already record. Nothing to grade. They give no XP and no loot, and official grades stay outside Dungeon 404.</p>
      <AchievementDesk key={first} view={await teacherView(db, user)} scope={first} />
    </div>
  )
}
