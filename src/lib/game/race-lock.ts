// A confirmed race stays for the rest of the academic quarter.
//
// The quarter is the active row of `seasons`: school-wide, one at a time, with a name and dates, and started only by the
// quarterly transition (src/lib/season/authority.ts). The device clock, XP and level are never consulted.
// The lock is students.prefs.raceLock = { season, race }. It counts only while `season` is the active quarter, so a new
// quarter opens the choice for everyone without touching a single student row. No migration is needed, prefs is written
// only by server code, and every change happens under the student's row lock.
import type { Queryable, Row } from '../db.ts'
import { j } from '../db.ts'

export type RaceLock = { season: string; race: string }
/** Used while no quarter is active (a fresh installation): the lock then ends when the first quarter starts. */
const NO_QUARTER = 'none'

export async function activeQuarter(q: Queryable) {
  const [s] = await q.query<{ id: string; name: string; ends_on: string }>(`select id::text, name, ends_on::text from seasons where status = 'active' limit 1`)
  return s ?? null
}
export const quarterKey = (quarter: { id: string } | null) => quarter?.id ?? NO_QUARTER

export function raceLock(prefs: unknown): RaceLock | null {
  const v = (prefs as Record<string, unknown> | null | undefined)?.raceLock as Partial<RaceLock> | undefined
  return v && typeof v.season === 'string' && typeof v.race === 'string' ? { season: v.season, race: v.race } : null
}
/** Locked = this student confirmed their current race in this quarter. */
export function raceLocked(s: Row, quarter: { id: string } | null) {
  const lock = raceLock(s.prefs)
  return Boolean(s.race_id && lock && lock.season === quarterKey(quarter))
}
export async function saveRaceLock(q: Queryable, studentId: string, raceId: string, quarter: { id: string } | null) {
  await q.query(`update students set prefs = prefs || jsonb_build_object('raceLock', $2::jsonb) where user_id = $1`, [studentId, j({ season: quarterKey(quarter), race: raceId })])
}
export async function clearRaceLock(q: Queryable, studentId: string) {
  await q.query(`update students set prefs = prefs - 'raceLock' where user_id = $1`, [studentId])
}
