// Only bundled art keys can become image paths. Studio-created art retains its vector fallback.
import { RACES } from '../content/races.ts'
import { CLASSES } from '../content/classes.ts'
import { FLOORS } from '../content/world.ts'
import { isAppearance } from './appearance.ts'
import { premiumArtwork } from '../premium/flags.ts'
import { PREMIUM_PAINTED } from './premium-painted.ts'

/**
 * Ids of painted art added later (bosses, companions, items, achievements, world panoramas). Add an id here only
 * once public/art/crawl/<id>.webp exists; ContentArt then shows the painting in place of the vector glyph.
 * See ART_MANIFEST.md and docs/art-prompts.md.
 */
export const ADDED_PAINTED: readonly string[] = [
  'world-boot-sector', 'world-code-caverns', 'world-nexus-heights',
  'boss-conditional-committee', 'boss-buffering-beast', 'boss-final-compiler',
  'comp-sir-sleeps-a-lot', 'comp-emotionally-stable-capybara', 'comp-wizard-duck',
  'comp-outdated-robot', 'comp-cool-slime', 'comp-tiny-ufo',
  'item-helmet-of-selective-hearing',
  'item-traffic-cone-of-authority',
  'item-propeller-cap-of-lift',
  'item-wizard-hat-of-questionable-origin',
  'item-backpack-of-questionable-organization',
  'item-bow-tie-of-presentation-day',
  'item-cape-of-unnecessary-flourish',
  'item-necklace-of-the-semicolon',
  'item-duct-tape-of-questionable-engineering',
  'item-calculator-of-emotional-support',
  'item-floppy-disk-of-ancient-saves',
  'item-rubber-duck-of-infinite-wisdom',
]

const paths = new Map([...RACES, ...CLASSES, ...FLOORS, ...ADDED_PAINTED.map(id => ({ id }))].map(({ id }) => [id, `/art/crawl/${id}.webp`]))

/** Paintings added by the premium collection sprint. NEXT_PUBLIC_PREMIUM_ARTWORK=off returns to the art before it. */
const premium = new Set(PREMIUM_PAINTED)

export function paintedArt(id: string) {
  return paths.get(id) ?? (premium.has(id) && premiumArtwork() ? `/art/crawl/${id}.webp` : undefined)
}
/** Equipment as worn. A few items have a second painting made to be worn (seen from the front); the rest use their own. */
export const wornArt = (id: string) => premium.has('worn-' + id) && premiumArtwork() ? `/art/crawl/worn-${id}.webp` : paintedArt(id)
export const frameArtPath = (id: string) => /^frame-|^season-.*frame/.test(id) ? paintedArt(id) : undefined
export const backgroundArtPath = (id: string) => id.startsWith('bg-') ? paintedArt(id) : undefined

/**
 * Appearance-specific premium portraits (ChatGPT Work). Add an id here only once
 * public/art/crawl/<id>.webp exists. Ids are `race-<art>-boy` / `race-<art>-girl` (60 race portraits)
 * and `crawler-recruit-boy` / `crawler-recruit-girl` (no race yet). Classes are separate emblems layered
 * on top, so race × class × appearance combinations are never painted individually.
 */
export const APPEARANCE_PAINTED: readonly string[] = [
  'race-human-boy',
  'race-human-girl',
  'race-robot-boy',
  'race-robot-girl',
  'race-slime-boy',
  'race-slime-girl',
  'race-goosefolk-boy',
  'race-goosefolk-girl',
  'race-catfolk-boy',
  'race-catfolk-girl',
  'race-skeleton-boy',
  'race-skeleton-girl',
  'race-goblin-boy',
  'race-goblin-girl',
  'race-raccoonfolk-boy',
  'race-raccoonfolk-girl',
  'race-alien-boy',
  'race-alien-girl',
  'race-sentient-potato-boy',
  'race-sentient-potato-girl',
  'race-capybara-boy',
  'race-capybara-girl',
  'race-duckfolk-boy',
  'race-duckfolk-girl',
  'race-mushroomfolk-boy',
  'race-mushroomfolk-girl',
  'race-lizardfolk-boy',
  'race-lizardfolk-girl',
  'race-frogfolk-boy',
  'race-frogfolk-girl',
  'race-rock-golem-boy',
  'race-rock-golem-girl',
  'race-land-shark-boy',
  'race-land-shark-girl',
  'race-tiny-dinosaur-boy',
  'race-tiny-dinosaur-girl',
  'race-penguinfolk-boy',
  'race-penguinfolk-girl',
  'race-ghost-boy',
  'race-ghost-girl',
  'race-octopusfolk-boy',
  'race-octopusfolk-girl',
  'race-snailfolk-boy',
  'race-snailfolk-girl',
  'race-sentient-cardboard-box-boy',
  'race-sentient-cardboard-box-girl',
  'race-living-toast-boy',
  'race-living-toast-girl',
  'race-animated-sock-boy',
  'race-animated-sock-girl',
  'race-crabfolk-boy',
  'race-crabfolk-girl',
  'race-miniature-dragon-boy',
  'race-miniature-dragon-girl',
  'race-cosmic-blob-boy',
  'race-cosmic-blob-girl',
  'race-enchanted-teddy-bear-boy',
  'race-enchanted-teddy-bear-girl',
  'race-sentient-trash-can-boy',
  'race-sentient-trash-can-girl',
  'crawler-recruit-boy',
  'crawler-recruit-girl',
]
const appearancePaths = new Set(APPEARANCE_PAINTED)
const SAFE_ART = /^[a-z0-9-]{1,60}$/

/** Painted art for one appearance, if it has been added. */
export function appearanceArt(baseId: string, appearance: unknown) {
  if (!isAppearance(appearance) || !SAFE_ART.test(baseId)) return undefined
  const id = `${baseId}-${appearance}`
  return appearancePaths.has(id) ? `/art/crawl/${id}.webp` : undefined
}

/**
 * The painted portrait for a crawler, in order: appearance-specific race art, the existing shared race
 * art, appearance-specific recruit art (no race yet). Undefined means draw the vector portrait: the race
 * vector, or the appearance's recruit vector when no race is chosen. With no appearance chosen and no
 * race, this is the existing Standard-Issue Human portrait, exactly as before.
 */
export function crawlerPortraitPath(raceArt: string | null | undefined, appearance: unknown) {
  if (raceArt) return appearanceArt('race-' + raceArt, appearance) ?? paintedArt('race-' + raceArt)
  if (isAppearance(appearance)) return appearanceArt('crawler-recruit', appearance)
  return paintedArt('race-human')
}

/**
 * Painted H.A.L.L. Monitor portrait. None is bundled yet, so H.A.L.L. appears as the expressive SVG
 * SystemFace everywhere. To use painted art, add the file (transparent WebP, at least 256 px square)
 * and set this to its public path, e.g. '/art/crawl/hall-monitor.webp'. No other change is needed.
 */
export const HALL_PORTRAIT: string | null = null
