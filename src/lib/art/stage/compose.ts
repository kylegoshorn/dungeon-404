// The one place that decides what a character composition looks like: which layers exist, in which order, and where.
// Pure and client-safe, so tests check it without a browser. components/character-stage.tsx only draws the result.
//
// Rule: an inventory picture is never placed on a character as if it were worn or held. See equipped.ts.
import { anchorsFor, type PortraitAnchors } from './anchors.ts'
import { CANVAS, EQUIPPED, FLOATING, equippedFiles, type EquippedArt } from './equipped.ts'

export type StageItem = { id: string; name: string; slot?: string | null; rarity?: string | null }
export type GearSlot = 'headwear' | 'accessory' | 'tool' | 'artifact'
export type StageInput = {
  /** File id of the portrait, for example `race-robot-boy`. null: the vector portrait is drawn, with badges. */
  portrait: string | null
  headwear?: StageItem | null; accessory?: StageItem | null; tool?: StageItem | null; artifact?: StageItem | null; companion?: StageItem | null
  /** Inventory painting of an item id, or undefined. Used for companions and floating artifacts only. */
  art: (id: string) => string | undefined
  /** False for a picture that did not arrive: the item becomes a badge, the character stays whole. */
  usable?: (src: string) => boolean
  equipped?: EquippedArt
  /** 'card': a framed square. 'hero': the open stage on My Crawler, nothing is clipped. */
  layout?: 'card' | 'hero'
  /** Standing on a platform: a card lifts the character so the platform fits underneath. */
  raised?: boolean
}
/** Back to front. Every layer of the composition has exactly one place in this list. */
export const LAYERS = ['background', 'aura', 'platform', 'back', 'portrait', 'body', 'head', 'hand', 'floating', 'companion', 'frame', 'foreground', 'badges'] as const
export type LayerName = (typeof LAYERS)[number]
export const zOf = (l: LayerName) => LAYERS.indexOf(l)
/** left, top and width are percentages of the stage; x, y (percent of the picture) is the point placed there. */
export type Placed = { layer: LayerName; slot: string; item: StageItem; src: string; left: number; top: number; width: number; x: number; y: number }
export type Composition = { portrait: { left: number; top: number; width: number }; /** Replaces the portrait picture while painted headwear is worn. */ body?: string; base: { x: number; y: number }; placed: Placed[]; badges: { slot: GearSlot; item: StageItem }[]; anchors: PortraitAnchors | null }

const round = (n: number) => Math.round(n * 100) / 100
/** The character has the same size and place whatever is equipped. */
export function portraitBox(anchors: PortraitAnchors | null, layout: 'card' | 'hero', raised = false) {
  if (layout === 'hero') return { left: 0, top: 0, width: 100 }
  if (raised && !anchors?.bust) return { left: 15, top: 18, width: 70 }
  const width = anchors?.bust ? 74 : 80
  return { left: (100 - width) / 2, top: anchors?.bust ? 100 - width : round(93 - width * 0.94), width }
}
const FRONT = { headwear: 'head', accessory: 'body', tool: 'hand', artifact: 'hand' } as const
const SLOTS: readonly GearSlot[] = ['headwear', 'accessory', 'tool', 'artifact']

export function compose(input: StageInput): Composition {
  const layout = input.layout ?? 'card', anchors = input.portrait ? anchorsFor(input.portrait) : null, usable = input.usable ?? (() => true)
  const box = portraitBox(anchors, layout, input.raised), placed: Placed[] = [], badges: Composition['badges'] = []
  const canvas = { left: round(box.left + CANVAS.left * box.width), top: round(box.top + CANVAS.top * box.width), width: round(CANVAS.width * box.width), x: 0, y: 0 }
  let body: string | undefined
  for (const slot of SLOTS) {
    const item = input[slot]
    if (!item) continue
    const files = equippedFiles(input.portrait, item.id, input.equipped ?? EQUIPPED), needsBody = slot === 'headwear' ? files?.body : undefined
    if (files && [files.front, files.back, needsBody].every(f => !f || usable(f))) {
      if (files.back) placed.push({ layer: 'back', slot, item, src: files.back, ...canvas })
      if (files.front) placed.push({ layer: FRONT[slot], slot, item, src: files.front, ...canvas })
      body = needsBody ?? body
      continue
    }
    const src = slot === 'artifact' && FLOATING.includes(item.id) ? input.art(item.id) : undefined
    if (src && usable(src)) placed.push({ layer: 'floating', slot, item, src, left: layout === 'hero' ? 20 : 17, top: 40, width: 17, x: 50, y: 50 })
    else badges.push({ slot, item })
  }
  const pet = input.companion, petArt = pet ? input.art(pet.id) : undefined
  if (pet && petArt && usable(petArt)) placed.push({ layer: 'companion', slot: 'companion', item: pet, src: petArt, left: 80, top: 94, width: 30, x: 50, y: 90 })
  placed.sort((p, q) => zOf(p.layer) - zOf(q.layer))
  const base = anchors?.base ?? { x: 50, y: 94 }, at = (n: number, o: number) => round(o + n * box.width / 100)
  return { portrait: box, ...(body ? { body } : {}), base: { x: at(base.x, box.left), y: at(base.y, box.top) }, placed, badges, anchors }
}
