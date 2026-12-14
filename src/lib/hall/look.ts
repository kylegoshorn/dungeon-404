// Pure: which visual treatment a H.A.L.L. segment gets. No engine logic here.
import type { Segment } from './script.ts'

/** Visual treatment for a segment: a header label and one of a few distinct presentations. */
export function transmissionLook(seg: Pick<Segment, 'kind' | 'rarity' | 'tier'>): { style: 'level' | 'achievement' | 'legendary' | 'identity' | 'world' | 'standard'; label: string } {
  if (seg.kind === 'level') return { style: 'level', label: 'Level up · Clearance raised' }
  if (seg.kind === 'achievement') return { style: 'achievement', label: 'Achievement unlocked' }
  if (seg.kind === 'loot-legendary' || seg.rarity === 'legendary' || seg.rarity === 'mythic') return { style: 'legendary', label: 'Legendary loot detected' }
  if (seg.kind === 'race-chosen' || seg.kind === 'class-chosen') return { style: 'identity', label: 'Crawler registration' }
  if (seg.kind === 'floor' || seg.kind === 'boss' || seg.kind === 'keycard') return { style: 'world', label: 'Dungeon bulletin' }
  if (seg.kind === 'orientation') return { style: 'standard', label: 'Orientation broadcast' }
  return { style: 'standard', label: seg.tier === 'toast' ? 'H.A.L.L. Monitor' : 'Incoming transmission' }
}
