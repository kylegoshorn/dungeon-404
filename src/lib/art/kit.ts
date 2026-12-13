// Dungeon 404 art kit — the shared visual grammar for every generated illustration.
// Rules (see docs/ART_DIRECTION.md): 3.5px ink outline in INK, flat fills, one soft highlight,
// one shadow pass, rounded joins, chunky friendly proportions, palette below.

export const INK = '#1b1128'

export const RARITY = {
  common: { label: 'Common', color: '#9aa3b5', glow: '#cdd3df' },
  uncommon: { label: 'Uncommon', color: '#4fd18b', glow: '#9cf5c3' },
  rare: { label: 'Rare', color: '#3fa7ff', glow: '#a3d6ff' },
  epic: { label: 'Epic', color: '#b46bff', glow: '#dcb8ff' },
  legendary: { label: 'Legendary', color: '#ffb020', glow: '#ffe08a' },
  mythic: { label: 'Mythic', color: '#ff4f8b', glow: '#ffb3cd' },
} as const
export type Rarity = keyof typeof RARITY
export const RARITIES = Object.keys(RARITY) as Rarity[]

/** Avatar/uniform palette choices. Fantasy colors only — never tied to real-world appearance. */
export const PALETTES: Record<string, { name: string; hex: string }> = {
  violet: { name: 'Portal Violet', hex: '#8b5cf6' },
  hazard: { name: 'Hazard Orange', hex: '#ff8a1f' },
  lemon: { name: 'Caution Lemon', hex: '#ffd23f' },
  slime: { name: 'Slime Green', hex: '#5ee06b' },
  teal: { name: 'Coolant Teal', hex: '#22c7b8' },
  sky: { name: 'Error Blue', hex: '#3f8cff' },
  bubblegum: { name: 'Mythic Bubblegum', hex: '#ff5fa2' },
  crimson: { name: 'Alarm Red', hex: '#ef3e4a' },
  mint: { name: 'Minty Fresh', hex: '#8ff0c8' },
  chrome: { name: 'Corporate Chrome', hex: '#aab4c8' },
  midnight: { name: 'Server Room Midnight', hex: '#4a4ad0' },
  gold: { name: 'Executive Gold', hex: '#f2b134' },
}

export function paletteHex(key: string | null | undefined) {
  return PALETTES[key ?? '']?.hex ?? PALETTES.violet.hex
}

function clamp(n: number) { return Math.max(0, Math.min(255, Math.round(n))) }
/** Lighten (amt>0) or darken (amt<0) a hex color by a fraction. */
export function tone(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const f = (c: number) => clamp(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))
  return `#${[f(r), f(g), f(b)].map(c => c.toString(16).padStart(2, '0')).join('')}`
}

export const S = `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"`
export const S2 = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`

export function eyes(x1: number, x2: number, y: number, r = 6, look = 1) {
  const e = (x: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${S2}/><circle cx="${x + look}" cy="${y + 1}" r="${r * 0.5}" fill="${INK}"/><circle cx="${x + look + r * 0.2}" cy="${y - r * 0.15}" r="${r * 0.17}" fill="#fff"/>`
  return e(x1) + e(x2)
}
export function sleepyEyes(x1: number, x2: number, y: number, w = 7) {
  const e = (x: number) => `<path d="M${x - w} ${y} Q${x} ${y + w * 0.7} ${x + w} ${y}" fill="none" ${S}/>`
  return e(x1) + e(x2)
}
export function smile(x: number, y: number, w = 8) {
  return `<path d="M${x - w} ${y} Q${x} ${y + w * 0.9} ${x + w} ${y}" fill="none" ${S}/>`
}
export function grin(x: number, y: number, w = 10) {
  return `<path d="M${x - w} ${y} Q${x} ${y + w * 1.2} ${x + w} ${y} Z" fill="#5a1a2e" ${S2}/><path d="M${x - w * 0.55} ${y + w * 0.32} L${x + w * 0.55} ${y + w * 0.32}" stroke="#fff" stroke-width="2.5"/>`
}
export function blush(x1: number, x2: number, y: number) {
  return `<ellipse cx="${x1}" cy="${y}" rx="5" ry="3" fill="#ff7aa8" opacity=".55"/><ellipse cx="${x2}" cy="${y}" rx="5" ry="3" fill="#ff7aa8" opacity=".55"/>`
}
export function shine(x: number, y: number, rx = 7, ry = 4, rot = -30) {
  return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".38" transform="rotate(${rot} ${x} ${y})"/>`
}
export function svg(inner: string, view = '0 0 120 120', title?: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" role="img"${title ? ` aria-label="${title.replace(/"/g, '')}"` : ' aria-hidden="true"'}>${inner}</svg>`
}

/** The standard crawler jumpsuit shoulders shared by every portrait (keeps proportions identical). */
export function shoulders(uniform: string) {
  return `<path d="M18 122 Q20 94 60 92 Q100 94 102 122 Z" fill="#2a2338" ${S}/>` +
    `<path d="M44 96 L60 110 L76 96" fill="none" stroke="${uniform}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M24 112 l10 -6 M30 116 l10 -6 M86 106 l10 6 M80 110 l10 6" stroke="#ffcc33" stroke-width="3"/>` +
    `<circle cx="60" cy="111" r="4.5" fill="${uniform}" ${S2}/>`
}
