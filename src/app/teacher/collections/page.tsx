import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { EXPANSIONS, effectiveStatus } from '@/lib/collections/seasonal'
import { paintedArt } from '@/lib/art/painted'
import { premiumArtwork, premiumEnabled } from '@/lib/premium/flags'
import { libraryRows } from '@/lib/content/library'
import { QUEUE } from '@/lib/art/production/queue'
import { CollectionControls } from './controls'

/** The starter library, for the preview only: names and pictures, no database rows and nobody's inventory. */
const previewItems = () => libraryRows().filter(r => ['item', 'companion', 'frame', 'background'].includes(r.kind)).map(({ id, kind, name, slot, rarity, data: { art, glyph, color } }) => ({ id, kind, name, slot, rarity, data: { art, glyph, color } }))

export const metadata = { title: 'Collections and premium look' }

export default async function TeacherCollections() {
  const user = await requireStaff(), db = await getDb(), cfg = await getConfig(db)
  const counts = await db.query<{ key: string; n: number }>(`select data->>'collection' as key, count(*)::int as n from content where status = 'published' and data->>'collection' is not null group by 1`)
  const ready = new Map(counts.map(c => [c.key, c.n]))
  return <div className="stack">
    <div className="page-head"><div><div className="kicker">Optional extras</div><h1>Collections and premium look</h1></div></div>
    <CollectionControls isAdmin={user.role === 'admin'} premium={cfg.premium} enabled={premiumEnabled()} artwork={premiumArtwork()} items={previewItems()} queued={QUEUE.flatMap(j => j.type === 'equipped' ? [j.name] : [])}
      seasons={EXPANSIONS.map(e => ({ ...e, state: cfg.collections[e.key], now: effectiveStatus(cfg, e.key), ready: ready.get(e.key) ?? 0, image: paintedArt('season-' + e.key) ?? null }))} />
  </div>
}
