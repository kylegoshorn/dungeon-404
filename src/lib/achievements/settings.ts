// Settings of the automatic achievements, stored inside the existing settings row (no migration). Everything starts off.
// Pure and safe for the browser.
import { SWITCHES } from './texts.ts'

export type AchievementSettings = {
  /** master switch */ on: boolean
  /** when it was last switched on. A quarter that ended before is never awarded afterwards. */ since: string | null
  /** One switch for each badge. A key that is present belongs to the automatic achievements, on or off; an absent key means nobody ever touched it. */ badges: Record<string, boolean>
  /** counts up with every change, so classes are looked at again */ version: number
  /** The approval for the quarterly badges of the next quarter. `from` is the quarter that was running then: only the change from that quarter to the next one can use it. */ next: { at: string; by: string | null; from: string } | null
  /** quarters whose badges were started, oldest first */ opened: { id: string; at: string }[]
}
export const OFF: AchievementSettings = { on: false, since: null, badges: {}, version: 0, next: null, opened: [] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const time = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null)
/** Damaged or unknown values can only switch something off, never on. Badges that are not active yet are dropped here too. */
export function normalizeAchievements(raw: unknown): AchievementSettings {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  const badges = (r.badges && typeof r.badges === 'object' && !Array.isArray(r.badges) ? r.badges : {}) as Record<string, unknown>
  const next = (r.next && typeof r.next === 'object' ? r.next : {}) as Record<string, unknown>, at = time(next.at)
  const opened = (Array.isArray(r.opened) ? r.opened : []).flatMap((x: unknown) => { const o = (x ?? {}) as Record<string, unknown>, when = time(o.at); return typeof o.id === 'string' && UUID.test(o.id) && when ? [{ id: o.id.toLowerCase(), at: when }] : [] })
  return {
    on: r.on === true, since: time(r.since),
    badges: Object.fromEntries(SWITCHES.filter(k => Object.hasOwn(badges, k)).map(k => [k, badges[k] === true])),
    version: Number.isSafeInteger(r.version) && (r.version as number) >= 0 ? r.version as number : 0,
    next: at && typeof next.from === 'string' && UUID.test(next.from) ? { at, by: typeof next.by === 'string' && UUID.test(next.by) ? next.by : null, from: next.from.toLowerCase() } : null,
    opened: [...new Map(opened.map(o => [o.id, o])).values()].slice(-24),
  }
}
type HasAchievements = { achievements: AchievementSettings }
/** The automatic achievements look after this badge. The older approval-based check then leaves it alone. */
export const managed = (cfg: HasAchievements, key: string) => Object.hasOwn(cfg.achievements.badges, key)
export const isOn = (a: AchievementSettings, key: string) => a.on && a.badges[key] === true
export const quarterOpened = (a: AchievementSettings, seasonId: string) => a.opened.some(o => o.id === seasonId)
