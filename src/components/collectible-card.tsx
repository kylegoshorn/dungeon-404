// Collectible achievement card (Sprint 7). A trading-card layout: category and rarity on top, a rarity-lit art
// window, the name, and earned/locked status. Rarity is written as text as well as shown by colour.
// Legendary and mythic cards get a holographic foil sweep (off under reduced motion). Styles: collectible-card.css.
import './collectible-card.css'
import { ContentArt, type ContentLike } from '@/components/art'
import { RARITY, type Rarity } from '@/lib/art/kit'

export function AchievementCard({ item, earned, earnedAt, size = 'md' }: { item: ContentLike & { rarity?: string | null; data?: Record<string, unknown> }; earned: boolean; earnedAt?: string | null; size?: 'md' | 'lg' }) {
  const rarity = ((item.rarity ?? 'common') in RARITY ? item.rarity ?? 'common' : 'common') as Rarity
  const r = RARITY[rarity]
  const category = String(item.data?.category ?? 'Achievement')
  return (
    <span className={`ach-card ach-${size} r-${rarity} ${earned ? 'is-earned' : 'is-locked'}`} style={{ ['--rc' as string]: r.color, ['--rg' as string]: r.glow }}>
      <span className="ach-top"><span>{category}</span><span className="ach-rar">{r.label}</span></span>
      <span className="ach-art"><ContentArt item={item} size={size === 'lg' ? 132 : 84} silhouette={!earned} />{!earned && <span className="ach-lock" aria-hidden="true">LOCKED</span>}</span>
      <span className="ach-name">{earned ? item.name : '???'}</span>
      <span className="ach-foot">{earned ? (earnedAt ? `Earned ${new Date(earnedAt).toLocaleDateString()}` : 'Earned') : 'Not yet earned'}</span>
    </span>
  )
}
