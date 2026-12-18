import { webpInfo } from './webp-info.ts'
// Generates docs/art-manifest.json and docs/art-prompts.md from the content library.
// Run: node --experimental-strip-types scripts/art-prompts.ts
// Nothing here calls an image service. It writes the prompts a person can paste into the image tool they choose.
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { RACES } from '../src/lib/content/races.ts'
import { CLASSES } from '../src/lib/content/classes.ts'
import { ITEMS } from '../src/lib/content/items.ts'
import { ACHIEVEMENTS } from '../src/lib/content/achievements.ts'
import { COMPANIONS, BOSSES, FLOORS, BOXES } from '../src/lib/content/world.ts'
import { WORLDS } from '../src/lib/worlds.ts'

/** Shared style bible. Every prompt starts from one of these so the whole set reads as one game. */
export const STYLE = {
  character: 'Original stylized sci-fi fantasy character art for a family-friendly classroom video game. Painterly 3D-render look, soft rim light, warm amber key light with cool violet fill, clean readable silhouette, expressive but friendly face, middle-school appropriate, no weapons drawn in aggression, no blood, no text, no logos, no watermark.',
  icon: 'Original inventory icon for a family-friendly classroom video game, single object centered, three-quarter view, painterly 3D-render look, crisp silhouette, soft studio light with a subtle rim of the rarity colour, transparent background, no text, no logos, no watermark.',
  scene: 'Original cinematic sci-fi environment concept art for a family-friendly classroom video game, wide establishing shot, volumetric light, atmospheric depth, rich but uncluttered composition with a clear dark area on the left third for overlaid UI text, no characters in the foreground, no text, no logos, no watermark.',
  card: 'Original collectible achievement card illustration for a family-friendly classroom video game, a single symbolic object or scene, centered emblem composition, painterly 3D-render look, dramatic but friendly lighting, no text, no numbers, no logos, no watermark.',
  avoid: 'Avoid: copyrighted characters or franchises (including Dungeon Crawler Carl), real brands, real people, realistic weapons, gore, horror, scary faces, photorealistic children, stock-photo look, text or lettering in the image.',
}

const RARITY_LIGHT: Record<string, string> = {
  common: 'neutral silver-grey rim light', uncommon: 'soft green rim light', rare: 'cool blue rim light',
  epic: 'violet rim light with faint sparkles', legendary: 'golden amber rim light with radiant god-rays', mythic: 'iridescent pink-gold rim light with floating particles',
}

type Asset = { id: string; group: string; name: string; path: string; status: 'bundled' | 'needed' | 'vector-final'; size: [number, number]; target: [number, number]; format: string; usage: string; prompt?: string; negative?: string }
const out: Asset[] = []
const has = (p: string) => existsSync('public' + p)

for (const r of RACES) {
  const path = `/art/crawl/${r.id}.webp`
  out.push({ id: r.id, group: 'Race portraits', name: r.name, path, status: has(path) ? 'bundled' : 'needed', size: [208, 208], target: [768, 768], format: 'WebP, transparent (RGBA)',
    usage: 'Crawler home hero portrait, race chooser, Codex, landing showcase.',
    prompt: `${STYLE.character} Full-body heroic portrait of an original "${r.name}" crawler, ${r.blurb} ${r.lore} Standing on an invisible ground plane, facing three-quarters toward the viewer, ${RARITY_LIGHT[r.rarity]}. Transparent background, character fills 85% of the frame height, centered.`,
    negative: STYLE.avoid })
}
// Character appearance (boy / girl character art). One portrait per race per appearance plus two recruit
// portraits: 62 slots. Class emblems, frames and equipment are layered on top by the app, so the
// 1,800 race × class × appearance combinations are never painted. Wired through APPEARANCE_PAINTED.
const APPEARANCE_WORDS = { boy: 'boy', girl: 'girl' } as const
for (const r of RACES) for (const [a, word] of Object.entries(APPEARANCE_WORDS)) {
  const path = `/art/crawl/${r.id}-${a}.webp`
  out.push({ id: `${r.id}-${a}`, group: 'Appearance portraits', name: `${r.name} (${word} character)`, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [768, 768], format: 'WebP, transparent (RGBA)',
    usage: `Crawler portrait when a student picks the ${word} character art (falls back to ${r.id}.webp until added).`,
    prompt: `${STYLE.character} Full-body heroic portrait of an original "${r.name}" crawler drawn as a ${word} character, age-appropriate for middle school, same outfit, pose, proportions, colours and framing as the shared ${r.name} portrait so the two appearances match as a pair. ${r.blurb} Standing on an invisible ground plane, facing three-quarters toward the viewer, ${RARITY_LIGHT[r.rarity]}. Transparent background, character fills 85% of the frame height, centered.`,
    negative: STYLE.avoid })
}
for (const [a, word] of Object.entries(APPEARANCE_WORDS)) {
  const path = `/art/crawl/crawler-recruit-${a}.webp`
  out.push({ id: `crawler-recruit-${a}`, group: 'Appearance portraits', name: `New recruit (${word} character)`, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [768, 768], format: 'WebP, transparent (RGBA)',
    usage: 'Portrait for a crawler with this appearance before a race is chosen (vector recruit art until added).',
    prompt: `${STYLE.character} Full-body portrait of an original new dungeon recruit drawn as a ${word} character, age-appropriate for middle school, wearing a charcoal standard-issue jumpsuit with hazard-yellow stripes and a friendly silver helmet with a dark visor, cheerful and ready. Facing three-quarters toward the viewer, neutral silver-grey rim light. Transparent background, character fills 85% of the frame height, centered.`,
    negative: STYLE.avoid })
}
for (const c of CLASSES) {
  const path = `/art/crawl/${c.id}.webp`
  out.push({ id: c.id, group: 'Class emblems', name: c.name, path, status: has(path) ? 'bundled' : 'needed', size: [140, 140], target: [512, 512], format: 'WebP (square, opaque dark backdrop allowed)',
    usage: 'Class badge on the crawler hero, class chooser, Codex.',
    prompt: `${STYLE.icon} A heraldic emblem object representing the class "${c.name}": ${c.tagline} Main colour ${c.color}, ${RARITY_LIGHT[c.rarity]}. Dark charcoal circular vignette background.`,
    negative: STYLE.avoid })
}
for (const f of FLOORS) {
  const w = WORLDS[Math.ceil(f.number / 3) - 1]
  const path = `/art/crawl/${f.id}.webp`
  out.push({ id: f.id, group: 'Week scenes', name: `Week ${f.number}: ${f.name}`, path, status: has(path) ? 'bundled' : 'needed', size: [416, 416], target: [1920, 1080], format: 'WebP, 16:9, opaque, ≤ 250 KB',
    usage: 'Crawler home stage backdrop and world map location for this week.',
    prompt: `${STYLE.scene} World ${w.number} "${w.name}" (${w.setting}). Week ${f.number}, "${f.name}": ${f.intro} Accent lighting ${f.glow}, base wall tone ${f.wall}. 16:9.`,
    negative: STYLE.avoid })
}
for (const w of WORLDS) {
  const path = `/art/crawl/world-${w.id}.webp`
  out.push({ id: `world-${w.id}`, group: 'World panoramas', name: `World ${w.number}: ${w.name}`, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [2560, 1080], format: 'WebP, 21:9, opaque, ≤ 350 KB',
    usage: 'World map header and world-transition cinematic.',
    prompt: `${STYLE.scene} Ultra-wide panorama of World ${w.number}, "${w.name}": ${w.setting}. ${w.summary} ${w.number === 1 ? 'An abandoned technology facility: dormant server halls, flickering amber work lights, cable trays, dusty terminals waking up.' : w.number === 2 ? 'Underground digital caverns: corrupted machinery half-buried in rock, glowing teal circuitry veins in the cave walls, data waterfalls.' : 'A monumental futuristic stronghold on a skyline: violet glass towers, floating walkways, a final citadel at the summit under an aurora.'} Dominant accent ${w.accent}. 21:9.`,
    negative: STYLE.avoid })
}
for (const b of BOSSES) {
  const path = `/art/crawl/${b.id}.webp`
  out.push({ id: b.id, group: 'Boss portraits', name: b.name, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [1024, 1024], format: 'WebP, transparent (RGBA)',
    usage: 'Boss encounter card, world map boss node, boss announcement.',
    prompt: `${STYLE.character} An original comedic boss monster, "${b.name}": ${b.description} It represents the classroom concept "${b.concept}". Imposing but silly, more bureaucratic than scary, dramatic low-angle lighting with a coloured backlight. Transparent background, centered.`,
    negative: STYLE.avoid })
}
for (const c of COMPANIONS) {
  const path = `/art/crawl/${c.id}.webp`
  out.push({ id: c.id, group: 'Companions', name: c.name, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [512, 512], format: 'WebP, transparent (RGBA)',
    usage: 'Companion beside the crawler hero, Codex, loot reveal.',
    prompt: `${STYLE.character} A small, lovable original companion creature, "${c.name}": ${c.description} Cute proportions, big readable silhouette, ${RARITY_LIGHT[c.rarity]}. Transparent background, centered.`,
    negative: STYLE.avoid })
}
for (const i of ITEMS) {
  const path = `/art/crawl/${i.id}.webp`
  out.push({ id: i.id, group: `Equipment (${i.slot})`, name: i.name, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [256, 256], format: 'WebP, transparent (RGBA)',
    usage: 'Inventory, loadout slots, loot reveal, Codex.',
    prompt: `${STYLE.icon} "${i.name}", a ${i.slot}: ${i.description} Main colour ${i.color}, ${RARITY_LIGHT[i.rarity]}.`,
    negative: STYLE.avoid })
}
for (const a of ACHIEVEMENTS) {
  const path = `/art/crawl/${a.id}.webp`
  out.push({ id: a.id, group: 'Achievement cards', name: a.name, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [600, 840], format: 'WebP, 5:7 portrait, opaque',
    usage: 'Collectible achievement card face (art window only; the frame, name and rarity are drawn by the app).',
    prompt: `${STYLE.card} Achievement "${a.name}" (${a.category}): ${a.description} Symbolised by a ${a.glyph.replace(/-/g, ' ')} motif in ${a.color}, ${RARITY_LIGHT[a.rarity]}. 5:7 portrait.`,
    negative: STYLE.avoid })
}
for (const b of BOXES) {
  out.push({ id: b.id, group: 'Loot containers', name: b.name, path: 'src/components/game-art.tsx (LootCrate)', status: 'vector-final', size: [0, 0], target: [0, 0], format: 'SVG component', usage: 'Loot room, home loot cache, reveal sequence.' })
}
for (const k of ['copper', 'jade', 'crystal']) {
  out.push({ id: `keycard-${k}`, group: 'Keycards', name: `${k[0].toUpperCase()}${k.slice(1)} keycard`, path: 'src/components/game-art.tsx (Keycard)', status: 'vector-final', size: [0, 0], target: [0, 0], format: 'SVG component', usage: 'Crawler home instruments, profile.' })
}
out.push({ id: 'hall-monitor', group: 'H.A.L.L.', name: 'H.A.L.L. Monitor (8 moods)', path: 'src/components/hall-avatar.tsx', status: 'vector-final', size: [0, 0], target: [0, 0], format: 'SVG component', usage: 'Transmission panel, landing, crawler home.',
  prompt: `Optional painted variant, one image per mood (neutral, amused, excited, disappointed, suspicious, shocked, malfunctioning, dramatic). ${STYLE.character} An original retro-futuristic monitor robot head called H.A.L.L.: a rounded charcoal CRT housing with an amber trim line, a single antenna with a glowing tip, side vents, a dark glass screen showing two simple glowing eyes and a mouth line in the mood colour. Expression: <mood>. Transparent background, square, centered.`,
  negative: STYLE.avoid })

// Sprint 12 · Hall of Legends: weekly award plaque emblems and the Hall banner (ids are stable; app art hook not yet wired).
const AWARD_ART: [string, string, string][] = [
  ['effort', 'Exceptional effort', 'a brass employee-of-the-week plaque with a glowing gear and a laurel ring'],
  ['creativity', 'Creativity', 'a paint-splashed holographic palette orbiting a lightbulb made of stained glass'],
  ['improvement', 'Improvement', 'a staircase of glowing crystal steps rising toward a small sunrise'],
  ['collaboration', 'Collaboration', 'two friendly robot hands assembling one glowing puzzle piece'],
  ['problem-solving', 'Problem-solving', 'a brass key turning inside a floating circuit-board maze'],
  ['contribution', 'Positive classroom contribution', 'a warm lantern lighting up a cozy server-room campfire circle'],
  ['academic', 'Academic accomplishment', 'an open glowing codebook with a small trophy rising out of its pages'],
  ['custom', 'Certified Legend', 'a golden wall plaque with a star-shaped bolt and a ribbon seal (no text)'],
]
for (const [id, name, motif] of AWARD_ART) {
  const path = `/art/crawl/award-${id}.webp`
  out.push({ id: `award-${id}`, group: 'Weekly award emblems', name, path, status: has(path) ? 'bundled' : 'needed', size: [0, 0], target: [512, 512], format: 'WebP, transparent (RGBA)',
    usage: 'Hall of Legends plaques, Weekly Awards desk, crawler trophy shelf.',
    prompt: `${STYLE.icon} Weekly award emblem for "${name}": ${motif}. Brass and amber materials, golden amber rim light with radiant god-rays, reads clearly at 64 px.`,
    negative: STYLE.avoid })
}
out.push({ id: 'hall-of-legends-banner', group: 'Hall of Legends', name: 'Hall of Legends banner', path: '/art/crawl/hall-of-legends.webp', status: has('/art/crawl/hall-of-legends.webp') ? 'bundled' : 'needed', size: [0, 0], target: [2560, 900], format: 'WebP, ≤350 KB, opaque',
  usage: 'Hero backdrop of /crawler/legends, /crawler/leaderboards and /crawler/showcase (CSS gradient until painted).',
  prompt: `${STYLE.scene} A grand underground corporate trophy hall inside a sci-fi dungeon: dark stone arches, rows of empty brass plaques and lit glass display cases, warm amber spotlights, violet ambient haze, a polished floor reflecting the light. Empty of people. 2560×900.`,
  negative: STYLE.avoid })

for (const asset of out) {
  if (asset.path.startsWith('/art/') && has(asset.path)) {
    const info = webpInfo(readFileSync('public' + asset.path))
    asset.size = [info.width, info.height]
  }
}

mkdirSync('docs', { recursive: true })
writeFileSync('docs/art-manifest.json', JSON.stringify(out, null, 2) + '\n')

const groups = [...new Set(out.map(a => a.group))]
let md = `# Dungeon 404 · image-generation prompts\n\nGenerated by \`scripts/art-prompts.ts\` from the content library — do not edit by hand; re-run the script after content changes.\n\nEvery prompt is original and family-friendly. Paste the **Prompt** and add the **Avoid** line as a negative prompt (or append it, if your tool has no negative field). Save the result at the listed path at the target size; the app picks up a file at that path with no code change for race portraits, class emblems and week scenes. Other groups need their id added to \`ADDED_PAINTED\` in \`src/lib/art/painted.ts\` (see ART_MANIFEST.md).\n\n**Avoid (all prompts):** ${STYLE.avoid}\n\n`
for (const g of groups) {
  const rows = out.filter(a => a.group === g)
  md += `## ${g} (${rows.length})\n\n`
  for (const a of rows) {
    md += `### ${a.name}\n- id: \`${a.id}\` · path: \`${a.path}\` · status: **${a.status}** · target: ${a.target[0] ? `${a.target[0]}×${a.target[1]}` : 'vector'} · ${a.format}\n`
    if (a.prompt) md += `\n> ${a.prompt}\n`
    md += '\n'
  }
}
writeFileSync('docs/art-prompts.md', md)
const count = (s: string) => out.filter(a => a.status === s).length
console.log(`${out.length} assets · bundled ${count('bundled')} · vector-final ${count('vector-final')} · needed ${count('needed')}`)
