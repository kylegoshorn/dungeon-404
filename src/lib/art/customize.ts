// Portrait borders and crawler backgrounds every student can unlock by levelling up. Pure and client-safe.
//
// These are NOT collectibles. They are not rows in `content`, so they can never enter the loot pool, change a drop
// rate, produce a duplicate or cost salvage. The choice is stored in students.prefs next to the appearance choice.
// Collected frames and backdrops (loot) keep working exactly as before and are worn together with these.
import { AURAS, PLATFORMS } from './stage/effects.ts'
import { paintedArt } from './painted.ts'

export type Look = { key: string; name: string; level: number }
export type BorderLook = Look & { color: string }
export type SceneLook = Look & { image: string | null; /** The same place cut square, for cards and small previews. */ card?: string; position?: string }
/** A scene with its own painting. Until that is bundled (or with premium artwork off) it shows the approved world art. */
const own = (key: string, name: string, level: number, fallback: string, position?: string): SceneLook => {
  const image = paintedArt('scene-' + key)
  return { key, name, level, image: image ?? fallback, ...(image ? { card: paintedArt(`scene-${key}-square`) } : position ? { position } : {}) }
}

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
  own('server-room', 'Forgotten Server Room', 2, '/art/crawl/world-boot-sector.webp'),
  { key: 'code-caverns', name: 'Code Caverns', level: 4, image: '/art/crawl/world-code-caverns.webp' },
  own('glitch-city', 'Glitch City', 6, '/art/crawl/world-nexus-heights.webp'),
  own('dragons-vault', 'Dragon’s Vault', 8, '/art/crawl/floor-9.webp', 'center 62%'),
  { key: 'the-void', name: 'The Void', level: 10, image: null },
]
export const LOOKS = { border: BORDERS, scene: SCENES, aura: AURAS, platform: PLATFORMS } as const
export type LookKind = keyof typeof LOOKS
export const LOOK_PREF: Record<LookKind, string> = { border: 'portraitBorder', scene: 'crawlerScene', aura: 'crawlerAura', platform: 'crawlerPlatform' }
const saved = (prefs: unknown, kind: LookKind) => (prefs as Record<string, unknown> | null | undefined)?.[LOOK_PREF[kind]]
/** The saved choice, or the default. An unknown value (a later version, a typo) is treated as the default. */
export const borderOf = (prefs: unknown): BorderLook => BORDERS.find(b => b.key === saved(prefs, 'border')) ?? BORDERS[0]
export const sceneOf = (prefs: unknown): SceneLook => SCENES.find(b => b.key === saved(prefs, 'scene')) ?? SCENES[0]

/** Aura and platform are optional extras: 'none' unless the switch is on and the student chose one. */
export const effectOf = (prefs: unknown, kind: 'aura' | 'platform', on: boolean) => (on ? LOOKS[kind].find(l => l.key === saved(prefs, kind)) : undefined) ?? LOOKS[kind][0]

/** What is painted behind the character inside a portrait: a chosen background, or null for the collected backdrop. */
export type Backdrop = { key: string; image: string | null; align?: string }
export const BACKDROP_PREF = 'portraitBackdrop'
/** The background and a collected backdrop share one place, so the one chosen last is worn (`portraitBackdrop`). Crawlers
 *  from before this rule: a chosen background shows; "Current world" was the untouched default, so theirs stays as it was. */
export function backdropOf(prefs: unknown, worldImage: string | null | undefined): Backdrop | null {
  const scene = sceneOf(prefs), last = (prefs as Record<string, unknown> | null | undefined)?.[BACKDROP_PREF]
  if (last === 'item' || (last !== 'scene' && scene.key === 'world')) return null
  return backdropFor(scene.key, worldImage)
}
export function backdropFor(key: string, worldImage: string | null | undefined): Backdrop | null {
  const scene = SCENES.find(s => s.key === key) ?? SCENES[0]
  const image = scene.card ?? scene.image ?? (scene.key === 'world' ? worldImage ?? null : null)
  return image || scene.key === 'the-void' ? { key: scene.key, image, align: scene.position ? 'xMidYMax' : 'xMidYMid' } : null
}
export const looksAfter = (level: number) => [
  ...BORDERS.map(b => ({ label: `Border: ${b.name}`, at: b.level })), ...SCENES.map(b => ({ label: `Background: ${b.name}`, at: b.level })),
].filter(l => l.at > level)
