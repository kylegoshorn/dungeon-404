// Which file to load for a painting. Full pictures (768 px or more) are for the one or two characters on a page; grids,
// cards and badges load the 384 px copy in /art/crawl/t/, so a page never decodes dozens of full-size portraits.
import { THUMBS } from './thumbs.ts'
const known = new Set(THUMBS)
/** Above this many CSS pixels a 384 px copy would look soft on an iPad's double-density screen. */
export const THUMB_UP_TO = 200
export function sized(path: string, cssPixels: number): string
export function sized(path: string | undefined, cssPixels: number): string | undefined
export function sized(path: string | undefined, cssPixels: number) {
  // Paintings made for one character always come with a small copy (scripts/premium/equip-import.py).
  if (path && cssPixels <= THUMB_UP_TO && /^\/art\/equipped\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(path)) return path.replace(/\/([^/]+)$/, '/t/$1')
  const id = path?.match(/^\/art\/crawl\/([a-z0-9-]+)\.webp$/)?.[1]
  return id && cssPixels <= THUMB_UP_TO && known.has(id) ? `/art/crawl/t/${id}.webp` : path
}
