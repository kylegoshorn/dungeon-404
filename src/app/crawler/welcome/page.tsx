import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { onboardingState, tagOptions } from '@/lib/intake/onboarding'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { Welcome } from './client'

export const metadata = { title: 'New Crawler Orientation' }

export default async function WelcomePage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const [teacher] = await db.query<{ display_name: string }>('select u.display_name from classrooms c join app_users u on u.id = c.teacher_id where c.id = $1', [c.s.classroom_id])
  const prefs = (c.s.prefs ?? {}) as Record<string, unknown>
  const state = onboardingState(prefs)
  const canRename = state === 'pending' && !prefs.tagChosen
  return (
    <Welcome
      crawlerName={c.s.crawler_name}
      classroom={`${c.s.classroom_name}`}
      teacher={teacher?.display_name ?? 'your teacher'}
      tags={canRename ? await tagOptions(db) : []}
      identityOpen={!!((c.canChooseRace && !c.s.race_id) || (c.canChooseClass && !c.s.class_id))}
      hasRace={!!c.s.race_id}
      appearance={appearanceFromPrefs(prefs)}
      palette={c.s.palette}
      raceArt={(c.race?.data?.art as string) ?? null}
      raceName={(c.race?.name as string) ?? null}
    />
  )
}
