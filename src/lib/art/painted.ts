// Only bundled art keys can become image paths. Studio-created art retains its vector fallback.
import { RACES } from '../content/races.ts'
import { CLASSES } from '../content/classes.ts'
import { FLOORS } from '../content/world.ts'

/**
 * Ids of painted art added later (bosses, companions, items, achievements, world panoramas). Add an id here only
 * once public/art/crawl/<id>.webp exists; ContentArt then shows the painting in place of the vector glyph.
 * See ART_MANIFEST.md and docs/art-prompts.md.
 */
export const ADDED_PAINTED: readonly string[] = []

const paths = new Map([...RACES, ...CLASSES, ...FLOORS, ...ADDED_PAINTED.map(id => ({ id }))].map(({ id }) => [id, `/art/crawl/${id}.webp`]))

export function paintedArt(id: string) {
  return paths.get(id)
}

/**
 * Painted H.A.L.L. Monitor portrait. None is bundled yet, so H.A.L.L. appears as the expressive SVG
 * SystemFace everywhere. To use painted art, add the file (transparent WebP, at least 256 px square)
 * and set this to its public path, e.g. '/art/crawl/hall-monitor.webp'. No other change is needed.
 */
export const HALL_PORTRAIT: string | null = null
