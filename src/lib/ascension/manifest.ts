import { RACES } from '../content/races.ts'
import { appearanceArt } from '../art/painted.ts'
import type { AppearanceEntry, AppearanceVariant } from './evolution.ts'

/**
 * Start from the existing registered art, never a second portrait catalog.
 * Retired/upcoming status here concerns artwork, not seasonal race ownership.
 * New approved stage/theme entries may be registered in ADDITIONAL_APPEARANCES.
 */
export const ADDITIONAL_APPEARANCES: readonly AppearanceEntry[] = [
  { raceId: 'race-slime', variant: 'boy', stage: 'adventurer', path: '/art/crawl/race-slime-boy-adventurer.webp', availability: 'available' },
  { raceId: 'race-slime', variant: 'boy', stage: 'vanguard', path: '/art/crawl/race-slime-boy-vanguard.webp', availability: 'available' },
  { raceId: 'race-slime', variant: 'boy', stage: 'champion', path: '/art/crawl/race-slime-boy-champion.webp', availability: 'available' },
  { raceId: 'race-slime', variant: 'boy', stage: 'ascended', path: '/art/crawl/race-slime-boy-ascended.webp', availability: 'available' },
]

export function appearanceManifest(): AppearanceEntry[] {
  const result: AppearanceEntry[] = []
  for (const raceId of [...RACES.map(r => r.id), 'crawler-recruit']) {
    for (const variant of ['boy', 'girl'] as const satisfies readonly AppearanceVariant[]) {
      const path = appearanceArt(raceId, variant)
      if (path) result.push({ raceId, variant, stage: 'initiate', path, availability: 'available' })
    }
  }
  return [...result, ...ADDITIONAL_APPEARANCES]
}
