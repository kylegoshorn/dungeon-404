// Racial starting attributes. Derived from the student's current race every time they are shown; never stored, never
// deposited into the earned-point balance. Choosing another race next quarter therefore replaces only these numbers.
// Recreational: grades, Bell Work, XP rates, loot odds and permissions never read this file (tests/race-attributes.test.ts).
import { ATTRIBUTE_KEYS, type Attribute, type Attributes } from './attributes.ts'

export const RACE_ATTRIBUTE_TOTAL = 30
const a = (str: number, dex: number, con: number, int: number, wis: number, cha: number): Attributes => ({ str, dex, con, int, wis, cha })

/** Every race: exactly 30 points, each attribute 2 to 9, and no two races alike. */
export const RACE_ATTRIBUTES: Readonly<Record<string, Attributes>> = {
  //                              STR DEX CON INT WIS CHA
  'race-human':                  a(5, 5, 5, 5, 5, 5),
  'race-robot':                  a(6, 4, 7, 8, 3, 2),
  'race-slime':                  a(3, 4, 9, 4, 7, 3),
  'race-goosefolk':              a(6, 6, 4, 2, 3, 9),
  'race-catfolk':                a(3, 9, 4, 4, 4, 6),
  'race-skeleton':               a(5, 4, 8, 5, 6, 2),
  'race-goblin':                 a(3, 8, 3, 8, 4, 4),
  'race-raccoonfolk':            a(4, 8, 4, 6, 3, 5),
  'race-alien':                  a(3, 4, 4, 9, 6, 4),
  'race-sentient-potato':        a(4, 2, 8, 6, 7, 3),
  'race-capybara':               a(4, 3, 6, 4, 8, 5),
  'race-duckfolk':               a(3, 5, 4, 6, 7, 5),
  'race-mushroomfolk':           a(2, 3, 6, 6, 8, 5),
  'race-lizardfolk':             a(5, 7, 5, 3, 5, 5),
  'race-frogfolk':               a(5, 9, 4, 3, 4, 5),
  'race-rock-golem':             a(8, 2, 9, 3, 6, 2),
  'race-land-shark':             a(9, 5, 6, 3, 2, 5),
  'race-tiny-dinosaur':          a(6, 6, 7, 2, 6, 3),
  'race-penguinfolk':            a(4, 4, 6, 5, 5, 6),
  'race-ghost':                  a(2, 7, 3, 6, 7, 5),
  'race-octopusfolk':            a(5, 8, 3, 7, 4, 3),
  'race-snailfolk':              a(3, 2, 8, 5, 8, 4),
  'race-sentient-cardboard-box': a(3, 3, 5, 6, 5, 8),
  'race-living-toast':           a(2, 4, 5, 4, 6, 9),
  'race-animated-sock':          a(2, 8, 5, 3, 6, 6),
  'race-crabfolk':               a(7, 5, 7, 5, 3, 3),
  'race-miniature-dragon':       a(8, 4, 7, 4, 3, 4),
  'race-cosmic-blob':            a(3, 3, 5, 9, 5, 5),
  'race-enchanted-teddy-bear':   a(4, 2, 6, 3, 7, 8),
  'race-sentient-trash-can':     a(6, 3, 8, 4, 4, 5),
}
const BALANCED = a(5, 5, 5, 5, 5, 5)

export const ATTRIBUTE_INFO: Record<Attribute, { name: string; icon: string; color: string; text: string }> = {
  str: { name: 'Strength', icon: 'gavel', color: '#ff8a5c', text: 'Lifting heavy things, and textbooks.' },
  dex: { name: 'Dexterity', icon: 'bolt', color: '#6adcf2', text: 'Quick hands and quicker dodges.' },
  con: { name: 'Constitution', icon: 'shield', color: '#7fdc9a', text: 'Toughness. Survives Mondays.' },
  int: { name: 'Intelligence', icon: 'bulb', color: '#b79bff', text: 'Solving puzzles and finding bugs.' },
  wis: { name: 'Wisdom', icon: 'eye', color: '#ffd479', text: 'Noticing what others miss.' },
  cha: { name: 'Charisma', icon: 'megaphone', color: '#ff9fcb', text: 'Making a memorable entrance.' },
}

/** Base attributes for a race. No race: null. A race added later in the Studio without its own row: balanced (still 30). */
export function raceBase(raceId: string | null | undefined): Attributes | null {
  if (!raceId) return null
  return { ...(Object.hasOwn(RACE_ATTRIBUTES, raceId) ? RACE_ATTRIBUTES[raceId] : BALANCED) }
}
export const attributeSum = (v: Attributes) => ATTRIBUTE_KEYS.reduce((n, k) => n + v[k], 0)

/** The two highest and two lowest attributes (ties keep the usual order). A balanced race has neither. */
export function raceTraits(raceId: string) {
  const base = raceBase(raceId)!, order = [...ATTRIBUTE_KEYS]
  if (new Set(order.map(k => base[k])).size === 1) return { strengths: [] as Attribute[], weaknesses: [] as Attribute[] }
  const high = [...order].sort((x, y) => base[y] - base[x]).filter(k => base[k] > 5).slice(0, 2)
  const low = [...order].sort((x, y) => base[x] - base[y]).filter(k => base[k] < 5).slice(0, 2)
  return { strengths: high, weaknesses: low }
}
