// Independent switches for the optional premium presentation. Pure and client-safe.
//
// Where a switch lives:
//   • fitted, loot, gallery, auras, platforms: `settings.config.premium` (Teacher > Collections, administrators). They take
//     effect on the next page load and need no deployment and no migration.
//   • seasonal collections: `settings.config.collections` (see lib/collections/seasonal.ts).
//   • painted catalog artwork: the build setting NEXT_PUBLIC_PREMIUM_ARTWORK=off returns every repainted item to the
//     vector art of the approved classroom checkpoint.
//   • everything at once: the build setting NEXT_PUBLIC_PREMIUM=off. The approved classroom look is what remains.
export const PREMIUM_KEYS = ['fitted', 'loot', 'gallery', 'auras', 'platforms'] as const
export type PremiumKey = (typeof PREMIUM_KEYS)[number]
export type PremiumFlags = Record<PremiumKey, boolean>

/** Auras and platforms are optional extras, so they start off until an administrator turns them on. */
export const DEFAULT_PREMIUM: PremiumFlags = { fitted: true, loot: true, gallery: true, auras: false, platforms: false }
export const PREMIUM_OFF: PremiumFlags = { fitted: false, loot: false, gallery: false, auras: false, platforms: false }
export const PREMIUM_LABEL: Record<PremiumKey, { name: string; help: string }> = {
  fitted: { name: 'Character scene', help: 'The character with its gear, familiar, frame and backdrop in one scene. Gear without a painting made for that character is a small badge. Off: the approved portrait.' },
  loot: { name: 'Premium loot visuals', help: 'Painted chests and a richer reveal. Rewards and odds are the same either way.' },
  gallery: { name: 'Collection gallery', help: 'The collection page with progress and previews. Off: Inventory and Codex only.' },
  auras: { name: 'Character auras', help: 'Optional glow behind the character. Unlocks by level.' },
  platforms: { name: 'Character platforms', help: 'Optional stage under the character. Unlocks by level.' },
}

/** `process.env.NEXT_PUBLIC_*` is written out in full so the build can put the value into browser code. */
export const premiumEnabled = () => process.env.NEXT_PUBLIC_PREMIUM !== 'off'
export const premiumArtwork = () => premiumEnabled() && process.env.NEXT_PUBLIC_PREMIUM_ARTWORK !== 'off'

export function normalizePremium(raw: unknown): PremiumFlags {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return Object.fromEntries(PREMIUM_KEYS.map(k => [k, typeof r[k] === 'boolean' ? r[k] : DEFAULT_PREMIUM[k]])) as PremiumFlags
}
/** What is really on for this request: the saved switches, unless the whole premium presentation is off. */
export const premiumFlags = (cfg: { premium: PremiumFlags }): PremiumFlags => premiumEnabled() ? cfg.premium : PREMIUM_OFF
