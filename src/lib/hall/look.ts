// Pure: which visual treatment a H.A.L.L. segment gets. No engine logic here.
import type { Segment } from './script.ts'

/** Visual treatment for a segment: a header label and one of a few distinct presentations. */
export function transmissionLook(seg: Pick<Segment, 'kind' | 'rarity' | 'tier'>): { style: 'level' | 'achievement' | 'legendary' | 'identity' | 'world' | 'standard' | 'bell-on-time' | 'bell-late' | 'bell-excused'; label: string } {
  if (seg.kind === 'level') return { style: 'level', label: 'Level up · Clearance raised' }
  if (seg.kind === 'achievement') return { style: 'achievement', label: 'Achievement unlocked' }
  if (seg.kind === 'loot-legendary' || seg.rarity === 'legendary' || seg.rarity === 'mythic') return { style: 'legendary', label: 'Legendary loot detected' }
  if (seg.kind === 'race-chosen' || seg.kind === 'class-chosen') return { style: 'identity', label: 'Crawler registration' }
  if (seg.kind === 'floor' || (seg.kind === 'boss' || seg.kind === 'boss-introduction') || seg.kind === 'keycard') return { style: 'world', label: 'Dungeon bulletin' }
  if (seg.kind === 'bell-on-time') return { style: 'bell-on-time', label: 'Bell Work · On time' }
  if (seg.kind === 'bell-late') return { style: 'bell-late', label: 'Bell Work · Late, saved' }
  if (seg.kind === 'bell-excused') return { style: 'bell-excused', label: 'Bell Work · Excused' }
  if (seg.kind === 'orientation') return { style: 'standard', label: 'Orientation broadcast' }
  return { style: 'standard', label: seg.tier === 'toast' ? 'H.A.L.L. Monitor' : 'Incoming transmission' }
}

export const HALL_MOODS = ['neutral', 'amused', 'excited', 'disappointed', 'suspicious', 'shocked', 'malfunctioning', 'dramatic'] as const
export type HallMood = (typeof HALL_MOODS)[number]

/** Older stored expressions (announcements.expression) mapped onto the eight mascot moods. */
const FROM_EXPRESSION: Record<string, HallMood> = {
  smug: 'amused', excited: 'excited', proud: 'excited', confused: 'suspicious', suspicious: 'suspicious',
  alarmed: 'shocked', shocked: 'shocked', glitch: 'malfunctioning', sleepy: 'disappointed', sad: 'disappointed',
  neutral: 'neutral', dramatic: 'dramatic', amused: 'amused', disappointed: 'disappointed', malfunctioning: 'malfunctioning',
}

/**
 * H.A.L.L.'s face for a moment in a segment. Suspense reads as suspicious, a legendary pull is shocked until the
 * reveal, boss fights, new worlds and orientation get dramatic announcement mode, and a "signal glitch" shows
 * the malfunction face. Otherwise the stored expression decides.
 */
export function hallMood(seg: Pick<Segment, 'kind' | 'expression' | 'rarity' | 'suspense'> | null, st: { revealed?: boolean; glitch?: boolean } = {}): HallMood {
  if (!seg) return 'neutral'
  if (st.glitch) return 'malfunctioning'
  if (seg.kind === 'achievement') return st.revealed ? 'excited' : 'suspicious'
  if (seg.kind === 'loot-legendary') return st.revealed ? 'excited' : 'shocked'
  if (seg.kind === 'orientation' || (seg.kind === 'boss' || seg.kind === 'boss-introduction') || seg.kind === 'floor' || seg.kind === 'season') return 'dramatic'
  if (seg.kind === 'level' || seg.kind === 'race-chosen' || seg.kind === 'class-chosen' || seg.kind === 'keycard') return 'excited'
  if (seg.kind === 'greeting' || seg.kind === 'xp' || seg.kind === 'equip') return 'amused'
  return FROM_EXPRESSION[seg.expression] ?? 'neutral'
}
