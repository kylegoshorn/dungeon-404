// Crawler appearance: an avatar art preference chosen by the student (boy or girl character art).
// It is stored as students.prefs.avatarAppearance. It is not personal or demographic information:
// nothing infers it from names or records, nothing outside the portrait art reads it, and it never
// changes abilities, statistics, loot, equipment, achievements, XP or access to any race or class.
import { S, S2, INK, eyes, smile, shine, shoulders } from './kit.ts'

export const APPEARANCES = ['boy', 'girl'] as const
export type Appearance = (typeof APPEARANCES)[number]
export const APPEARANCE_LABEL: Record<Appearance, string> = { boy: 'Boy', girl: 'Girl' }
export const PREF_KEY = 'avatarAppearance'

export const isAppearance = (v: unknown): v is Appearance => v === 'boy' || v === 'girl'

/** The student's saved appearance, or null if they have not chosen one. Never guessed. */
export function appearanceFromPrefs(prefs: unknown): Appearance | null {
  const v = (prefs as Record<string, unknown> | null | undefined)?.[PREF_KEY]
  return isAppearance(v) ? v : null
}

const HAIR = '#5a3a2a'
const helmet = (c: string) =>
  `<circle cx="60" cy="54" r="32" fill="#d9dfea" ${S}/>` +
  `<path d="M34 52 Q60 38 86 52 L84 70 Q60 80 36 70 Z" fill="#26304a" ${S}/>` +
  `<path d="M40 52 Q60 43 80 52" stroke="${c}" stroke-width="3" fill="none" opacity=".9"/>` +
  eyes(50, 70, 60, 6) + smile(60, 69, 6) +
  `<rect x="54" y="20" width="12" height="8" rx="3" fill="${c}" ${S2}/>` + shine(45, 38, 9, 4)

/**
 * Vector fallback portraits for a crawler who has an appearance but no race portrait yet (the
 * standard recruit). Same jumpsuit, helmet and proportions for both; only the hairstyle differs.
 */
const RECRUITS: Record<Appearance, (c: string) => string> = {
  boy: c => shoulders(c) +
    `<rect x="52" y="82" width="16" height="12" fill="#2a2338" ${S}/>` +
    `<path d="M30 62 Q26 72 32 80 L38 74 Z" fill="${HAIR}" ${S2}/><path d="M90 62 Q94 72 88 80 L82 74 Z" fill="${HAIR}" ${S2}/>` +
    helmet(c) +
    `<path d="M40 30 l5 -9 l4 8 l5 -10 l4 9 l5 -10 l4 10 l5 -9 l4 8" fill="${HAIR}" ${S2}/>`,
  girl: c => shoulders(c) +
    `<path d="M28 50 Q18 86 30 104 Q40 108 44 96 L40 60 Z" fill="${HAIR}" ${S}/>` +
    `<path d="M92 50 Q102 86 90 104 Q80 108 76 96 L80 60 Z" fill="${HAIR}" ${S}/>` +
    `<rect x="52" y="82" width="16" height="12" fill="#2a2338" ${S}/>` +
    helmet(c) +
    `<path d="M36 34 Q60 18 84 34 Q72 28 60 30 Q48 28 36 34 Z" fill="${HAIR}" ${S2}/>` +
    `<circle cx="84" cy="34" r="5" fill="${c}" ${S2}/>`,
}

export function recruitSvg(appearance: Appearance, color: string) {
  return RECRUITS[appearance](color)
}
export { INK }
