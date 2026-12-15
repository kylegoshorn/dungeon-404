// Student identity minimization (migration 013). Dungeon 404 stores, for a student: a random account
// UUID, a crawler name, a hashed sign-in code, grade/period (through the classroom), and a first name +
// last initial. It must not store school-issued IDs, full surnames, student e-mail addresses, Canvas user
// IDs or SIS identifiers. Pure helpers plus one schema check; no network access.
import type { Queryable } from './db.ts'
import { GameError } from './game/engine.ts'

/** True once migration 013 is present and no legacy opt-out row exists (tests of the legacy workflow only). */
export async function identityMinimized(q: Queryable): Promise<boolean> {
  const [c] = await q.query<{ ok: boolean }>(`select exists(select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'students' and column_name = 'first_name') as ok`)
  if (!c?.ok) return false
  const [p] = await q.query<{ legacy_identity: boolean }>('select legacy_identity from identity_policy where id')
  return !p?.legacy_identity
}

const FIRST = /^[\p{L}\p{M}]+(?:[ '’.-][\p{L}\p{M}]+)*$/u

/** "maría-josé" → "María-José"; keeps the student's own capitalization when it is already mixed case. */
export function cleanFirstName(v: string): string {
  const s = v.normalize('NFC').trim().replace(/\s+/gu, ' ')
  if (!s || [...s].length > 40 || !FIRST.test(s)) throw new GameError('First name: letters only (spaces, hyphens and apostrophes allowed), up to 40 characters')
  const mixed = s !== s.toLowerCase() && s !== s.toUpperCase()
  return mixed ? s : s.toLowerCase().replace(/(^|[ '’.-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase())
}

/** One uppercase letter, without a period: "o." → "O". Refuses anything longer (never a surname). */
export function cleanLastInitial(v: string): string {
  const s = v.normalize('NFC').trim().replace(/\.$/, '')
  const chars = [...s]
  if (chars.length !== 1 || !/^\p{L}$/u.test(s)) throw new GameError('Last initial: exactly one letter (not the full last name)')
  return s.toUpperCase()
}

/** The display form stored in students.real_name for minimized students: "Ana R." */
export const minimalName = (first: string, initial: string) => `${first} ${initial}.`

/**
 * Temporary adapter for the existing FICTIONAL demo roster only (legacy full names). Never used for a
 * non-demo account: production names come only from the structured columns.
 */
export function demoNameParts(name: string) {
  const parts = name.trim().split(/\s+/u)
  const first = parts[0] ?? ''
  const initial = [...(parts.at(-1) ?? '')][0]?.toUpperCase() ?? ''
  if (parts.length < 2 || !/^[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*$/u.test(first) || !/^\p{Lu}$/u.test(initial)) {
    throw new GameError('A fictional roster name needs teacher review')
  }
  return { firstName: first[0].toUpperCase() + first.slice(1), lastInitial: initial }
}

/** Structured name when present; the demo adapter only for demo accounts; otherwise refuse (no guessing). */
export function exportName(s: { firstName?: string | null; lastInitial?: string | null; realName: string; isDemo: boolean }) {
  if (s.firstName && s.lastInitial) return { firstName: s.firstName, lastInitial: s.lastInitial }
  if (s.isDemo) return demoNameParts(s.realName)
  throw new GameError('A student has no structured first name and last initial yet. Review the roster before exporting.')
}
