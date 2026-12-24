import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { premiumFlags } from '@/lib/premium/flags'
import { LootRoom } from './room'

export const metadata = { title: 'Loot Distribution' }

export default async function LootPage() {
  const user = await requireStudent()
  const db = await getDb()
  const boxes = await db.query<{ id: string; box_id: string; source: string; name: string; data: Record<string, unknown>; granted_at: string }>(
    `select b.id, b.box_id, b.source, c.name, c.data, b.granted_at::text from loot_boxes b join content c on c.id = b.box_id where b.student_id = $1 and b.opened_at is null order by (c.data->>'tier')::int desc, b.granted_at`, [user.id])
  const recent = await db.query<{ id: string; kind: string; name: string; rarity: string; slot: string | null; data: Record<string, unknown>; was_duplicate: boolean; salvage_gained: number; box: string }>(
    `select c.id, c.kind, c.name, c.rarity, c.slot, c.data, b.was_duplicate, b.salvage_gained, bx.name as box from loot_boxes b join content c on c.id = b.result_content_id join content bx on bx.id = b.box_id where b.student_id = $1 and b.opened_at is not null order by b.opened_at desc limit 12`, [user.id])
  const odds = await db.query<{ id: string; name: string; description: string; data: { odds: Record<string, number>; tier: number } }>(`select id, name, description, data from content where kind = 'box' order by sort_order`)
  const premium = premiumFlags(await getConfig(db)).loot
  return <LootRoom premium={premium} boxes={boxes} recent={recent} odds={odds} />
}
