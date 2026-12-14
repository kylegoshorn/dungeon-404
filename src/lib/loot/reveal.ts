// How each rarity is revealed (Sprint 7). One table so the presentation stays consistent and testable.
// Fairness rules: the box's contents are already decided by the server before any of this plays; suspense is short,
// always skippable, removed by reduced motion, and never shows "near misses", spinning reels or other rarities.
import { MORE_QUIPS } from '../hall/lines.ts'

export type RevealRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic'
export type RevealPlan = {
  /** Extra pause before the item appears ("signal detected"), in ms. 0 = none. Skippable; 0 under reduced motion. */
  signalMs: number
  signalText: string
  sfx: 'reveal' | 'chime' | 'fanfare' | 'legendary'
  /** H.A.L.L. mood during the signal and after the reveal. */
  moodBefore: 'neutral' | 'suspicious' | 'shocked'
  moodAfter: 'amused' | 'excited'
  confetti: number
  /** Presentation tier: rays, foil and sparkles grow with rarity. */
  fx: { beam: boolean; flare: boolean; sparkles: boolean; rays: boolean; foil: boolean }
  lines: readonly string[]
}

const fx = (beam: boolean, flare: boolean, sparkles: boolean, rays: boolean, foil: boolean) => ({ beam, flare, sparkles, rays, foil })

export const REVEAL: Record<RevealRarity, RevealPlan> = {
  common: { signalMs: 0, signalText: '', sfx: 'reveal', moodBefore: 'neutral', moodAfter: 'amused', confetti: 0, fx: fx(true, false, false, false, false), lines: MORE_QUIPS.loot },
  uncommon: { signalMs: 0, signalText: '', sfx: 'reveal', moodBefore: 'neutral', moodAfter: 'amused', confetti: 0, fx: fx(true, false, false, false, false), lines: MORE_QUIPS['loot-uncommon'] },
  rare: { signalMs: 0, signalText: '', sfx: 'chime', moodBefore: 'neutral', moodAfter: 'excited', confetti: 0, fx: fx(true, true, false, false, false), lines: MORE_QUIPS['loot-rare'] },
  epic: { signalMs: 550, signalText: 'Epic signal detected', sfx: 'fanfare', moodBefore: 'suspicious', moodAfter: 'excited', confetti: 50, fx: fx(true, true, true, false, false), lines: MORE_QUIPS['loot-epic'] },
  legendary: { signalMs: 950, signalText: 'Legendary signal detected', sfx: 'legendary', moodBefore: 'shocked', moodAfter: 'excited', confetti: 110, fx: fx(true, true, true, true, true), lines: MORE_QUIPS['loot-legendary'] },
  mythic: { signalMs: 950, signalText: 'Mythic signal detected. This should not be possible.', sfx: 'legendary', moodBefore: 'shocked', moodAfter: 'excited', confetti: 140, fx: fx(true, true, true, true, true), lines: MORE_QUIPS['loot-legendary'] },
}

export function revealPlan(rarity: string): RevealPlan {
  return REVEAL[(rarity in REVEAL ? rarity : 'common') as RevealRarity]
}

/** Deterministic line choice for an item, so a re-render never swaps the caption mid-read. */
export function revealLine(rarity: string, itemId: string) {
  const lines = revealPlan(rarity).lines
  let h = 0
  for (const ch of itemId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return lines.length ? lines[h % lines.length] : ''
}
