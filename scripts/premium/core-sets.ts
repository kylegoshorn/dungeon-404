// One-time generator of the frozen lists in src/lib/collections/core.ts. The lists are fixed on purpose: adding content
// later must never change what "complete" meant.
import { libraryRows } from '../../src/lib/content/library.ts'
const sets: [string, string, string, (r: { kind: string; slot: string | null }) => boolean][] = [
  ['headwear', 'Questionable Headwear', 'Hats, helmets and crowns.', r => r.kind === 'item' && r.slot === 'headwear'],
  ['accessories', 'Corporate Accessories', 'Capes, pins, ties and things that jingle.', r => r.kind === 'item' && r.slot === 'accessory'],
  ['tools', 'Field Tools', 'Equipment that probably passed inspection.', r => r.kind === 'item' && r.slot === 'tool'],
  ['artifacts', 'Dungeon Artifacts', 'Objects Accounting cannot explain.', r => r.kind === 'item' && r.slot === 'artifact'],
  ['familiars', 'Loyal Familiars', 'Companions on the payroll.', r => r.kind === 'companion'],
  ['frames', 'Portrait Frames', 'Borders with ambitions.', r => r.kind === 'frame'],
  ['backdrops', 'Portrait Backdrops', 'Places to stand dramatically.', r => r.kind === 'background'],
  ['titles', 'Official Titles', 'Words that go near your name.', r => r.kind === 'title'],
]
const rows = libraryRows()
console.log(`// The original catalog as eight collections. Written once by scripts/premium/core-sets.ts, then frozen: new content never
// joins a core collection, so nobody can lose a completed one. No rewards are attached, only progress.
export type CoreSet = { key: string; name: string; tagline: string; ids: readonly string[] }
export const CORE_SETS: readonly CoreSet[] = [
${sets.map(([k, n, t, f]) => `  { key: '${k}', name: '${n}', tagline: '${t}', ids: [\n${rows.filter(f).map(r => `    '${r.id}',`).join('\n')}\n  ] },`).join('\n')}
]`)
