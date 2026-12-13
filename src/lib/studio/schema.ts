// Content Studio validation. Every field a teacher (or a generator, or an AI draft) supplies is
// checked here before it reaches the database. Art is chosen ONLY from existing trusted art keys and
// validated hex colors, so content can never inject markup into the SVG renderer.
import { PORTRAITS } from '../art/portraits.ts'
import { GLYPH_NAMES } from '../art/glyphs.ts'
import { COMPANION_ART } from '../art/companions.ts'
import { FRAMES, BACKGROUNDS, BOSS_ART } from '../art/scenes.ts'
import { RARITIES } from '../art/kit.ts'

export const STUDIO_KINDS = ['race', 'class', 'item', 'companion', 'title', 'frame', 'background', 'achievement', 'event', 'boss', 'ad'] as const
export type StudioKind = typeof STUDIO_KINDS[number]
export const KIND_LABEL: Record<string, string> = { race: 'Race', class: 'Class', item: 'Item', companion: 'Companion', title: 'Title', frame: 'Profile frame', background: 'Background', achievement: 'Achievement', event: 'Classroom event', boss: 'Boss', ad: 'Corporate ad' }
export const ID_PREFIX: Record<string, string> = { race: 'race', class: 'class', item: 'item', companion: 'comp', title: 'title', frame: 'frame', background: 'bg', achievement: 'ach', event: 'event', boss: 'boss', ad: 'ad' }

export const ART_KEYS = {
  portrait: Object.keys(PORTRAITS),
  glyph: GLYPH_NAMES,
  companion: Object.keys(COMPANION_ART),
  frame: Object.keys(FRAMES),
  background: Object.keys(BACKGROUNDS),
  boss: Object.keys(BOSS_ART),
}
export const SLOTS = ['headwear', 'accessory', 'tool', 'artifact'] as const
export const ACH_CATEGORIES = ['Participation', 'Academic improvement', 'Assignment completion', 'Problem-solving', 'Typing practice', 'Positive classroom habits', 'Level progression', 'Collection milestones', 'Seasonal completion', 'Classroom collaboration']
export const TRIGGERS = ['teacher', 'level', 'boxes', 'collection', 'objectives', 'boss', 'event', 'craft', 'race', 'class', 'companion', 'equip', 'title'] as const

export class StudioError extends Error {}
const HEX = /^#[0-9a-fA-F]{6}$/
const text = (v: unknown, max: number, field: string, min = 0) => {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim() : ''
  if (s.length < min) throw new StudioError(`${field} is required`)
  return s.slice(0, max)
}
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb)
const int = (v: unknown, min: number, max: number, fb: number) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : fb }
const hex = (v: unknown, fb: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fb)

export type StudioInput = { kind: string; name: unknown; rarity?: unknown; slot?: unknown; description?: unknown; data?: Record<string, unknown> }
export type CleanContent = { kind: StudioKind; name: string; rarity: string | null; slot: string | null; description: string; data: Record<string, unknown> }

export function cleanContent(input: StudioInput): CleanContent {
  const kind = oneOf(input.kind, STUDIO_KINDS, 'item')
  if (input.kind !== kind) throw new StudioError('Unknown content type')
  const d = input.data ?? {}
  const name = text(input.name, 90, 'Name', 2)
  const hasRarity = !['event', 'boss', 'ad'].includes(kind)
  const rarity = hasRarity ? oneOf(input.rarity, RARITIES, 'common') : null
  const slot = kind === 'item' ? oneOf(input.slot, SLOTS, 'accessory') : null
  const description = text(input.description, 600, 'Description', kind === 'ad' ? 2 : 0)
  let data: Record<string, unknown> = {}
  switch (kind) {
    case 'race': {
      const u = (d.unlock ?? {}) as Record<string, unknown>
      const unlock = u.type === 'level' ? { type: 'level', level: int(u.level, 2, 20, 6) } : { type: 'starter' }
      data = { art: oneOf(d.art, ART_KEYS.portrait, 'human'), lore: text(d.lore, 600, 'Lore'), ability: text(d.ability, 60, 'Ability'), abilityText: text(d.abilityText, 240, 'Ability text'), unlock, colorable: !!d.colorable }
      break
    }
    case 'class':
      data = { glyph: oneOf(d.glyph, ART_KEYS.glyph, 'sparkle'), color: hex(d.color, '#8b5cf6'), ability: text(d.ability, 60, 'Ability'), abilityText: text(d.abilityText, 240, 'Ability text'), title: text(d.title, 60, 'Title'), intro: text(d.intro, 300, 'Intro'), unlockLevel: d.unlockLevel ? int(d.unlockLevel, 5, 20, 12) : null }
      break
    case 'item':
      data = { glyph: oneOf(d.glyph, ART_KEYS.glyph, 'sparkle'), color: hex(d.color, '#8b5cf6'), effect: text(d.effect, 200, 'Effect'), lootable: d.lootable !== false }
      break
    case 'companion': {
      const quips = Array.isArray(d.quips) ? d.quips.map(q => text(q, 120, 'Quip')).filter(Boolean).slice(0, 8) : []
      data = { art: oneOf(d.art, ART_KEYS.companion, Object.keys(COMPANION_ART)[0]), quips, lootable: d.lootable !== false }
      break
    }
    case 'title': data = { lootable: d.lootable !== false }; break
    case 'frame': data = { art: oneOf(d.art, ART_KEYS.frame, 'standard-issue'), lootable: d.lootable !== false }; break
    case 'background': data = { art: oneOf(d.art, ART_KEYS.background, 'holding-cell'), lootable: d.lootable !== false }; break
    case 'achievement': {
      const t = (d.trigger ?? {}) as Record<string, unknown>
      const type = oneOf(t.type, TRIGGERS, 'teacher')
      const trigger: Record<string, unknown> = { type }
      if (type === 'level') trigger.level = int(t.level, 2, 100, 5)
      if (['boxes', 'collection', 'objectives'].includes(type)) trigger.count = int(t.count, 1, 500, 5)
      data = { glyph: oneOf(d.glyph, ART_KEYS.glyph, 'star'), color: hex(d.color, '#ffd23f'), category: oneOf(d.category, ACH_CATEGORIES, 'Participation'), condition: text(d.condition, 200, 'Unlock condition', 3), announce: text(d.announce, 300, 'Announcement'), trigger, reward: typeof d.reward === 'string' && /^[a-z0-9-]{3,64}$/.test(d.reward) ? d.reward : null }
      break
    }
    case 'event':
      data = { glyph: oneOf(d.glyph, ART_KEYS.glyph, 'megaphone'), color: hex(d.color, '#ff8a1f'), objective: text(d.objective, 300, 'Objective', 3), mode: d.mode === 'individual' ? 'individual' : 'collective', goal: int(d.goal, 1, 10000, 20), reward: typeof d.reward === 'string' && /^[a-z0-9-]{3,64}$/.test(d.reward) ? d.reward : null }
      break
    case 'boss':
      data = { art: oneOf(d.art, ART_KEYS.boss, 'bug-king'), concept: text(d.concept, 120, 'Concept'), intro: text(d.intro, 300, 'Intro'), defeat: text(d.defeat, 300, 'Defeat line') }
      break
    case 'ad': data = {}; break
  }
  return { kind, name, rarity, slot, description, data }
}

export function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'entry'
}
