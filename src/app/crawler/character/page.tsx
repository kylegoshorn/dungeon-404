import { requireStudent } from '@/lib/auth'
import { getCrawler, getSelectionData } from '@/lib/crawler-data'
import { CharacterSelect } from './select'

export const metadata = { title: 'Character Selection' }

export default async function CharacterPage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const data = await getSelectionData(c)
  const strip = (r: Record<string, unknown>) => ({ id: r.id as string, kind: r.kind as string, name: r.name as string, rarity: r.rarity as string, description: r.description as string, data: r.data as Record<string, unknown>, available: r.available as boolean, requirement: r.requirement as string })
  return (
    <CharacterSelect
      crawler={{ name: c.s.crawler_name, level: c.s.level, palette: c.s.palette, raceId: c.s.race_id, classId: c.s.class_id }}
      races={data.races.map(strip)} classes={data.classes.map(strip)}
      raceUnlock={c.cfg.raceUnlockLevel} classUnlock={c.cfg.classUnlockLevel}
      cooldownUntil={data.cooldownUntil} cooldownDays={c.cfg.identityChangeCooldownDays}
    />
  )
}
