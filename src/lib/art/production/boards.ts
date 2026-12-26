// What the review boards of the Artwork Production Center show. Pure lists, for that local tool and its tests only.
// Everything here is a picture of a possibility: no item, price, rarity, chance, season or setting is defined or changed.
import type { Family } from './compat.ts'

export type LookRarity = 'common' | 'rare' | 'epic' | 'legendary'
export type Outfit = { background: string | null; /** A room picture used instead of a collected background. */ room?: { key: string; image: string }; frame: string; companion: string; artifact?: string; headwear?: string; aura: string; platform: string; idea: string }
/** One look per rarity, made only of pieces that are in the game today. */
export const LOOKS: Record<LookRarity, Outfit> = {
  common: { background: 'bg-server-room', frame: 'frame-hazard-tape', companion: 'comp-pet-rock', aura: 'none', platform: 'none', idea: 'Everyday material, no light effects. The character does the work.' },
  rare: { background: 'bg-corporate-office', frame: 'frame-chrome-bolts', companion: 'comp-emotionally-stable-capybara', artifact: 'item-orb-of-mild-foresight', headwear: 'item-viking-helmet-of-indoor-voice', aura: 'none', platform: 'server-dais', idea: 'A worked helmet, one magical object and a stage to stand on.' },
  epic: { background: 'bg-portal-chamber', frame: 'frame-starfield', companion: 'comp-wizard-duck', artifact: 'item-the-missing-semicolon', headwear: 'item-viking-helmet-of-indoor-voice', aura: 'arcane-current', platform: 'floating-rune-stone', idea: 'One color family. Light comes from the room and the stone, not from the character.' },
  legendary: { background: null, room: { key: 'dragons-vault', image: '/art/crawl/scene-dragons-vault-square.webp' }, frame: 'frame-gold-filigree', companion: 'comp-his-royal-starchness', artifact: 'item-heart-of-the-dungeon', headwear: 'item-viking-helmet-of-indoor-voice', aura: 'legendary-radiance', platform: 'legendary-stage', idea: 'Gold, depth and one strong light behind the head. The face stays the brightest calm spot.' },
}
/** One race that stands for each body family. Any other race of the family can be chosen on the board. */
export const FACES: Record<Family, string> = { humanoid: 'human', robotic: 'robot', feline: 'catfolk', 'small-animal': 'raccoonfolk', 'large-animal': 'lizardfolk', amorphous: 'slime', fantasy: 'miniature-dragon', object: 'living-toast' }

export type SeasonBoard = { race: string; look: 'boy' | 'girl'; palette: readonly [string, string][]; materials: string; signature: string; aura: string; platform: string; light: string; fitted: string }
/** How each planned collection should look on a character. Names, pictures and rarities come from lib/collections/seasonal.ts. */
export const SEASON_BOARDS: Record<string, SeasonBoard> = {
  'forgotten-infrastructure': { race: 'robot', look: 'girl', palette: [['Old brass', '#c98a3c'], ['Amber lamp', '#ffb84d'], ['Teal current', '#58c7b8'], ['Moss', '#5d7a45'], ['Server shadow', '#1d2326']], materials: 'Weathered brass, braided cable, pitted steel, moss in the seams', signature: 'season-rackmount-helm', aura: 'data-stream', platform: 'server-dais', light: 'Warm lamps from the left, teal glow low on the right', fitted: 'The Rackmount Helm needs an open front. Cable Loom Wings start behind the shoulders and stay below the ears.' },
  'neon-awakening': { race: 'catfolk', look: 'boy', palette: [['Hot pink', '#ff5fd0'], ['Cyan', '#38e0ff'], ['Violet night', '#3a1f6b'], ['Wet asphalt', '#14141f'], ['White core', '#f6f3ff']], materials: 'Smoked glass, light tubes, black rubber, rain on metal', signature: 'season-holo-visor', aura: 'arcane-current', platform: 'server-dais', light: 'Two colored lights, pink left and cyan right, on a dark street', fitted: 'The Holo Visor sits on the forehead. It never covers the eyes.' },
  'frozen-firewall': { race: 'penguinfolk', look: 'girl', palette: [['Clear ice', '#a8ecff'], ['Deep ice', '#5aa6ff'], ['Snow', '#f2fbff'], ['Frosted silver', '#b9c7d6'], ['Cavern blue', '#12305c']], materials: 'Clear ice with trapped bubbles, white fur, frosted silver', signature: 'season-icicle-crown', aura: 'frost-field', platform: 'glacier-pedestal', light: 'Cold light through the ice from behind, one warm spot on the face', fitted: 'The Icicle Crown needs a visible band. The Snowflake Mantle closes at the front and keeps the hands free.' },
  'rise-of-the-forge': { race: 'miniature-dragon', look: 'boy', palette: [['Molten orange', '#ff9a3d'], ['Forge red', '#ff4f2a'], ['Dark iron', '#2b2523'], ['Ash', '#8b7f78'], ['White heat', '#ffe3b0']], materials: 'Hammered black iron, cracked enamel, leather, live embers', signature: 'season-dragonsmith-helm', aura: 'ember-glow', platform: 'forge-anvil-stage', light: 'Light from below and behind, soft smoke, clear face', fitted: 'The Dragonsmith Helm has to be open at the front: the preview covers the face. Winged races keep a badge for the Ember Wings.' },
  'beyond-the-dungeon': { race: 'alien', look: 'girl', palette: [['Nebula violet', '#b98bff'], ['Star cyan', '#7fe7ff'], ['Old gold', '#e6c36a'], ['Deep space', '#0f0b24'], ['Rose dust', '#e58bd0']], materials: 'Dark glass, old gold, floating stone, star dust', signature: 'season-halo-of-orbits', aura: 'legendary-radiance', platform: 'floating-rune-stone', light: 'A bright ring behind the head, violet fill, tiny star points', fitted: 'The Halo of Orbits floats on purpose and needs no hair change. Nebula Wings sit behind the arms.' },
}

export type RevealBoard = { key: string; name: string; rarity: LookRarity | 'set' | 'worn'; room: string; chest: string; open: boolean; platform?: string; aura?: string; item?: string; idea: string }
/** Pictures of possible loot moments. The real opening (lib/loot, app/crawler/loot) is not touched. */
export const REVEALS: readonly RevealBoard[] = [
  { key: 'opening', name: 'Chest opening', rarity: 'rare', room: '/art/crawl/floor-5.webp', chest: 'chest-corporate-appreciation', open: false, platform: 'platform-server-dais', idea: 'The chest stands on a real stage in the loading hall. Light shows in the gap of the lid. It never hints at the rarity.' },
  { key: 'common', name: 'Common discovery', rarity: 'common', room: '/art/crawl/bg-server-room.webp', chest: 'chest-standard', open: true, item: 'item-hard-hat-of-ongoing-construction', idea: 'Plain steel plate, no rays, no confetti. Still a proud moment, never a sad one.' },
  { key: 'rare', name: 'Rare discovery', rarity: 'rare', room: '/art/crawl/world-code-caverns.webp', chest: 'chest-corporate-appreciation', open: true, platform: 'platform-glacier-pedestal', item: 'item-tiara-of-tech-support', idea: 'Cut blue glass and a cold cavern. The outline of the item is the star.' },
  { key: 'epic', name: 'Epic discovery', rarity: 'epic', room: '/art/crawl/bg-portal-chamber.webp', chest: 'chest-questionably-authorized', open: true, platform: 'platform-floating-rune-stone', aura: 'aura-arcane-current', item: 'item-sword-of-refactoring', idea: 'The rune stone lifts, the ring turns once. Violet stone instead of a brighter glow.' },
  { key: 'legendary', name: 'Legendary discovery', rarity: 'legendary', room: '/art/crawl/scene-dragons-vault-square.webp', chest: 'chest-absolutely-unnecessary', open: true, platform: 'platform-legendary-stage', aura: 'aura-legendary-radiance', item: 'item-heart-of-the-dungeon', idea: 'A vault full of gold goes quiet around one object. Relief gold plate, slow rays, confetti as today.' },
  { key: 'set', name: 'Collection completed', rarity: 'set', room: '/art/crawl/floor-9.webp', chest: '', open: false, platform: 'platform-legendary-stage', idea: 'Every piece of the finished collection stands in an arc around its best one. No reward is added.' },
  { key: 'worn', name: 'Newly equipped', rarity: 'worn', room: '/art/crawl/floor-1.webp', chest: '', open: false, idea: 'The character steps onto the stage with the new piece. The piece is named once, the face stays free.' },
]
/** The same moment never takes longer than today: 1.1 seconds of opening, plus the signal that already exists for epic and above. */
export const REVEAL_MS = { opening: 1100, signal: { common: 0, rare: 0, epic: 550, legendary: 950 } } as const

export type Verdict = 'first' | 'recrop' | 'clean' | 'lighter' | 'later' | 'keep' | 'text'
export const VERDICTS: Record<Verdict, string> = { first: 'Improve first', recrop: 'Move closer', clean: 'Clean portrait edge', lighter: 'Lighter file', later: 'Improve later', keep: 'Keep', text: 'Text only' }
export type Reviewed = { id: string; name: string; kind: string; slot: string | null; rarity: string; verdict: Verdict; why: string; craft?: string; facts?: { width: number; height: number; kb: number; fill: number; detail: number; outline: number }; proposal?: { kind: 'repaint' | 'recrop' | 'clean' | 'lighter'; file: string; size: number } }
/** Kyle's answer to a proposal for a picture that is already in the game. It is a note; nothing acts on it by itself. */
export const CHOICES = { yes: 'Yes, use this one', no: 'No, keep the old one', later: 'Decide later' } as const
export type Choice = keyof typeof CHOICES
export type Decision = { choice: Choice; by: string; note?: string; at: string }
