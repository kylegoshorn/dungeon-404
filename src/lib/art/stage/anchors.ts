// Where the body parts are on each painted portrait, as percentages of the portrait image (0–100 from the top left).
// `base` and `bust` place the character on its stage. The rest is measurement for ordering equipped paintings
// (docs/premium-collections/equipped-pilot/); it is never used to stick an inventory picture onto a character.
//
//   head  the line a hat rests on: x, y = the middle of that line, w = how wide the head is there, tilt in degrees
//   face  the eyes: x, y = the middle between them, w = the width glasses should have
//   neck  where a bow tie, scarf or necklace starts
//   back  the middle of the shoulders, for capes, wings and bags (drawn behind the character)
//   base  the ground under the character
//
// `null` is a decision, not a gap: that character cannot reasonably wear that kind of equipment (a crab has no place for
// a hat between its eye stalks), so no equipped painting is ordered and the badge stays.
export type Anchor = { x: number; y: number; w: number; tilt?: number }
export type PortraitAnchors = { head: Anchor | null; face: Anchor | null; neck: Anchor | null; back: Anchor | null; base: { x: number; y: number }; /** Shoulders-up art, cropped by the bottom edge. */ bust?: true }
type T = [number, number, number, number?] | null
const a = (t: T): Anchor | null => t && { x: t[0], y: t[1], w: t[2], ...(t[3] ? { tilt: t[3] } : {}) }
const body = (head: T, face: T, neck: T, back: T, baseX = 50): PortraitAnchors => ({ head: a(head), face: a(face), neck: a(neck), back: a(back), base: { x: baseX, y: 94 } })
const bust = (head: T, neck: T = [52, 71, 20], back: T = [50, 62, 66]): PortraitAnchors => ({ head: a(head), face: null, neck: a(neck), back: a(back), base: { x: 50, y: 100 }, bust: true })

/** Full-body portraits (boy and girl art share a pose; EXCEPTIONS lists where they differ). */
const BODY: Record<string, PortraitAnchors> = {
  'race-alien': body([48.5, 14, 17, 6], [50.5, 18, 15, 6], [52, 28, 8], [50, 32, 20], 48),
  'race-animated-sock': body([38, 14, 33, -16], [50, 30, 18, -10], null, [48, 44, 34]),
  'race-capybara': body([47, 16, 26, 3], null, [49, 36, 20], [50, 42, 42]),
  'race-catfolk': body([57, 14, 19, 3], [58.5, 20, 14, 4], [58, 29, 9], [59, 33, 20], 56),
  'race-cosmic-blob': body(null, [56, 28, 20, -6], null, [52, 44, 40]),
  'race-crabfolk': body(null, null, null, null),
  'race-duckfolk': body([42, 17, 24, -6], null, [45, 36, 14], [46, 42, 40], 45),
  'race-enchanted-teddy-bear': body([50, 15, 27, 4], [54, 28, 24, 4], [52, 43, 22], [52, 47, 44]),
  'race-frogfolk': body([52, 14, 19, 4], null, [54, 32, 14], [50, 40, 30]),
  'race-ghost': body([49, 14, 19, 4], [49.5, 22, 14, 4], [50, 33, 9], [50, 38, 20]),
  'race-goblin': body([52.5, 14.5, 21, 5], [53.5, 21.5, 16, 5], [51, 32, 12], [51, 40, 28], 52),
  'race-goosefolk': body([49.5, 13, 15, 5], null, [52, 34, 9], [50, 40, 22]),
  'race-human': body([52.5, 14, 17, 6], [54, 18.5, 13, 5], [53, 26.5, 8], [51, 30, 20]),
  'race-land-shark': body([54, 12, 22, 6], [55, 16.5, 20, 6], [56, 30, 20], [47, 36, 38], 50),
  'race-living-toast': body([43, 15, 40, -3], [46, 33, 28, 0], null, [44, 46, 60]),
  'race-lizardfolk': body([57, 13, 14, 8], null, [55, 25, 8], [52, 32, 18], 52),
  'race-miniature-dragon': body([66, 12.5, 16, 4], null, [72, 35, 14], null, 48),
  'race-mushroomfolk': body([48, 10, 24, 4], [56, 35, 13, 3], [52, 46, 15], [50, 50, 32]),
  'race-octopusfolk': body([37, 11.5, 29, -8], [47, 22.5, 19, 3], [52, 34, 12], [50, 38, 26]),
  'race-penguinfolk': body([46.5, 13.5, 25, 2], [49, 22, 20, 4], [50, 34, 14], [48, 40, 36], 48),
  'race-raccoonfolk': body([53, 13.5, 20, 5], [55, 22, 18, 4], [52, 33, 16], [50, 40, 28], 48),
  'race-robot': body([50, 12, 19, 3], [52.5, 19.5, 14, 3], [50, 28.5, 10], [49, 32, 20]),
  'race-rock-golem': body([57, 11.5, 19, 4], [59, 14, 13, 5], [58, 24, 14], [50, 24, 46], 48),
  'race-sentient-cardboard-box': body(null, [56, 38, 26, -3], null, [48, 48, 62]),
  'race-sentient-potato': body([51, 17.5, 28, -3], [57, 31, 20, -2], null, [50, 46, 46]),
  'race-sentient-trash-can': body([50, 12.5, 30, 10], [54.5, 39, 22, 3], null, [50, 46, 40]),
  'race-skeleton': body([52, 13, 18, 6], [53.5, 18, 13, 6], [53, 30, 9], [51, 33, 20]),
  'race-slime': body([51, 17, 36, -4], [57, 27, 18, 4], null, [52, 46, 40]),
  'race-snailfolk': body(null, null, [74, 43, 13], null),
  'race-tiny-dinosaur': body([40, 11, 20, 2], null, [43, 38, 12], [44, 46, 24]),
  'crawler-recruit': body([51, 16, 18, 5], [53, 19.5, 11, 5], [51, 26, 8], [49, 29, 20]),
}
/** Shared shoulders-up portraits, used until a crawler picks an appearance. Glasses stay a badge on these. */
const BUST: Record<string, PortraitAnchors> = {
  'race-alien': bust([51, 21, 42, 2]), 'race-animated-sock': bust([42, 13, 42, -4], null), 'race-capybara': bust([45, 21, 44, 4]),
  'race-catfolk': bust([54, 20, 34, 2]), 'race-cosmic-blob': bust(null, null), 'race-crabfolk': bust(null, null),
  'race-duckfolk': bust([43, 17, 42, -4]), 'race-enchanted-teddy-bear': bust([50, 15, 36]), 'race-frogfolk': bust([55, 18, 34, -4]),
  'race-ghost': bust([52, 17, 44, 2]), 'race-goblin': bust([51, 18, 46, 2]), 'race-goosefolk': bust([51, 14, 36, 3]),
  'race-human': bust([57, 21, 46, 5]), 'race-land-shark': bust([53, 17, 44, 2]), 'race-living-toast': bust([51, 13, 60, 1], null),
  'race-lizardfolk': bust([52, 17, 40, 3]), 'race-miniature-dragon': bust([59, 17, 26, 3]), 'race-mushroomfolk': bust([48, 8, 44, 4], null),
  'race-octopusfolk': bust([48, 19, 50, 2], null), 'race-penguinfolk': bust([51, 19, 48, 2]), 'race-raccoonfolk': bust([50, 19, 42, 3]),
  'race-robot': bust([57, 19, 48, 2]), 'race-rock-golem': bust([52, 16, 46, 2]), 'race-sentient-cardboard-box': bust([64, 19, 50, -2]),
  'race-sentient-potato': bust([50, 30, 42]), 'race-sentient-trash-can': bust([50, 15, 58, 4], null), 'race-skeleton': bust([49, 24, 50, 2]),
  'race-slime': bust([57, 18, 44, 4], null), 'race-snailfolk': bust(null, [72, 70, 18]), 'race-tiny-dinosaur': bust([53, 18, 40, 4]),
}
const EXCEPTIONS: Record<string, PortraitAnchors> = {}
const EVOLUTION = /^(race-[a-z-]+?)-(boy|girl)-(initiate|adventurer|vanguard|champion|ascended)$/

/** Every painted portrait file, by the id in its file name. Unknown art (Studio races, future art) has no anchors: badges. */
export function anchorsFor(portraitId: string): PortraitAnchors | null {
  const own = Object.hasOwn(EXCEPTIONS, portraitId) ? EXCEPTIONS[portraitId] : undefined
  if (own) return own
  const stage = EVOLUTION.exec(portraitId)
  const base = stage ? stage[1] : portraitId.replace(/-(boy|girl)$/, '')
  const table = stage || /-(boy|girl)$/.test(portraitId) ? BODY : BUST
  return Object.hasOwn(table, base) ? table[base] : null
}
export const portraitId = (path: string | null | undefined) => path?.match(/^\/art\/crawl\/(?:t\/)?([a-z0-9-]+)\.webp$/)?.[1] ?? null
