import { availableSql, releasedJson } from '@/lib/collections/seasonal'
import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { raceAvailable, classAvailable, DEFAULT_OWNED } from '@/lib/game/engine'
import { badgeByKey, usualGoal } from '@/lib/achievements/texts'
import { isOn } from '@/lib/achievements/settings'
import { Codex } from './codex'

export const metadata = { title: 'Crawler Codex' }

export default async function CodexPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireStudent()
  const { tab } = await searchParams
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const [rows, owned, achieved] = await Promise.all([
    db.query<Record<string, unknown>>(`select c.id, c.kind, c.name, c.rarity, c.slot, c.description, c.data, c.season_id is not null as seasonal, s.name as season_name from content c left join seasons s on s.id = c.season_id where c.status = 'published' and c.kind in ('race','class','item','companion','achievement','title','frame','background') and (${availableSql('c', 1)} or exists (select 1 from inventory i where i.content_id = c.id and i.student_id = $2))
      and (c.data->>'quarterly' is null or exists (select 1 from inventory i where i.content_id = c.id and i.student_id = $2) or exists (select 1 from achievements_earned e where e.achievement_id = c.id and e.student_id = $2)) order by c.kind, c.sort_order, c.name`, [releasedJson(c.cfg), user.id]),
    db.query<{ content_id: string; first_acquired_at: string }>('select content_id, first_acquired_at::text from inventory where student_id = $1', [user.id]),
    db.query<{ achievement_id: string; earned_at: string }>('select achievement_id, earned_at::text from achievements_earned where student_id = $1', [user.id]),
  ])
  const ownedMap = new Map(owned.map(o => [o.content_id, o.first_acquired_at]))
  for (const d of DEFAULT_OWNED) if (!ownedMap.has(d)) ownedMap.set(d, '')
  const achMap = new Map(achieved.map(a => [a.achievement_id, a.earned_at]))
  const ownedSet = new Set(ownedMap.keys()), achSet = new Set(achMap.keys())
  const equipped = new Set([c.s.race_id, c.s.class_id, ...Object.values(c.s.equipped ?? {})])
  const entries = rows.map(r => {
    const id = r.id as string, kind = r.kind as string
    let discovered = false, acquired: string | null = null, how = ''
    const d = r.data as Record<string, unknown>
    if (kind === 'achievement') { discovered = achSet.has(id); acquired = achMap.get(id) ?? null; how = isOn(c.cfg.achievements, id) ? badgeByKey.get(id)!.requirement(c.s.campaign_grade, usualGoal(id, c.s.campaign_grade)) : String(d.condition ?? '') }
    else if (kind === 'race') { discovered = raceAvailable(r); how = 'Open to every crawler from level 1. A confirmed race stays for the quarter.' }
    else if (kind === 'class') { discovered = classAvailable(r, c.s.level, c.cfg, ownedSet); how = `Unlocks at level ${Math.max(c.cfg.classUnlockLevel, Number(d.unlockLevel) || 0)}` }
    else { discovered = ownedMap.has(id); acquired = ownedMap.get(id) || null; how = d.lootable === false ? 'Special reward (events or achievements)' : 'Compensation Boxes, events, or crafting with salvage' }
    return { id, kind, name: r.name as string, rarity: (r.rarity as string) ?? 'common', slot: r.slot as string | null, description: r.description as string, data: d, seasonal: !!r.seasonal, season: (r.season_name as string) ?? null, discovered, acquired, how, equipped: equipped.has(id) }
  })
  return <Codex key={tab ?? 'race'} entries={entries} initialTab={tab ?? 'race'} salvage={c.s.salvage} craftCost={c.cfg.craftCost} />
}
