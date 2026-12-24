import { availableSql, releasedJson } from '@/lib/collections/seasonal'
import { getConfig } from '@/lib/game/engine'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { ART_KEYS, STUDIO_KINDS } from '@/lib/studio/schema'
import { Editor } from '../editor'

export const metadata = { title: 'Edit Content' }

export default async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff()
  const { id } = await params
  const db = await getDb()
  const [row] = await db.query<Row>(`select c.*, (select count(*)::int from inventory i where i.content_id = c.id) as owners, (select count(*)::int from achievements_earned e where e.achievement_id = c.id) as earners from content c where c.id = $1`, [id])
  if (!row) notFound()
  if (!STUDIO_KINDS.includes(row.kind)) return <div className="panel"><h1>{row.name}</h1><p className="muted">{row.kind} entries are part of the core library and are managed from the Dungeon Campaign and Settings pages.</p><Link href="/teacher/studio">Back</Link></div>
  const rewards = await db.query<Row>(`select id, kind, name from content where kind in ('item','companion','title','frame','background') and status = 'published' and ${availableSql('content', 1)} order by kind, name`, [releasedJson(await getConfig(db))])
  return (
    <div className="stack">
      <Link href="/teacher/studio" className="dim">← Content Studio</Link>
      <Editor initial={{ id: row.id, kind: row.kind, name: row.name, rarity: row.rarity, slot: row.slot, description: row.description, data: row.data, status: row.status, origin: row.origin, grades: row.grades, seasonal: !!row.season_id, owners: row.owners + row.earners }} art={ART_KEYS} rewards={rewards as never} />
    </div>
  )
}
