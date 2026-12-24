// Collection progress and permanent completion. Completion is recorded once in students.prefs.collectionsCompleted and
// is never taken away, whatever happens to the catalog later. Nothing is awarded for it: no XP, no loot, no grade.
import type { Queryable } from '../db.ts'
import { CORE_SETS } from './core.ts'
import { EXPANSIONS, availableSql, releasedJson, type SeasonState } from './seasonal.ts'

export const COMPLETED_PREF = 'collectionsCompleted'
export type SetRule = { key: string; name: string; tagline: string; ids: readonly string[] }
export type SetProgress = { key: string; name: string; tagline: string; owned: number; total: number; complete: boolean; completedOn: string | null }

export function completedMap(prefs: unknown): Record<string, string> {
  const m = (prefs as Record<string, unknown> | null | undefined)?.[COMPLETED_PREF]
  return m && typeof m === 'object' && !Array.isArray(m) ? Object.fromEntries(Object.entries(m).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}
}
/** `published`: ids that can be collected now. A retired item nobody can get any more does not block a collection. */
export function progressOf(set: SetRule, owned: ReadonlySet<string>, published: ReadonlySet<string>, prefs: unknown): SetProgress {
  const needed = set.ids.filter(id => published.has(id) || owned.has(id)), have = needed.filter(id => owned.has(id)).length
  const on = completedMap(prefs)[set.key] ?? null
  return { key: set.key, name: set.name, tagline: set.tagline, owned: have, total: needed.length, complete: on !== null || (needed.length > 0 && have === needed.length), completedOn: on }
}
type Row = { id: string; collection: string | null }
/** Core collections plus every released expansion that has items. */
export function setsFor(rows: readonly Row[]): SetRule[] {
  const seasonal = EXPANSIONS.map(e => ({ key: e.key, name: e.name, tagline: e.tagline, ids: rows.filter(r => r.collection === e.key).map(r => r.id) })).filter(s => s.ids.length)
  return [...CORE_SETS, ...seasonal]
}
/** Called after an item is added, inside the same transaction. Records newly completed collections and returns their names. */
export async function recordCompletions(q: Queryable, studentId: string, contentId: string, cfg: { collections: Record<string, SeasonState> }, defaults: readonly string[]): Promise<string[]> {
  const [item] = await q.query<{ collection: string | null }>(`select data->>'collection' as collection from content where id = $1`, [contentId])
  if (!item) return []
  const rows = await q.query<Row>(`select c.id, c.data->>'collection' as collection from content c where c.status = 'published' and c.kind in ('item','companion','title','frame','background') and ${availableSql('c', 1)}`, [releasedJson(cfg)])
  const sets = setsFor(rows).filter(s => item.collection ? s.key === item.collection : s.ids.includes(contentId))
  if (!sets.length) return []
  const [s] = await q.query<{ prefs: unknown }>('select prefs from students where user_id = $1', [studentId])
  const owned = new Set([...defaults, ...(await q.query<{ content_id: string }>('select content_id from inventory where student_id = $1', [studentId])).map(r => r.content_id)])
  const published = new Set(rows.map(r => r.id)), done = completedMap(s?.prefs)
  const fresh = sets.filter(set => !Object.hasOwn(done, set.key) && progressOf(set, owned, published, s?.prefs).complete)
  if (!fresh.length) return []
  const now = new Date().toISOString()
  await q.query(`update students set prefs = prefs || jsonb_build_object($2::text, coalesce(prefs->$2::text, '{}'::jsonb) || $3::jsonb), updated_at = now() where user_id = $1`, [studentId, COMPLETED_PREF, JSON.stringify(Object.fromEntries(fresh.map(f => [f.key, now])))])
  return fresh.map(f => f.name)
}
