// Converts the approved starter library into rows for the `content` table.
import { RACES } from './races.ts'
import { CLASSES } from './classes.ts'
import { ITEMS } from './items.ts'
import { ACHIEVEMENTS } from './achievements.ts'
import { COMPANIONS, TITLES, FRAME_DEFS, BACKGROUND_DEFS, BOXES, FLOORS, BOSSES, EVENTS, DEPARTMENTS, ADS } from './world.ts'
import { PALETTES } from '../art/kit.ts'

export type ContentKind = 'race' | 'class' | 'item' | 'companion' | 'title' | 'frame' | 'background' | 'color' | 'achievement' | 'floor' | 'boss' | 'event' | 'box' | 'announcement' | 'ad' | 'department'
export type ContentRow = { id: string; kind: ContentKind; name: string; rarity: string | null; slot: string | null; description: string; data: Record<string, unknown>; sort_order: number }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50)

export function libraryRows(): ContentRow[] {
  const rows: ContentRow[] = []
  RACES.forEach((r, i) => rows.push({ id: r.id, kind: 'race', name: r.name, rarity: r.rarity, slot: null, description: r.blurb, sort_order: i, data: { art: r.id.replace(/^race-/, ''), lore: r.lore, ability: r.ability, abilityText: r.abilityText, unlock: r.unlock, colorable: !!r.colorable } }))
  CLASSES.forEach((c, i) => rows.push({ id: c.id, kind: 'class', name: c.name, rarity: c.rarity, slot: null, description: c.tagline, sort_order: i, data: { glyph: c.glyph, color: c.color, ability: c.ability, abilityText: c.abilityText, title: c.title, intro: c.intro, unlockLevel: c.unlockLevel ?? null } }))
  ITEMS.forEach((it, i) => rows.push({ id: it.id, kind: 'item', name: it.name, rarity: it.rarity, slot: it.slot, description: it.description, sort_order: i, data: { glyph: it.glyph, color: it.color, effect: it.effect } }))
  COMPANIONS.forEach((c, i) => rows.push({ id: c.id, kind: 'companion', name: c.name, rarity: c.rarity, slot: null, description: c.description, sort_order: i, data: { art: c.art, quips: c.quips } }))
  TITLES.forEach((t, i) => rows.push({ id: t.id, kind: 'title', name: t.name, rarity: t.rarity, slot: null, description: t.description, sort_order: i, data: {} }))
  FRAME_DEFS.forEach((f, i) => rows.push({ id: f.id, kind: 'frame', name: f.name, rarity: f.rarity, slot: null, description: f.description, sort_order: i, data: { art: f.art } }))
  BACKGROUND_DEFS.forEach((b, i) => rows.push({ id: b.id, kind: 'background', name: b.name, rarity: b.rarity, slot: null, description: b.description, sort_order: i, data: { art: b.art } }))
  Object.entries(PALETTES).forEach(([key, p], i) => rows.push({ id: `color-${key}`, kind: 'color', name: p.name, rarity: 'common', slot: null, description: `Uniform color: ${p.name}.`, sort_order: i, data: { key, hex: p.hex } }))
  ACHIEVEMENTS.forEach((a, i) => rows.push({ id: a.id, kind: 'achievement', name: a.name, rarity: a.rarity, slot: null, description: a.description, sort_order: i, data: { glyph: a.glyph, color: a.color, category: a.category, condition: a.condition, announce: a.announce, trigger: a.trigger, reward: a.reward ?? null } }))
  BOXES.forEach(b => rows.push({ id: b.id, kind: 'box', name: b.name, rarity: null, slot: null, description: b.description, sort_order: b.tier, data: { tier: b.tier, color: b.color, label: b.label, odds: b.odds } }))
  FLOORS.forEach(f => rows.push({ id: f.id, kind: 'floor', name: f.name, rarity: null, slot: null, description: f.intro, sort_order: f.number, data: { number: f.number, wall: f.wall, glow: f.glow, props: f.props, announce: f.announce, complete: f.complete, boss: f.boss } }))
  BOSSES.forEach((b, i) => rows.push({ id: b.id, kind: 'boss', name: b.name, rarity: null, slot: null, description: b.description, sort_order: i, data: { art: b.art, concept: b.concept, intro: b.intro, defeat: b.defeat } }))
  EVENTS.forEach((e, i) => rows.push({ id: e.id, kind: 'event', name: e.name, rarity: null, slot: null, description: e.announcement, sort_order: i, data: { glyph: e.glyph, color: e.color, objective: e.objective, mode: e.mode, goal: e.goal, reward: e.reward ?? null } }))
  DEPARTMENTS.forEach(([name, description], i) => rows.push({ id: `dept-${slug(name)}`, kind: 'department', name, rarity: null, slot: null, description, sort_order: i, data: {} }))
  ADS.forEach(([name, description], i) => rows.push({ id: `ad-${slug(name)}`, kind: 'ad', name, rarity: null, slot: null, description, sort_order: i, data: {} }))
  return rows
}

/** Kinds that appear in the Crawler Codex. */
export const CODEX_KINDS = ['race', 'class', 'item', 'companion', 'achievement', 'title', 'frame', 'background'] as const
/** Kinds that can drop from Compensation Boxes. */
export const LOOT_KINDS = ['item', 'companion', 'title', 'frame', 'background'] as const
