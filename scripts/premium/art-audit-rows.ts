// Prints the live collectibles for scripts/premium/art-audit.py. Read only.
import { LOOT_KINDS, libraryRows } from '../../src/lib/content/library.ts'
console.log(JSON.stringify(libraryRows().filter(r => (LOOT_KINDS as readonly string[]).includes(r.kind)).map(({ id, kind, name, slot, rarity }) => ({ id, kind, name, slot, rarity }))))
