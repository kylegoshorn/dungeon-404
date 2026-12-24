import { appearanceFromPrefs } from '@/lib/art/appearance'
import { requireStudent } from '@/lib/auth'
import { getCrawler, getInventory } from '@/lib/crawler-data'
import { borderOf, sceneOf } from '@/lib/art/customize'
import { InventoryBoard } from './board'

export const metadata = { title: 'Inventory' }

export default async function InventoryPage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const inv = await getInventory(user.id)
  const plain = (r: Record<string, unknown>) => ({ id: r.id as string, kind: r.kind as string, name: r.name as string, rarity: (r.rarity as string) ?? 'common', slot: (r.slot as string) ?? null, description: (r.description as string) ?? '', data: r.data as Record<string, unknown>, quantity: Number(r.quantity ?? 1) })
  return <InventoryBoard items={inv.items.map(plain)} colors={inv.colors.map(plain)} equipped={c.s.equipped ?? {}} palette={c.s.palette} level={c.s.level} border={borderOf(c.s.prefs).key} scene={sceneOf(c.s.prefs).key} sceneWorn={c.backdrop !== null} worldImage={c.worldImage} raceArt={(c.race?.data?.art as string) ?? null} appearance={appearanceFromPrefs(c.s.prefs)} salvage={c.s.salvage} premium={c.premium} aura={c.aura} platform={c.platform} />
}
