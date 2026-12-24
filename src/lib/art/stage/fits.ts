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
  'item-top-hat-of-corporate-formality': on('head', 48, 80, 62, 9),
  'item-crown-of-temporary-royalty': on('head', 50, 80, 73, 14),
  'item-beanie-of-cozy-focus': on('head', 50, 86, 74, 4),
  'item-backwards-cap-of-confidence': on('head', 42, 74, 68, 21),
  'item-goggles-of-overprotection': on('head', 46, 60, 80, 24),
  'item-hard-hat-of-ongoing-construction': on('head', 50, 78, 74, 14),
  'item-headphones-of-focus': on('head', 50, 46, 46, 10),
  'item-tiara-of-tech-support': on('head', 50, 72, 72, 20),
  'item-chef-hat-of-flavor-text': on('head', 50, 86, 57, 10),
  'item-antenna-headband-of-signal': on('head', 50, 78, 70, 18),
  'item-viking-helmet-of-indoor-voice': on('head', 50, 80, 62, 14),
  'item-party-hat-of-scheduled-fun': on('head', 50, 92, 88, 3),
  'item-halo-of-turned-in-homework': on('head', 50, 86, 88, 24),
  'item-astronaut-helmet-of-deep-space': on('head', 50, 38, 66, 3),
  'item-pirate-hat-of-legal-sailing': on('head', 50, 76, 62, 20),
  'item-flaming-helmet-of-enthusiasm': on('head', 50, 52, 54, 4),
  'item-propeller-crown-of-ascension': on('head', 50, 85, 66, 10),
  'item-the-thinking-cap': on('head', 48, 81, 62, 13),
  'item-glasses-of-reading-the-manual': on('face', 50, 50, 92),
  'item-sunglasses-of-being-unbothered': on('face', 50, 48, 92),
  'item-monocle-of-sudden-sophistication': on('face', -2, 35, 177),
  'item-scarf-of-infinite-length': on('neck', 48, 28, 34),
  'item-scarf-of-dramatic-wind': on('neck', 33, 24, 34),
  'item-medal-of-participation-plus': on('neck', 50, 8, 40),
  'item-amulet-of-semi-protection': on('neck', 50, 5, 38),
  'item-bowtie-of-the-executive': on('neck', 50, 50, 52),
  'item-badge-of-hall-pass-mastery': on('neck', -20, -45, 95),
  'item-official-redundancy-badge': on('neck', -20, -45, 95),
  'item-employee-of-the-minute-pin': on('neck', -30, -60, 120),
  'item-pocket-protector-of-the-ancients': on('neck', -20, -45, 85),
  'item-cape-of-the-overachiever': on('back', 50, 20, 38),
  // Concept previews of a later collection. Not items: nobody can own or equip them yet.
  'season-wings-cable-loom': on('back', 50, 55, 25),
  'season-wings-ember': on('back', 50, 45, 25),
  'season-light-trail-wings': on('back', 50, 55, 25),
  'season-nebula-wings': on('back', 50, 55, 25),
  'season-snowflake-mantle': on('back', 50, 22, 40),
  'season-rackmount-helm': on('head', 50, 52, 62, 4),
  'season-holo-visor': on('face', 46, 52, 80, 18),
  'season-icicle-crown': on('head', 50, 82, 74, 8),
  'season-dragonsmith-helm': on('head', 50, 52, 54, 3),
  'season-halo-of-orbits': on('head', 50, 82, 84, 20),
}
/** null: not something that can be worn (keeps its badge). Tools and artifacts always float beside the character. */
export function fitFor(item: { id: string; slot?: string | null }): Fit | null {
  if (Object.hasOwn(FITS, item.id)) return FITS[item.id]
  return item.slot === 'tool' || item.slot === 'artifact' ? BESIDE : null
}
