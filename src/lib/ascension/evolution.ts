/** Pure appearance selection. It never grants XP, changes ownership, or writes student data. */
export const EVOLUTION_STAGES = [
  { id: 'initiate', minLevel: 1 },
  { id: 'adventurer', minLevel: 5 },
  { id: 'vanguard', minLevel: 10 },
  { id: 'champion', minLevel: 15 },
  { id: 'ascended', minLevel: 20 },
] as const

export type EvolutionStage = typeof EVOLUTION_STAGES[number]['id']
export type AppearanceVariant = 'boy' | 'girl'
export type AppearanceEntry = {
  raceId: string
  variant: AppearanceVariant
  stage: EvolutionStage
  /** Optional future visual theme, independent of equipped items. */
  loadout?: string
  path: string
  availability: 'available' | 'upcoming' | 'retired'
  /** Optional additional requirement. Never permits an earlier stage unlock. */
  minLevel?: number
}

const rank = (stage: EvolutionStage) => EVOLUTION_STAGES.findIndex(s => s.id === stage)
const unlocked = (stage: EvolutionStage, level: number) => EVOLUTION_STAGES[rank(stage)].minLevel <= level

export function stageForLevel(level: number): EvolutionStage {
  const safe = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1
  return [...EVOLUTION_STAGES].reverse().find(s => safe >= s.minLevel)!.id
}

/**
 * Prefer the chosen unlocked stage, otherwise the highest unlocked stage.
 * If its art is missing, fall back through earlier available art, then to the
 * caller's existing approved base portrait. A theme never replaces the base
 * unless explicitly requested, and cannot expose unavailable future art.
 */
export function resolveEvolutionAppearance(
  entries: readonly AppearanceEntry[],
  input: { raceId: string; variant: AppearanceVariant; level: number; fallbackPath: string; requestedStage?: EvolutionStage; loadout?: string },
): { path: string; stage: EvolutionStage; fallback: boolean } {
  const level = Number.isFinite(input.level) ? Math.max(1, Math.floor(input.level)) : 1
  const current = stageForLevel(level)
  const target = input.requestedStage && rank(input.requestedStage) >= 0 && unlocked(input.requestedStage, level)
    ? input.requestedStage : current
  const candidates = entries.filter(e =>
    e.raceId === input.raceId && e.variant === input.variant &&
    e.availability === 'available' && e.path.trim() !== '' &&
    rank(e.stage) >= 0 && rank(e.stage) <= rank(target) &&
    unlocked(e.stage, level) && (e.minLevel ?? 1) <= level &&
    (!e.loadout || e.loadout === input.loadout)
  ).sort((a, b) => rank(b.stage) - rank(a.stage) ||
    Number(b.loadout === input.loadout && !!b.loadout) - Number(a.loadout === input.loadout && !!a.loadout))
  const found = candidates[0]
  return found
    ? { path: found.path, stage: found.stage, fallback: found.stage !== target }
    : { path: input.fallbackPath, stage: 'initiate', fallback: true }
}
