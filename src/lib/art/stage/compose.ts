// The one place that decides what a character composition looks like: which layers exist, in which order, and where.
// Pure and client-safe, so tests check it without a browser. components/character-stage.tsx only draws the result.
import { anchorsFor, type Anchor, type PortraitAnchors } from './anchors.ts'
import { fitFor } from './fits.ts'

export type StageItem = { id: string; name: string; slot?: string | null }
export type StageInput = {
  /** File id of the portrait, for example `race-robot-boy`. null: the vector portrait is drawn, with badges. */
  portrait: string | null
  headwear?: StageItem | null; accessory?: StageItem | null; tool?: StageItem | null; artifact?: StageItem | null; companion?: StageItem | null
  /** Painted art for an item id, or undefined when it has none (then: badge). */
  art: (id: string) => string | undefined
  fitted: boolean
  /** 'card': a framed square with room above the head. 'hero': the open stage on My Crawler, nothing is clipped. */
  layout?: 'card' | 'hero'
  /** Standing on a platform: a card lifts the character so the platform fits underneath. */
  raised?: boolean
}
/** Back to front. Every layer of the composition has exactly one place in this list. */
export const LAYERS = ['background', 'aura', 'platform', 'back', 'portrait', 'neck', 'face', 'head', 'beside', 'companion', 'frame', 'foreground', 'badges'] as const
export type LayerName = (typeof LAYERS)[number]
export const zOf = (l: LayerName) => LAYERS.indexOf(l)
/** left, top and width are percentages of the stage; x, y (percent of the picture) is the point placed there. */
export type Placed = { layer: LayerName; slot: string; item: StageItem; src: string; left: number; top: number; width: number; x: number; y: number; rotate: number; /** Percent of the picture hidden at its bottom edge. */ cut?: number }
export type Composition = { portrait: { left: number; top: number; width: number }; base: { x: number; y: number }; placed: Placed[]; badges: { slot: 'headwear' | 'accessory'; item: StageItem }[]; anchors: PortraitAnchors | null }

const round = (n: number) => Math.round(n * 100) / 100
/** Part of the card that a painted frame covers at the top. */
const HEADROOM = 6
/** The character is a little smaller inside a card so a tall hat fits under the frame, and never moves when equipment changes. */
export function portraitBox(anchors: PortraitAnchors | null, layout: 'card' | 'hero', raised = false) {
  if (layout === 'hero') return { left: 0, top: 0, width: 100 }
  if (raised && !anchors?.bust) return { left: 15, top: 18, width: 70 }
  const width = anchors?.bust ? 74 : 80
  return { left: (100 - width) / 2, top: anchors?.bust ? 100 - width : round(93 - width * 0.94), width }
}
/** On the open stage the companion's speech sits at the right, so the tool floats higher there. */
const HERO_TOOL = { left: 86, top: 24 }
const BESIDE = { tool: { left: 84, top: 44, width: 19 }, artifact: { left: 16, top: 44, width: 19 } } as const

export function compose(input: StageInput): Composition {
  const layout = input.layout ?? 'card', anchors = input.portrait ? anchorsFor(input.portrait) : null
  const box = portraitBox(anchors, layout, input.raised), placed: Placed[] = [], badges: Composition['badges'] = []
  const at = (n: number, o: number) => round(o + n * box.width / 100)
  for (const slot of ['headwear', 'accessory'] as const) {
    const item = input[slot]
    if (!item) continue
    const src = input.art(item.id), fit = fitFor(item)
    const spot: Anchor | null = input.fitted && src && fit && fit.at !== 'beside' ? anchors?.[fit.at] ?? null : null
    if (!spot || !fit || !src) { badges.push({ slot, item }); continue }
    const top = at(spot.y, box.top), full = spot.w * box.width / fit.span
    // Pictures are square, so (y - top) percent of the width is how far a hat rises. It shrinks rather than being cut off.
    const width = layout === 'card' && fit.at === 'head' ? Math.min(full, (top - HEADROOM) * 100 / (fit.y - fit.top))
      // Capes and wings frame the character; on a very broad one they stop short of filling the whole card.
      : fit.at === 'back' ? Math.min(full, box.width * (anchors?.bust ? 1.5 : 0.95)) : full
    // Behind a shoulders-up portrait nothing may hang out below the cropped edge.
    const below = fit.at === 'back' && anchors?.bust ? top + (100 - fit.y) * width / 100 - box.top - box.width : 0
    placed.push({ layer: fit.at as LayerName, slot, item, src, left: at(spot.x, box.left), top, width: round(width), x: fit.x, y: fit.y, rotate: fit.tilt ? spot.tilt ?? 0 : 0, ...(below > 0 ? { cut: round(below * 100 / width) } : {}) })
  }
  if (input.fitted) for (const slot of ['tool', 'artifact'] as const) {
    const item = input[slot], src = item ? input.art(item.id) : undefined
    if (item && src) placed.push({ layer: 'beside', slot, item, src, ...BESIDE[slot], ...(layout === 'hero' && slot === 'tool' ? HERO_TOOL : {}), x: 50, y: 50, rotate: 0 })
  }
  const pet = input.companion, petArt = pet ? input.art(pet.id) : undefined
  if (pet && petArt) placed.push({ layer: 'companion', slot: 'companion', item: pet, src: petArt, left: 80, top: 94, width: 30, x: 50, y: 90, rotate: 0 })
  placed.sort((p, q) => zOf(p.layer) - zOf(q.layer))
  const base = anchors?.base ?? { x: 50, y: 94 }
  return { portrait: box, base: { x: at(base.x, box.left), y: at(base.y, box.top) }, placed, badges, anchors }
}
