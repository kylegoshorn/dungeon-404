// Auras and platforms: optional looks unlocked by level, stored in students.prefs like the portrait borders.
// They are not content rows and not an equipment slot, so they need no migration and can never appear in loot.
import { paintedArt } from '../painted.ts'
export type Effect = { key: string; name: string; level: number; color: string; accent: string; image?: string }
/** The painting for an aura or platform once it is bundled; without it the character stage draws the effect with CSS. */
const paint = (kind: 'aura' | 'platform', list: Effect[]): readonly Effect[] => list.map(e => ({ ...e, image: paintedArt(`${kind}-${e.key}`) }))
export const AURAS = paint('aura', [
  { key: 'none', name: 'No aura', level: 1, color: '#7d7692', accent: '#7d7692' },
  { key: 'data-stream', name: 'Data Stream', level: 3, color: '#38e0ff', accent: '#3f6bff' },
  { key: 'ember-glow', name: 'Ember Glow', level: 6, color: '#ff9a3d', accent: '#ff4f2a' },
  { key: 'frost-field', name: 'Frost Field', level: 9, color: '#a8ecff', accent: '#5aa6ff' },
  { key: 'arcane-current', name: 'Arcane Current', level: 12, color: '#b98bff', accent: '#ff5fd0' },
  { key: 'legendary-radiance', name: 'Legendary Radiance', level: 16, color: '#ffd76a', accent: '#ff9a3d' },
])
export const PLATFORMS = paint('platform', [
  { key: 'none', name: 'No platform', level: 1, color: '#7d7692', accent: '#7d7692' },
  { key: 'server-dais', name: 'Server Dais', level: 4, color: '#38e0ff', accent: '#3f6bff' },
  { key: 'floating-rune-stone', name: 'Floating Rune Stone', level: 7, color: '#b98bff', accent: '#ff5fd0' },
  { key: 'glacier-pedestal', name: 'Glacier Pedestal', level: 10, color: '#a8ecff', accent: '#5aa6ff' },
  { key: 'forge-anvil-stage', name: 'Forge Stage', level: 13, color: '#ff9a3d', accent: '#ff4f2a' },
  { key: 'legendary-stage', name: 'Legendary Stage', level: 17, color: '#ffd76a', accent: '#ff9a3d' },
])
