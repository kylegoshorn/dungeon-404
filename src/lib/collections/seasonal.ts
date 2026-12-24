// Five themed expansions, prepared but not active. Pure and client-safe.
//
// What makes an item part of an expansion: its content row says so (`content.data.collection = '<key>'`). No row does
// today, so nothing here can reach a loot box. The concepts below are a plan for artwork, not catalog rows.
//
// One rule protects every path (loot, crafting, grants, rewards, event prizes, lists and totals): a row that names a
// collection is available only while that collection is released. A name nobody knows counts as not released.
export type SeasonStatus = 'hidden' | 'preview' | 'released'
export type SeasonState = { status: SeasonStatus; /** School date (YYYY-MM-DD) from which a released collection opens. null: at once. */ releaseOn: string | null }
export type ConceptKind = 'headwear' | 'back' | 'companion' | 'artifact' | 'tool' | 'frame' | 'background' | 'aura' | 'platform'
export type Concept = { name: string; /** Painted preview, public/art/crawl/<art>.webp, once it is listed in premium-painted.ts. */ art: string; kind: ConceptKind; rarity: 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic'; look: string }
export type Expansion = { key: string; number: number; name: string; tagline: string; accent: string; glow: string; environment: string; concepts: readonly Concept[] }

export const EXPANSIONS: readonly Expansion[] = [
  { key: 'forgotten-infrastructure', number: 1, name: 'Forgotten Infrastructure', tagline: 'Ancient server rooms, still humming.', accent: '#e0a458', glow: '#58c7b8', environment: 'An abandoned underground server hall, brass cable trunks, moss on the racks, amber status lamps', concepts: [
    { name: 'Rackmount Helm', art: 'season-rackmount-helm', kind: 'headwear', rarity: 'rare', look: 'a rounded helmet built from a server chassis with a row of amber lights' },
    { name: 'Cable Loom Wings', art: 'season-wings-cable-loom', kind: 'back', rarity: 'epic', look: 'wings woven from bundled copper and teal cables' },
    { name: 'Rust Hound', art: 'season-comp-rust-hound', kind: 'companion', rarity: 'epic', look: 'a friendly mechanical dog of weathered brass with lamp eyes' },
    { name: 'The Last Backup', art: 'season-last-backup', kind: 'artifact', rarity: 'legendary', look: 'a glowing tape reel sealed in a brass case' },
    { name: 'Maintenance Lantern', art: 'season-maintenance-lantern', kind: 'tool', rarity: 'uncommon', look: 'an industrial lantern with a teal flame' },
    { name: 'Breaker Panel Frame', art: 'season-breaker-panel-frame', kind: 'frame', rarity: 'rare', look: 'a square border of riveted steel, switches and warning lamps' },
  ] },
  { key: 'neon-awakening', number: 2, name: 'Neon Awakening', tagline: 'The city woke up and chose pink.', accent: '#ff5fd0', glow: '#38e0ff', environment: 'A rain-washed neon city street at night, holographic signs without words, cyan and magenta light', concepts: [
    { name: 'Holo Visor', art: 'season-holo-visor', kind: 'headwear', rarity: 'rare', look: 'a curved holographic visor on a slim black band' },
    { name: 'Light-Trail Wings', art: 'season-light-trail-wings', kind: 'back', rarity: 'legendary', look: 'wings made of cyan and magenta light trails' },
    { name: 'Pixel Fox', art: 'season-comp-pixel-fox', kind: 'companion', rarity: 'epic', look: 'a small fox whose tail breaks into floating light cubes' },
    { name: 'Signal Prism', art: 'season-signal-prism', kind: 'artifact', rarity: 'epic', look: 'a floating prism splitting light into code-like streaks' },
    { name: 'Hologram Projector', art: 'season-hologram-projector', kind: 'tool', rarity: 'uncommon', look: 'a palm-sized projector showing a tiny rotating planet' },
    { name: 'Tube Light Frame', art: 'season-tube-light-frame', kind: 'frame', rarity: 'rare', look: 'a square border of bent neon tubes in cyan and pink' },
  ] },
  { key: 'frozen-firewall', number: 3, name: 'Frozen Firewall', tagline: 'Nothing gets through. Including heat.', accent: '#a8ecff', glow: '#5aa6ff', environment: 'A cavern of blue ice with a towering frozen wall of glowing hexagon shields', concepts: [
    { name: 'Icicle Crown', art: 'season-icicle-crown', kind: 'headwear', rarity: 'epic', look: 'a crown of clear ice points with a frosted silver band' },
    { name: 'Snowflake Mantle', art: 'season-snowflake-mantle', kind: 'back', rarity: 'rare', look: 'a white fur-trimmed cape with crystal snowflakes' },
    { name: 'Crystal Owl', art: 'season-comp-crystal-owl', kind: 'companion', rarity: 'legendary', look: 'a round owl carved from pale blue crystal' },
    { name: 'Heart of the Glacier', art: 'season-heart-of-the-glacier', kind: 'artifact', rarity: 'legendary', look: 'a faceted ice gem with a slow blue light inside' },
    { name: 'Frost Scanner', art: 'season-frost-scanner', kind: 'tool', rarity: 'uncommon', look: 'a handheld scanner covered in frost with a blue screen' },
    { name: 'Hexagon Shield Frame', art: 'season-frame-hexagon-shield', kind: 'frame', rarity: 'rare', look: 'a square border of icy hexagon plates' },
  ] },
  { key: 'rise-of-the-forge', number: 4, name: 'Rise of the Forge', tagline: 'Warm welcome. Very warm.', accent: '#ff9a3d', glow: '#ff4f2a', environment: 'A volcanic forge with rivers of molten metal, giant anvils and dragon-shaped bellows', concepts: [
    { name: 'Dragonsmith Helm', art: 'season-dragonsmith-helm', kind: 'headwear', rarity: 'legendary', look: 'an open-faced helm of dark steel with short dragon horns and glowing seams' },
    { name: 'Ember Wings', art: 'season-wings-ember', kind: 'back', rarity: 'legendary', look: 'dragon wings of dark metal with molten orange edges' },
    { name: 'Cinder Drake', art: 'season-comp-cinder-drake', kind: 'companion', rarity: 'epic', look: 'a tiny friendly dragon with coal-black scales and ember freckles' },
    { name: 'The First Gear', art: 'season-first-gear', kind: 'artifact', rarity: 'mythic', look: 'an ancient golden gear floating in a ring of sparks' },
    { name: 'Molten Mallet', art: 'season-molten-mallet', kind: 'tool', rarity: 'rare', look: 'a smith hammer with a glowing orange head' },
    { name: 'Anvil Frame', art: 'season-frame-anvil', kind: 'frame', rarity: 'epic', look: 'a square border of forged iron with molten cracks' },
  ] },
  { key: 'beyond-the-dungeon', number: 5, name: 'Beyond the Dungeon', tagline: 'Past the last floor there is more floor.', accent: '#b98bff', glow: '#7fe7ff', environment: 'A floating stone observatory among violet nebulae with a broken ring gate', concepts: [
    { name: 'Halo of Orbits', art: 'season-halo-of-orbits', kind: 'headwear', rarity: 'legendary', look: 'a slim ring with three tiny planets circling it' },
    { name: 'Nebula Wings', art: 'season-nebula-wings', kind: 'back', rarity: 'mythic', look: 'wings of violet nebula cloud dotted with stars' },
    { name: 'Star Jelly', art: 'season-comp-star-jelly', kind: 'companion', rarity: 'epic', look: 'a cheerful floating jellyfish filled with stars' },
    { name: 'Pocket Singularity', art: 'season-pocket-singularity', kind: 'artifact', rarity: 'mythic', look: 'a small dark sphere with a bright bent ring of light' },
    { name: 'Astrolabe Key', art: 'season-astrolabe-key', kind: 'tool', rarity: 'epic', look: 'a golden key whose handle is a working astrolabe' },
    { name: 'Constellation Frame', art: 'season-constellation-frame', kind: 'frame', rarity: 'legendary', look: 'a square border of dark glass with linked gold stars' },
  ] },
]
export const EXPANSION_KEYS = EXPANSIONS.map(e => e.key)
export const HIDDEN: SeasonState = { status: 'hidden', releaseOn: null }

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
export function normalizeCollections(raw: unknown): Record<string, SeasonState> {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  return Object.fromEntries(EXPANSION_KEYS.map(k => {
    const s = (Object.hasOwn(r, k) && r[k] && typeof r[k] === 'object' ? r[k] : {}) as Record<string, unknown>
    const bad = s.releaseOn != null && !(typeof s.releaseOn === 'string' && DAY.test(s.releaseOn))
    // A damaged date must never open a collection early.
    const status: SeasonStatus = !bad && (s.status === 'preview' || s.status === 'released') ? s.status : 'hidden'
    return [k, { status, releaseOn: bad ? null : (s.releaseOn as string | null | undefined) ?? null }]
  }))
}
const today = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Indiana/Indianapolis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
type HasCollections = { collections: Record<string, SeasonState> }
/** What students get right now: a released collection with a later date is still a preview. */
export function effectiveStatus(cfg: HasCollections, key: string, now = new Date()): SeasonStatus {
  const s = Object.hasOwn(cfg.collections, key) ? cfg.collections[key] : HIDDEN
  return s.status === 'released' && s.releaseOn && s.releaseOn > today(now) ? 'preview' : s.status
}
export const releasedCollections = (cfg: HasCollections, now = new Date()) => EXPANSION_KEYS.filter(k => effectiveStatus(cfg, k, now) === 'released')
/** The one rule. Rows without a collection (the whole current catalog) are always available. */
export function isAvailable(row: { data?: unknown }, cfg: HasCollections, now = new Date()) {
  const key = (row.data as Record<string, unknown> | null | undefined)?.collection
  return key == null || (typeof key === 'string' && releasedCollections(cfg, now).includes(key))
}
/** The same rule for SQL. `alias` and `param` are written in code, never user input. The parameter is releasedJson(cfg). */
export const availableSql = (alias: string, param: number) => `(${alias}.data->>'collection' is null or ${alias}.data->>'collection' in (select jsonb_array_elements_text($${param}::jsonb)))`
export const releasedJson = (cfg: HasCollections, now = new Date()) => JSON.stringify(releasedCollections(cfg, now))
