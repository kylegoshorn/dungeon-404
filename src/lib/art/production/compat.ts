// Which painted character can wear which kind of equipment, and which portraits may share one painting. Used by the
// artwork tools and the teacher's preview room; the game itself only looks at what is registered (stage/equipped.ts).
// Every row was decided by looking at both paintings of the race. The sharing rules were measured (docs/art-production/COMPATIBILITY.md).
import { RACES } from '../../content/races.ts'
import { APPEARANCE_PAINTED } from '../painted.ts'

export type Family = 'humanoid' | 'robotic' | 'feline' | 'small-animal' | 'large-animal' | 'amorphous' | 'fantasy' | 'object'
export const FAMILY_NAME: Record<Family, string> = { humanoid: 'Human and humanoid', robotic: 'Robotic', feline: 'Feline', 'small-animal': 'Small animal', 'large-animal': 'Large or long-necked animal', amorphous: 'Slime and amorphous', fantasy: 'Unusual fantasy', object: 'Living object' }
/** own: paint it for this body. adapted: possible, with a special opening or shape. badge: it cannot look natural. */
export type Fit = 'own' | 'adapted' | 'badge'
export type FitSlot = 'headwear' | 'back' | 'neck' | 'face' | 'hand'
export const FIT_SLOTS: readonly FitSlot[] = ['headwear', 'back', 'neck', 'face', 'hand']
export type Compat = { family: Family; fit: Record<FitSlot, Fit>; /** Already painted on the portrait; a new piece has to replace or cover it. */ wears: { boy: string; girl: string; both: string }; note: string }
const F = { o: 'own', a: 'adapted', b: 'badge' } as const
/** fits: headwear, back, neck, face, hand. */
const row = (family: Family, fits: string, boy: string, girl: string, both: string, note: string): Compat => ({ family, fit: Object.fromEntries(FIT_SLOTS.map((s, i) => [s, F[fits[i] as keyof typeof F]])) as Compat['fit'], wears: { boy, girl, both }, note })

const TABLE: Record<string, Compat> = {
  human: row('humanoid', 'ooooo', 'cap with goggles', 'cap with goggles', 'backpack', 'Arms hang down, so a held tool needs a repainted hand.'),
  skeleton: row('humanoid', 'ooooo', 'cap with goggles', 'headband and ponytail', 'backpack', 'Same build as the human, but the rim rests on bare bone.'),
  goblin: row('humanoid', 'aoooo', 'cap with goggles', 'cap with goggles', 'backpack, tool straps', 'Wide ears stay outside the hat.'),
  alien: row('humanoid', 'aooob', 'antennae', 'antennae and hair', 'shoulder strap, tail', 'Two antennae pass through the hat. One hand is on the hip, one is open.'),
  ghost: row('humanoid', 'ooaob', 'headset', 'hair ribbon and headset', 'floating hair', 'See-through body: the edge of a hat should glow a little.'),
  robot: row('robotic', 'aooao', 'hair cables, antenna', 'goggles, antennae', 'shoulder armor', 'Square opening. The screen stays visible.'),
  catfolk: row('feline', 'aoooo', 'cap with goggles', 'cap with goggles', 'crossbody bag, tail', 'Ears need openings. The only feline race.'),
  raccoonfolk: row('small-animal', 'aaoab', 'hair tuft', 'hair and leaf clip', 'scarf, backpack, lantern', 'Ears need openings. The nearest to a canine head in the game.'),
  capybara: row('large-animal', 'ooobb', 'cap', 'flower', 'neckerchief', 'Flat, wide head. Hands on the hips. Glasses would cover the muzzle.'),
  duckfolk: row('small-animal', 'oaobb', 'beret', 'bandana', 'neckerchief, apron', 'Bill and wings: no hands to hold a tool.'),
  goosefolk: row('large-animal', 'oaobb', 'leather flying helmet', 'leather flying helmet', 'vest', 'Very small head on a long neck.'),
  penguinfolk: row('small-animal', 'ooobb', 'hair tuft', 'bow', 'vest', 'Flippers cannot hold a tool.'),
  'land-shark': row('large-animal', 'aaobb', 'dorsal fin on the head', 'flower', 'safety vest, fin', 'The fin on the head needs a slot.'),
  frogfolk: row('small-animal', 'oaobb', 'goggles on hair', 'goggles on hair', 'hood, neckerchief', 'Eyes sit at the very top, so a hat has to be small.'),
  lizardfolk: row('large-animal', 'aoobb', 'headband, spines', 'spines', 'vest, tail', 'The spines need a gap at the back.'),
  'tiny-dinosaur': row('large-animal', 'oaobb', 'crest', 'crest and bow', 'crossbody bag, tail', 'Short arms are folded.'),
  'miniature-dragon': row('fantasy', 'abobb', 'horns', 'horns', 'its own wings, neck strap', 'It has wings already, so wings and capes stay badges. Hats need horn openings.'),
  'enchanted-teddy-bear': row('small-animal', 'aaobb', 'round ears', 'bow, round ears', 'scarf', 'Ears need openings. One paw waves.'),
  octopusfolk: row('fantasy', 'obbob', 'nothing', 'nothing', 'harness, tentacles', 'A large smooth head: hats sit well. Tentacles hide the back.'),
  mushroomfolk: row('fantasy', 'babob', 'its own cap', 'its own cap', 'cape of leaves', 'The mushroom cap is its head. A second hat always looks stacked.'),
  'rock-golem': row('fantasy', 'oabbo', 'nothing', 'nothing', 'harness', 'Small head deep between the shoulders.'),
  slime: row('amorphous', 'aabob', 'cap with goggles', 'cap with goggles', 'crossbody bag', 'The hat sinks in a little. Coats are already painted for the evolution stages.'),
  'cosmic-blob': row('amorphous', 'bbbab', 'waves', 'waves, bow', 'belt', 'The head has no fixed shape, so headwear stays a badge.'),
  'animated-sock': row('object', 'abbob', 'open cuff', 'open cuff, bow', 'nothing', 'The head is an open tube: a hat can only sit on the cuff.'),
  'living-toast': row('object', 'abbob', 'butter', 'butter, bow', 'shoulder belt', 'The butter has to go for a hat.'),
  'sentient-potato': row('object', 'oabob', 'headband, leaves', 'headband, leaves', 'backpack', 'The leaves can stick out on top.'),
  'sentient-trash-can': row('object', 'abbob', 'lid', 'lid, bow', 'bag', 'A hat can sit on the lid only if the lid closes.'),
  'sentient-cardboard-box': row('object', 'bbbob', 'open flaps', 'open flaps', 'clipboard in hand', 'Open flaps leave no place for a hat.'),
  crabfolk: row('fantasy', 'bbbbb', 'eye stalks', 'eye stalks, bow', 'backpack', 'Eye stalks, claws and a flat shell: everything stays a badge.'),
  snailfolk: row('fantasy', 'bbobb', 'eye stalks', 'eye stalks, bow', 'shell, bags, letter in hand', 'Eye stalks and shell: only something around the neck works.'),
}
const RECRUIT = row('humanoid', 'ooooo', 'hard helmet', 'hard helmet', 'nothing', 'Shown until a student picks a race.')
const BUST_NOTE = 'Shoulders-up picture, used only until a student picks an appearance. Not worth its own paintings.'
const STAGE = /^(race-[a-z-]+?)-(boy|girl)-(initiate|adventurer|vanguard|champion|ascended)$/

export type PortraitCompat = Compat & { portrait: string; race: string | null; look: 'boy' | 'girl' | 'shared'; stage: string | null; /** Same head, same place (measured): the hat painted for that portrait is used here too. */ shares: string | null }
/** Measured: these evolution stages have the same head in the same place as the first picture. Ascended has an extra ribbon, so not. */
export const SAME_HEAD: Record<string, string> = Object.fromEntries(['adventurer', 'vanguard', 'champion'].map(s => [`race-slime-boy-${s}`, 'race-slime-boy']))

export function compatOf(portrait: string): PortraitCompat | null {
  const st = STAGE.exec(portrait), base = st ? `${st[1]}-${st[2]}` : portrait, look = /-(boy|girl)$/.exec(base)?.[1] as 'boy' | 'girl' | undefined
  const race = look ? base.slice(0, -look.length - 1) : base
  if (race === 'crawler-recruit') return look ? { ...RECRUIT, portrait, race: null, look, stage: null, shares: null } : null
  const key = race.replace(/^race-/, ''), t = race.startsWith('race-') && Object.hasOwn(TABLE, key) ? TABLE[key] : null
  if (!t) return null
  if (!look) return { ...t, fit: Object.fromEntries(FIT_SLOTS.map(s => [s, 'badge'])) as Compat['fit'], note: BUST_NOTE, portrait, race, look: 'shared', stage: null, shares: null }
  return { ...t, portrait, race, look, stage: st?.[3] ?? null, shares: Object.hasOwn(SAME_HEAD, portrait) ? SAME_HEAD[portrait] : null }
}
const STAGES = ['adventurer', 'vanguard', 'champion', 'ascended'].map(s => `race-slime-boy-${s}`)
/** Every painted character portrait: shared, boy and girl for 30 races, the recruit, and the painted evolution stages. */
export const PORTRAIT_IDS: readonly string[] = [...RACES.map(r => r.id), ...APPEARANCE_PAINTED, ...STAGES]

/** Two pieces that cannot be painted independently of each other, and what the game does about it. */
export const CONFLICTS: readonly { pair: string; problem: string; rule: string }[] = [
  { pair: 'Helmet and the hat already on the portrait', problem: 'Two hats on top of each other', rule: 'The painting removes the old hat. While it is worn, the game uses a copy of the portrait without anything in the head area (body.webp).' },
  { pair: 'Two pieces for the head (for example headphones and a crown)', problem: 'Same place', rule: 'Cannot happen: both use the one headwear slot.' },
  { pair: 'Wings or cape and a backpack', problem: 'The straps and the pack are part of the portrait', rule: 'A cape is painted over the pack. Wings start behind the shoulders. If that looks wrong on one character, that character keeps the badge.' },
  { pair: 'Wings and capes together', problem: 'Same place', rule: 'Cannot happen: both use the one accessory slot.' },
  { pair: 'Cape or scarf and the clothes on the portrait', problem: 'Collar, scarf or neckerchief', rule: 'The neck and shoulder area may be repainted. Everything below stays.' },
  { pair: 'Tool and pose', problem: 'Most hands are open, on the hips or already busy', rule: 'Tools stay badges. A held tool needs a repainted hand for every character and tool.' },
  { pair: 'Helmet and cape together', problem: 'The two paintings were never seen together', rule: 'Their areas do not overlap on any measured character, and a test checks that. So each is painted once and all combinations work.' },
  { pair: 'Full helmets that cover the face (astronaut, flaming helmet)', problem: 'The face would be repainted', rule: 'Stay badges.' },
]
