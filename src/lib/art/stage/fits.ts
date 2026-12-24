// How each piece of equipment is worn. Percentages are of the item's own picture.
//
//   at    which anchor of the character it hangs from, or 'beside' for things nobody can realistically wear or hold
//   x, y  the point of the picture that lands on the anchor (for a hat: the middle of its opening)
//   span  how much of the picture's width covers the anchor's width (for a hat: the opening)
//   front drawn in front of the character (hats, glasses, ties); otherwise behind (capes, wings, bags)
export type FitAt = 'head' | 'face' | 'neck' | 'back' | 'beside'
export type Fit = { at: FitAt; x: number; y: number; span: number; /** Where the painting starts, from the top of its picture: the renderer keeps a tall hat inside the card. */ top: number; front: boolean; /** Follow the head's tilt. */ tilt: boolean }
const on = (at: FitAt, x: number, y: number, span: number, top = 0): Fit => ({ at, x, y, span, top, front: at !== 'back' && at !== 'beside', tilt: at === 'head' || at === 'face' })
const BESIDE = on('beside', 50, 50, 100)

export const FITS: Readonly<Record<string, Fit>> = {
  'item-traffic-cone-of-authority': on('head', 46, 80, 52, 11),
  'item-propeller-cap-of-lift': on('head', 50, 72, 45, 24),
  'item-wizard-hat-of-questionable-origin': on('head', 46, 79, 42, 21),
  'item-bow-tie-of-presentation-day': on('neck', 50, 52, 62),
  'item-necklace-of-the-semicolon': on('neck', 53, 10, 62),
  'item-cape-of-unnecessary-flourish': on('back', 32, 15, 24),
  'item-backpack-of-questionable-organization': on('back', 45, 40, 46),
}
/** null: not something that can be worn (keeps its badge). Tools and artifacts always float beside the character. */
export function fitFor(item: { id: string; slot?: string | null }): Fit | null {
  if (Object.hasOwn(FITS, item.id)) return FITS[item.id]
  return item.slot === 'tool' || item.slot === 'artifact' ? BESIDE : null
}
