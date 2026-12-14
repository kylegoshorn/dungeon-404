// Pure: the device-storage scope for one crawler in one season. H.A.L.L. history and played-memory live
// under this id, so crawlers sharing a device (or one crawler across seasons) never see each other's cache.
// Two independent 32-bit hashes, so no raw user id appears in storage key names.
import { hash } from './script.ts'

export function scopeFor(userId: string, seasonId: string | null) {
  const season = seasonId ?? 'none'
  return hash(`${userId}|${season}`).toString(36) + hash(`${season}|${userId}`).toString(36)
}
