// The paintings that are really in the game. Written by `scripts/premium/equip-import.py integrate`, which only takes
// paintings that passed every check and that a person approved. Empty means: no equipped painting exists yet.
import type { EquippedArt } from './equipped.ts'

export const EQUIPPED_LIST: EquippedArt = {}
