// Teacher-configurable game rules. Defaults mirror the existing OASIS classroom rules exactly
// (levels, keys, quick XP amounts, project help policy) so balance matches real classroom XP.

import { DEFAULT_PREMIUM, normalizePremium, type PremiumFlags } from '../premium/flags.ts'
import { normalizeCollections, type SeasonState } from '../collections/seasonal.ts'
import { normalizeAchievements, OFF, type AchievementSettings } from '../achievements/settings.ts'

export type GameConfig = {
  levelThresholds: number[]
  quickXp: number[]
  bulkXp: number[]
  maxCustomXp: number
  keycards: Record<'copper' | 'jade' | 'crystal', { label: string; xp: number; box: string }>
  raceUnlockLevel: number
  classUnlockLevel: number
  /** 2 = these unlock levels were saved after the launch policy (race at 1, class at 3). See normalizeConfig. */
  unlockPolicy: number
  identityChangeCooldownDays: number
  levelBox: string
  milestoneBoxes: Record<string, string>
  salvage: Record<string, number>
  craftCost: Record<string, number>
  freeHelps: number
  deductionPerExtraHelp: number
  rankingsDefault: boolean
  companionQuips: boolean
  ai: { enabled: boolean; monthlyRequestLimit: number; model: string }
  expectations: string[]
  gradeCategories: { name: string; weight: number; gameLabel: string }[]
  xpReasons: string[]
  broadcastSuggestions: boolean
  /** Optional premium presentation switches (lib/premium/flags.ts). */
  premium: PremiumFlags
  /** Release state of the themed expansions (lib/collections/seasonal.ts). Every one starts hidden. */
  collections: Record<string, SeasonState>
  /** Automatic achievements (lib/achievements). Everything starts off. Changed only by lib/achievements/control.ts. */
  achievements: AchievementSettings
}

export const DEFAULT_CONFIG: GameConfig = {
  // Copied from OASIS src/lib/levels.ts — 20 levels, max at 1090 XP.
  levelThresholds: [0, 45, 90, 135, 180, 225, 275, 325, 375, 425, 475, 525, 590, 655, 720, 785, 850, 930, 1010, 1090],
  quickXp: [1, 2, 5, 10], // OASIS seating-chart tap amounts
  bulkXp: [2, 5, 10, 25],
  maxCustomXp: 100, // OASIS custom tap limit
  keycards: {
    copper: { label: 'Copper Keycard', xp: 100, box: 'box-corporate-appreciation' }, // OASIS: one-time +100 XP per key
    jade: { label: 'Jade Keycard', xp: 100, box: 'box-questionably-authorized' },
    crystal: { label: 'Crystal Keycard', xp: 100, box: 'box-executive' },
  },
  raceUnlockLevel: 1,
  classUnlockLevel: 3,
  unlockPolicy: 2,
  identityChangeCooldownDays: 7,
  levelBox: 'box-standard',
  milestoneBoxes: { '5': 'box-slightly-better', '10': 'box-corporate-appreciation', '15': 'box-questionably-authorized', '20': 'box-absolutely-unnecessary' },
  salvage: { common: 5, uncommon: 10, rare: 20, epic: 40, legendary: 80, mythic: 150 },
  craftCost: { common: 20, uncommon: 40, rare: 80, epic: 160, legendary: 320, mythic: 600 },
  freeHelps: 3, // OASIS FREE_HELPS
  deductionPerExtraHelp: 1,
  rankingsDefault: false,
  companionQuips: true,
  ai: { enabled: false, monthlyRequestLimit: 0, model: 'claude-opus-5-5' },
  expectations: [
    'Bell work is completed within three minutes after the bell.',
    'Typing.com practice averages three minutes per school day (15 minutes per week).',
    'Pay attention during instruction.',
    'Attempt problems independently before requesting assistance.',
    'Projects, mini-challenges and quizzes remain academic activities.',
    'Academic grades remain separate from cosmetic game rewards.',
  ],
  gradeCategories: [
    { name: 'Projects', weight: 40, gameLabel: 'Boss Encounters' },
    { name: 'Mini-challenges', weight: 40, gameLabel: 'Side Quests' },
    { name: 'Quizzes', weight: 20, gameLabel: 'Corporate Evaluations' },
  ],
  premium: DEFAULT_PREMIUM,
  collections: normalizeCollections(null),
  achievements: OFF,
  broadcastSuggestions: false, // Broadcast Room: optional, moderated student song suggestions
  xpReasons: ['Bell work', 'Participation', 'Typing practice', 'Helping a classmate', 'Focused work', 'Great question', 'Mini-challenge', 'Project milestone'],
}

const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v)
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback
}

/** The whole default configuration is written to the database at setup, so an existing database still holds the former
 *  default class unlock level. A stored value equal to its former default, saved before the launch policy, follows the new
 *  default; a level an administrator chose, or saves again now, is kept. This needs no database change. */
export const FORMER_UNLOCKS = { class: 5 } as const

/** Merge stored settings over defaults, validating every field so bad data can never break the game. */
export function normalizeConfig(raw: unknown): GameConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<GameConfig>
  const d = DEFAULT_CONFIG
  const thresholds = Array.isArray(r.levelThresholds) && r.levelThresholds.length >= 2 && r.levelThresholds.length <= 100 &&
    r.levelThresholds.every((n, i, a) => Number.isInteger(n) && n >= 0 && (i === 0 ? n === 0 : n > a[i - 1])) ? r.levelThresholds : d.levelThresholds
  const unlock = (v: unknown, former: number, now: number) => r.unlockPolicy !== 2 && Number(v) === former ? now : int(v, 1, 100, now)
  const amounts = (v: unknown, fb: number[]) => Array.isArray(v) && v.length >= 1 && v.length <= 8 && v.every(n => Number.isInteger(n) && n >= 1 && n <= 500) ? v as number[] : fb
  const keycards = { ...d.keycards }
  for (const k of ['copper', 'jade', 'crystal'] as const) {
    const kc = r.keycards?.[k]
    if (kc) keycards[k] = { label: typeof kc.label === 'string' && kc.label.length <= 40 ? kc.label : d.keycards[k].label, xp: int(kc.xp, 0, 500, d.keycards[k].xp), box: typeof kc.box === 'string' ? kc.box : d.keycards[k].box }
  }
  return {
    ...d,
    levelThresholds: thresholds,
    quickXp: amounts(r.quickXp, d.quickXp),
    bulkXp: amounts(r.bulkXp, d.bulkXp),
    maxCustomXp: int(r.maxCustomXp, 1, 500, d.maxCustomXp),
    keycards,
    raceUnlockLevel: 1, // every race is open from level 1; a stored former value is ignored
    classUnlockLevel: unlock(r.classUnlockLevel, FORMER_UNLOCKS.class, d.classUnlockLevel),
    unlockPolicy: d.unlockPolicy,
    identityChangeCooldownDays: int(r.identityChangeCooldownDays, 0, 365, d.identityChangeCooldownDays),
    levelBox: typeof r.levelBox === 'string' ? r.levelBox : d.levelBox,
    milestoneBoxes: r.milestoneBoxes && typeof r.milestoneBoxes === 'object' ? r.milestoneBoxes : d.milestoneBoxes,
    salvage: { ...d.salvage, ...(r.salvage ?? {}) },
    craftCost: { ...d.craftCost, ...(r.craftCost ?? {}) },
    freeHelps: int(r.freeHelps, 0, 50, d.freeHelps),
    deductionPerExtraHelp: int(r.deductionPerExtraHelp, 0, 100, d.deductionPerExtraHelp),
    rankingsDefault: typeof r.rankingsDefault === 'boolean' ? r.rankingsDefault : d.rankingsDefault,
    companionQuips: typeof r.companionQuips === 'boolean' ? r.companionQuips : d.companionQuips,
    ai: { enabled: r.ai?.enabled === true, monthlyRequestLimit: int(r.ai?.monthlyRequestLimit, 0, 10000, 0), model: typeof r.ai?.model === 'string' && /^[a-z0-9.-]{3,60}$/.test(r.ai.model) ? r.ai.model : d.ai.model },
    expectations: Array.isArray(r.expectations) && r.expectations.every(s => typeof s === 'string') ? r.expectations.slice(0, 20) : d.expectations,
    gradeCategories: Array.isArray(r.gradeCategories) ? r.gradeCategories : d.gradeCategories,
    broadcastSuggestions: r.broadcastSuggestions === true,
    premium: normalizePremium(r.premium),
    collections: normalizeCollections(r.collections),
    achievements: normalizeAchievements(r.achievements),
    xpReasons: Array.isArray(r.xpReasons) && r.xpReasons.every(s => typeof s === 'string') ? r.xpReasons.slice(0, 20) : d.xpReasons,
  }
}

export function levelFromXp(xp: number, thresholds: number[]) {
  const safe = Math.max(0, Math.floor(Number(xp) || 0))
  let level = 1
  for (let i = thresholds.length - 1; i >= 0; i--) if (safe >= thresholds[i]) { level = i + 1; break }
  return level
}

export function levelProgress(xp: number, thresholds: number[]) {
  const level = levelFromXp(xp, thresholds)
  const max = level >= thresholds.length
  const floor = thresholds[level - 1]
  const next = max ? floor : thresholds[level]
  return { level, max, floor, next, into: xp - floor, needed: max ? 0 : next - xp, pct: max ? 100 : Math.round(((xp - floor) / (next - floor)) * 100) }
}
