// Portrait borders and crawler backgrounds every student can unlock by levelling up. Pure and client-safe.
//
// These are NOT collectibles. They are not rows in `content`, so they can never enter the loot pool, change a drop
// rate, produce a duplicate or cost salvage. The choice is stored in students.prefs next to the appearance choice.
// Collected frames and backdrops (loot) keep working exactly as before and are worn together with these.
export type Look = { key: string; name: string; level: number }
export type BorderLook = Look & { color: string }
export type SceneLook = Look & { image: string | null; position?: string }

export const BORDERS: readonly BorderLook[] = [
  { key: 'standard', name: 'Standard', level: 1, color: '#7d7692' },
  { key: 'cyber-cyan', name: 'Cyber Cyan', level: 2, color: '#22e6ff' },
  { key: 'toxic-emerald', name: 'Toxic Emerald', level: 4, color: '#2bff88' },
  { key: 'solar-gold', name: 'Solar Gold', level: 6, color: '#ffc933' },
  { key: 'void-purple', name: 'Void Purple', level: 8, color: '#a45bff' },
  { key: 'inferno', name: 'Inferno', level: 10, color: '#ff5a2a' },
]
/** Existing painted world art. The Void uses a drawn starfield (see .scene-void). */
export const SCENES: readonly SceneLook[] = [
  { key: 'world', name: 'Current world', level: 1, image: null },
  { key: 'server-room', name: 'Forgotten Server Room', level: 2, image: '/art/crawl/world-boot-sector.webp' },
  { key: 'code-caverns', name: 'Code Caverns', level: 4, image: '/art/crawl/world-code-caverns.webp' },
  { key: 'glitch-city', name: 'Glitch City', level: 6, image: '/art/crawl/world-nexus-heights.webp' },
  { key: 'dragons-vault', name: 'Dragon’s Vault', level: 8, image: '/art/crawl/floor-9.webp', position: 'center 62%' },
  { key: 'the-void', name: 'The Void', level: 10, image: null },
]
export const LOOKS = { border: BORDERS, scene: SCENES } as const
export type LookKind = keyof typeof LOOKS
export const LOOK_PREF: Record<LookKind, string> = { border: 'portraitBorder', scene: 'crawlerScene' }
const saved = (prefs: unknown, kind: LookKind) => (prefs as Record<string, unknown> | null | undefined)?.[LOOK_PREF[kind]]
/** The saved choice, or the default. An unknown value (a later version, a typo) is treated as the default. */
export const borderOf = (prefs: unknown): BorderLook => BORDERS.find(b => b.key === saved(prefs, 'border')) ?? BORDERS[0]
export const sceneOf = (prefs: unknown): SceneLook => SCENES.find(b => b.key === saved(prefs, 'scene')) ?? SCENES[0]
export const looksAfter = (level: number) => [
  ...BORDERS.map(b => ({ label: `Border: ${b.name}`, at: b.level })), ...SCENES.map(b => ({ label: `Background: ${b.name}`, at: b.level })),
].filter(l => l.at > level)
