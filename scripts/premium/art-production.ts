// Writes the artwork queue and its documents from the one source in src/lib/art/production/. Run after changing it:
//   node --experimental-strip-types scripts/premium/art-production.ts        (--check: only say whether they are up to date)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { EXPANSIONS } from '../../src/lib/collections/seasonal.ts'
import { CONFLICTS, FAMILY_NAME, FIT_SLOTS, PORTRAIT_IDS, compatOf, type Family } from '../../src/lib/art/production/compat.ts'
import { PRIORITIES, QUEUE, type Job } from '../../src/lib/art/production/queue.ts'
import { libraryRows } from '../../src/lib/content/library.ts'

const files = new Map<string, string>(), NOTE = '<!-- Written by scripts/premium/art-production.ts. Change src/lib/art/production/ and run it again. -->\n'
const cell = (s: string) => s.replace(/\|/g, '/')
const table = (head: string[], rows: (string | number)[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.map(c => cell(String(c))).join(' | ')} |`)].join('\n')
const batches = (jobs: readonly Job[]) => [...Map.groupBy(jobs, j => j.batch)]
const KIND = (j: Job) => j.type === 'equipped' ? 'fitted painting' : 'independent, works for everyone'

files.set('art-production/queue.json', JSON.stringify({ about: 'Written by scripts/premium/art-production.ts. Read by the importer and the Artwork Production Center.', jobs: QUEUE }, null, 1) + '\n')

const head = libraryRows().filter(r => r.slot === 'headwear').length, FIT = { own: 'paint', adapted: 'paint, adapted', badge: 'badge' }, full = PORTRAIT_IDS.map(p => compatOf(p)!)
const orders = (p: string) => QUEUE.filter(j => j.type === 'equipped' && j.portrait === p).length
files.set('docs/art-production/COMPATIBILITY.md', `# Compatibility matrix
${NOTE}
All ${full.length} painted character portraits. Each race was judged by looking at both its boy and girl painting.

- **paint**: this kind of equipment can be painted for this character.
- **paint, adapted**: possible with a special opening or shape (ears, antennae, horns).
- **badge**: it cannot look natural, so the approved equipment badge stays.

## Can two portraits share a painting?
Measured on the finished portraits by comparing head outline and colors.

${table(['Pair', 'Result', 'Decision'], [
  ['Boy and girl of the same race (30 pairs)', 'Head outlines overlap only 62 to 97 %, and hair or clothes differ on every pair', 'No. Each needs its own painting.'],
  ['Slime boy: Adventurer, Vanguard, Champion', 'Same head in the same place, no shift', 'Yes. One helmet painting serves all four. The importer checks this again for every painting.'],
  ['Slime boy: Ascended', 'A ribbon was added', 'No. Badge until painted.'],
  ['Two different races', 'Different size, angle and head shape', 'No, never.'],
  ['Shoulders-up pictures (30)', 'Shown only until a student picks an appearance', 'Badge. Not worth painting.'],
])}

The other 29 races have no separate evolution pictures: they keep the same portrait at every stage, so their equipment keeps working.

## Body families
${table(['Family', 'Races'], Object.entries(FAMILY_NAME).map(([k, n]) => [n, [...new Set(full.filter(c => c.family === k as Family && c.race).map(c => c.race!.replace('race-', '').replaceAll('-', ' ')))].join(', ')]))}

**There is no canine race.** The nearest head shape is Raccoonfolk. Catfolk is the only feline race.

## When two pieces meet
${table(['Pair', 'Problem', 'Rule'], CONFLICTS.map(c => [c.pair, c.problem, c.rule]))}

## Why this scales
A complete portrait for every outfit would mean every combination of pieces. Instead each piece is its own transparent layer, painted once for one character:

- One hat for one character is one painting, and it works together with every cape, artifact, frame, companion, aura, platform and background.
- Even so, all ${head} live headwear items for 60 boy and girl portraits would be ${(head * 60).toLocaleString('en-US')} paintings. That is not a sensible goal. The queue orders the pieces that matter most, and the badge covers the rest.
- Companions, floating artifacts, frames, backgrounds, auras and platforms are independent: painted once, they work for all characters.

## Every portrait
${table(['Portrait', 'Family', ...FIT_SLOTS.map(s => ({ headwear: 'Hats', back: 'Wings, capes', neck: 'Neck, chest', face: 'Glasses', hand: 'Held tools' })[s]), 'Already painted on it', 'Note', 'In the queue'],
  full.map(c => [`\`${c.portrait}\``, FAMILY_NAME[c.family], ...FIT_SLOTS.map(s => FIT[c.fit[s]]), c.look === 'shared' ? '' : [c.wears[c.look as 'boy' | 'girl'], c.wears.both].filter(w => w !== 'nothing').join('; ') || 'nothing', c.shares ? `Uses the hats painted for \`${c.shares}\`.` : c.note, orders(c.portrait) || '']))}
`)

files.set('docs/art-production/QUEUE.md', `# Artwork production queue
${NOTE}
${QUEUE.length} pictures are planned. **Only the first ${QUEUE.filter(j => j.priority === 1).length} should be made now.** The exact prompt, reference pictures and rules for each one are in its folder of \`dungeon-404-chatgpt-art-production-kit.zip\` and in the Artwork Production Center.

${table(['Priority', 'What', 'Pictures', 'Really needed?', 'Why'], PRIORITIES.map(p => { const n = QUEUE.filter(j => j.priority === p.n); return [p.n, p.name, n.length, { 1: 'Yes, first', 2: 'Yes, after the pilot', 3: 'Yes, after the pilot', 4: 'Optional', 5: 'No', 6: 'Only when a season is approved' }[p.n], p.why] }))}

**Fitted paintings** belong to one character: ${QUEUE.filter(j => j.type === 'equipped').length}. **Independent pictures** work for everyone: ${QUEUE.filter(j => j.type === 'object').length}.

Stay with badges on purpose: Astronaut Helmet and Flaming Helmet (they cover the face), all held tools (every hand would need repainting), and every character marked "badge" in the [compatibility matrix](COMPATIBILITY.md).

${PRIORITIES.filter(p => QUEUE.some(j => j.priority === p.n)).map(p => `## Priority ${p.n}: ${p.name}\n\n${batches(QUEUE.filter(j => j.priority === p.n)).map(([b, jobs]) => `### ${b} (${jobs.length} ${jobs.length === 1 ? 'picture' : 'pictures'}, ${KIND(jobs[0])})\n\n${jobs[0].note ? jobs[0].note + '\n\n' : ''}${table(['File to deliver', 'Item', 'Item ID', 'Character', 'Size', 'Goes to'], jobs.map(j => [`\`${j.file}\``, j.itemName, `\`${j.item}\``, j.type === 'equipped' ? `\`${j.portrait}\`` : 'all', `${j.width} x ${j.height}`, `\`${j.destination}\``]))}`).join('\n\n')}`).join('\n\n')}

## Rules for every picture
**Fitted paintings:** ${QUEUE.find(j => j.type === 'equipped')!.criteria.join('; ')}.

**Independent pictures:** ${QUEUE.find(j => j.type === 'object')!.criteria.join('; ')}.

Transparency: a fitted painting or object may arrive with a truly transparent background or on flat blue (0, 60, 255). Backgrounds have no transparency.
`)

for (const e of EXPANSIONS) {
  const jobs = QUEUE.filter(j => j.type === 'object' && j.season === e.key)
  files.set(`docs/art-production/seasons/${e.key}.md`, `# ${e.name}: artwork list
${NOTE}
Season ${e.number}. ${e.tagline} **Hidden. Nothing here is a live item, and no loot, price or probability depends on it.**

The previews are finished pictures at small size. The list below orders larger final versions. Order them only when this season is approved. Progress is tracked in the Artwork Production Center (filter: ${e.name}).

${table(['Picture', 'Kind', 'Rarity', 'Preview now', 'File to deliver', 'Size'], jobs.map((j, i) => [j.itemName, e.concepts[i]?.kind ?? 'scene', j.rarity, `\`${e.concepts[i]?.art ?? 'season-' + e.key}.webp\``, `\`${j.file}\``, `${j.width} x ${j.height}`]))}

Before this season can open, each planned item also needs a published content row with \`collection: ${e.key}\`. That is a separate decision. Hats, wings and tools also need fitted paintings, or they appear as badges.
`)
}
let stale = 0
for (const [f, text] of files) {
  let now = ''; try { now = readFileSync(f, 'utf8') } catch { /* new file */ }
  if (now === text) continue
  stale++; if (process.argv.includes('--check')) console.error('out of date:', f)
  else { mkdirSync(f.slice(0, f.lastIndexOf('/')), { recursive: true }); writeFileSync(f, text) }
}
console.log(`${QUEUE.length} jobs, ${files.size} files, ${stale} ${process.argv.includes('--check') ? 'out of date' : 'written'}`)
if (stale && process.argv.includes('--check')) process.exitCode = 1
