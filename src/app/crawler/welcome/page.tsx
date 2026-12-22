import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getCrawler, getSelectionData } from '@/lib/crawler-data'
import { onboardingState, tagOptions } from '@/lib/intake/onboarding'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { Welcome, type RaceCard } from './client'

export const metadata = { title: 'Create Your Character' }
export const dynamic = 'force-dynamic'

// New crawler orientation and character creation. Every choice is saved the moment it is made, so a student who closes
// the iPad resumes at the first step they have not finished. Nothing here awards XP, items or achievements twice:
// starter items are granted once at account creation; race/class selection goes through chooseIdentity (unchanged rules).
export default async function WelcomePage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const [teacher] = await db.query<{ display_name: string }>('select u.display_name from classrooms c join app_users u on u.id = c.teacher_id where c.id = $1', [c.s.classroom_id])
  const prefs = (c.s.prefs ?? {}) as Record<string, unknown>
  const state = onboardingState(prefs)
  const canRename = state === 'pending' && !prefs.tagChosen
  const sel = await getSelectionData(c)
  const races: RaceCard[] = (sel.races as Record<string, any>[]).map(r => ({ id: String(r.id), name: String(r.name), description: String(r.description ?? ''), art: (r.data?.art as string) ?? null, available: !!r.available, requirement: String(r.requirement) }))
  const strip = (r: Record<string, unknown>) => ({ id: r.id as string, kind: r.kind as string, name: r.name as string, rarity: r.rarity as string, description: r.description as string, data: r.data as Record<string, unknown>, available: r.available as boolean, requirement: r.requirement as string })
  const appearance = appearanceFromPrefs(prefs)
  // Resume: the first unfinished step (welcome → name → race → look → preview).
  const start = state !== 'pending' ? 0 : !prefs.tagChosen && !prefs.welcomed ? 0 : !prefs.tagChosen ? 1 : (!c.s.race_id && (c.canChooseRace || !appearance)) ? 2 : !appearance ? 3 : 4
  return (
    <Welcome
      start={start}
      creating={prefs.createCharacter === true}
      crawlerName={c.s.crawler_name}
      classroom={`${c.s.classroom_name}`}
      teacher={teacher?.display_name ?? 'your teacher'}
      tags={canRename ? await tagOptions(db) : []}
      tagChosen={!!prefs.tagChosen}
      level={c.s.level}
      raceUnlock={c.cfg.raceUnlockLevel}
      canChooseRace={c.canChooseRace}
      races={races}
      studio={{
        crawler: { name: c.s.crawler_name, level: c.s.level, palette: c.s.palette, raceId: c.s.race_id, classId: c.s.class_id },
        races: sel.races.map(strip), classes: sel.classes.map(strip), raceUnlock: c.cfg.raceUnlockLevel, classUnlock: c.cfg.classUnlockLevel,
        cooldownUntil: sel.cooldownUntil, cooldownDays: c.cfg.identityChangeCooldownDays,
      }}
      appearance={appearance}
      palette={c.s.palette}
      raceArt={(c.race?.data?.art as string) ?? null}
      raceName={(c.race?.name as string) ?? null}
      className={(c.klass?.name as string) ?? null}
    />
  )
}
