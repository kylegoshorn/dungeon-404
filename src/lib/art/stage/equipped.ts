// Equipped character artwork. This is NOT inventory artwork: an inventory picture shows an object on its own, an equipped
// picture is painted for one character, on that character's body, in that character's light. Only equipped pictures may be
// drawn on a character. Everything else is shown as a small equipment badge.
//
// Files: public/art/equipped/<portrait id>/
//   body.webp           the portrait without its own cap or hair on top; used while painted headwear is worn (`bare`)
//   <item id>.webp      the part in front of the character
//   <item id>-back.webp the part behind the character (the far side of a cape, wings)
// Item pictures use one shared canvas, a little larger than the portrait, so tall hats and wings have room (CANVAS).
// scripts/premium/equip-import.py makes and checks these files. How to order the paintings: docs/art-production/README.md.
import { EQUIPPED_LIST } from './equipped-list.ts'

export type EquippedItem = { front?: true; back?: true }
export type EquippedPortrait = { bare?: true; items: Readonly<Record<string, EquippedItem>> }
export type EquippedArt = Readonly<Record<string, EquippedPortrait>>

/** What is painted onto which character. The importer writes the list (equipped-list.ts); it is empty until paintings are made and approved. */
export const EQUIPPED: EquippedArt = EQUIPPED_LIST

/** The item canvas compared with the portrait, in portrait widths: a 768 px portrait sits at (128, 224) on a 1024 px canvas. */
export const CANVAS = { left: -128 / 768, top: -224 / 768, width: 1024 / 768 } as const

/** Magical things that hover on purpose. Everyday artifacts (a mug, a pizza slice) keep their badge. */
export const FLOATING: readonly string[] = [
  'item-the-sacred-chicken-nugget', 'item-the-missing-semicolon', 'item-orb-of-mild-foresight', 'item-eye-of-the-hall-monitor',
  'item-heart-of-the-dungeon', 'item-the-first-commit',
]

export function equippedFiles(portrait: string | null, item: string, all: EquippedArt = EQUIPPED) {
  const own = portrait && Object.hasOwn(all, portrait) ? all[portrait] : undefined, art = own && Object.hasOwn(own.items, item) ? own.items[item] : undefined
  if (!own || !art) return null
  const at = `/art/equipped/${portrait}/`
  return { front: art.front && `${at}${item}.webp`, back: art.back && `${at}${item}-back.webp`, body: own.bare && `${at}body.webp` }
}
/** Would this item appear on the character itself (true), or as a badge (false)? */
export const onCharacter = (portrait: string | null, item: string) => FLOATING.includes(item) || !!equippedFiles(portrait, item)
