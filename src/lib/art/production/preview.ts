// What a preview may call a picture. Pure, so a test can check that unfinished work is never called finished.
import { EQUIPPED, equippedFiles, type EquippedArt } from '../stage/equipped.ts'
import { FLOATING } from '../stage/equipped.ts'

export const LABELS = {
  approved: 'Approved production artwork',
  validated: 'Validated new artwork',
  unfinished: 'Unfinished artwork (badge shown)',
  concept: 'Concept preview',
  badge: 'Equipment badge fallback',
} as const
export type Label = keyof typeof LABELS
/** Slots whose item has to be painted for one character. Everything else is one independent picture for all. */
export const WORN = ['headwear', 'accessory', 'tool'] as const
export type PreviewItem = { id: string; kind: string; name: string; slot: string | null; rarity: string | null; data: Record<string, unknown>; /** A planned seasonal picture, not a live item. */ concept?: boolean }

export function labelFor(item: PreviewItem, slot: string, portrait: string | null, o: { queued: readonly string[]; painted: (id: string) => boolean; staged?: EquippedArt }): Label {
  if (item.concept) return 'concept'
  const worn = (WORN as readonly string[]).includes(slot) || (slot === 'artifact' && !FLOATING.includes(item.id))
  if (!worn) return o.painted(item.id) ? 'approved' : 'badge'
  if (equippedFiles(portrait, item.id, EQUIPPED)) return 'approved'
  if (o.staged && equippedFiles(portrait, item.id, o.staged)) return 'validated'
  return o.queued.includes(`${portrait}__${item.id}`) ? 'unfinished' : 'badge'
}
/** The live registry with staged paintings on top. Never changes the live one. */
export const withStaged = (staged: EquippedArt = {}): EquippedArt => Object.fromEntries([...new Set([...Object.keys(EQUIPPED), ...Object.keys(staged)])].map(p => {
  const a = Object.hasOwn(EQUIPPED, p) ? EQUIPPED[p] : undefined, b = Object.hasOwn(staged, p) ? staged[p] : undefined
  return [p, { ...(a?.bare || b?.bare ? { bare: true as const } : {}), items: { ...b?.items, ...a?.items } }]
}))
