import { redirect } from 'next/navigation'
import { requireStudent } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { DEFAULT_OWNED } from '@/lib/game/engine'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { borderOf } from '@/lib/art/customize'
import { paintedArt } from '@/lib/art/painted'
import { EXPANSIONS, availableSql, effectiveStatus, releasedJson } from '@/lib/collections/seasonal'
import { progressOf, setsFor } from '@/lib/collections/progress'
import type { ContentLike } from '@/components/art'
import { Gallery, type GalleryItem, type State } from './gallery'

export const metadata = { title: 'Collection' }

/** Everything collectible in one place. Read-only: equipping and crafting use the same actions as Inventory and Codex. */
export default async function CollectionPage({ searchParams }: { searchParams: Promise<{ set?: string }> }) {
  const user = await requireStudent()
  const [{ set }, crawler] = await Promise.all([searchParams, getCrawler(user.id)])
  const c = crawler!
  if (!c.premium.gallery) redirect('/crawler/inventory')
  const db = await getDb()
  const [rows, inventory] = await Promise.all([
    db.query<Row>(`select c.id, c.kind, c.name, c.rarity, c.slot, c.description, c.data, c.status from content c where c.kind in ('item','companion','title','frame','background')
      and ((c.status = 'published' and ${availableSql('c', 1)}) or exists (select 1 from inventory i where i.content_id = c.id and i.student_id = $2)) order by c.sort_order, c.name`, [releasedJson(c.cfg), user.id]),
    db.query<{ content_id: string; quantity: number }>('select content_id, quantity from inventory where student_id = $1', [user.id]),
  ])
  const quantity = new Map([...DEFAULT_OWNED.map(id => [id, 1] as const), ...inventory.map(i => [i.content_id, Number(i.quantity)] as const)])
  const owned = new Set(quantity.keys()), equipped = new Set(Object.values(c.s.equipped ?? {}))
  const published = new Set(rows.filter(r => r.status === 'published').map(r => r.id as string))
  const sets = setsFor(rows.map(r => ({ id: r.id as string, collection: (r.data?.collection as string) ?? null })))
  const items: GalleryItem[] = rows.map(r => {
    const id = r.id as string, rarity = (r.rarity as string) ?? 'common', has = owned.has(id), special = r.data?.lootable === false, cost = c.cfg.craftCost[rarity] ?? null
    const state: State = equipped.has(id) ? 'equipped' : has ? 'owned' : special ? 'locked' : cost !== null && c.s.salvage >= cost ? 'available' : 'undiscovered'
    // A mystery stays a mystery: the name and description of an item nobody has found are not sent to the browser.
    return { id, kind: r.kind as string, slot: (r.slot as string) ?? null, rarity, state, quantity: quantity.get(id) ?? 0, cost: has || special ? null : cost, sets: sets.filter(s => s.ids.includes(id)).map(s => s.key),
      name: has ? r.name as string : 'Undiscovered', description: has ? (r.description as string) ?? '' : '', data: r.data as Record<string, unknown> }
  })
  const upcoming = EXPANSIONS.filter(e => effectiveStatus(c.cfg, e.key) === 'preview').map(e => ({ key: e.key, name: e.name, tagline: e.tagline, accent: e.accent, glow: e.glow, image: paintedArt('season-' + e.key) ?? null, opens: c.cfg.collections[e.key]?.status === 'released' ? c.cfg.collections[e.key].releaseOn : null, kinds: e.concepts.map(x => ({ kind: x.kind, rarity: x.rarity })) }))
  const worn = (slot: string) => c.equipped[slot] as ContentLike | undefined
  return <Gallery items={items} sets={sets.map(s => progressOf(s, owned, published, c.s.prefs))} initialSet={sets.some(s => s.key === set) ? set! : 'headwear'} salvage={c.s.salvage} upcoming={upcoming} fitted={c.premium.fitted}
    look={{ raceArt: (c.race?.data?.art as string) ?? null, appearance: appearanceFromPrefs(c.s.prefs), palette: c.s.palette, border: borderOf(c.s.prefs).color, backdrop: c.backdrop, frame: worn('frame'), background: worn('background'), headwear: worn('headwear'), accessory: worn('accessory'), tool: worn('tool'), artifact: worn('artifact'), companion: worn('companion'), aura: c.aura, platform: c.platform }} />
}
