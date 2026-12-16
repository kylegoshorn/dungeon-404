// Pacing-guide onboarding status (simplified teacher experience). Read-only; uses the existing curriculum tables.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { curriculumReady } from './import.ts'

type Cls = { id: string; name: string }
export type PacingSetup = { available: boolean; uploaded: boolean; applied: boolean; planned: number; classes: number; missing: Cls[]; complete: boolean }

/**
 * Where the teacher is in: upload → review → apply grades → a pacing plan for EVERY class period → Today's Classroom.
 * Setup is complete only when the guide is applied and every one of the teacher's class periods has its own plan.
 */
export async function pacingSetup(q: Queryable, user: SessionUser, classes: Cls[]): Promise<PacingSetup> {
  const list = classes.map(c => ({ id: String(c.id), name: String(c.name) }))
  if (!(await curriculumReady(q))) return { available: false, uploaded: false, applied: false, planned: 0, classes: list.length, missing: list, complete: false }
  const [r] = await q.query<{ uploaded: boolean; applied: boolean; planned: string[] }>(
    `select exists (select 1 from curriculum_imports where owner_id = $1 and status <> 'discarded') as uploaded,
            exists (select 1 from curriculum_items where owner_id = $1 and retired_at is null) as applied,
            coalesce((select array_agg(classroom_id::text) from pacing_plans where classroom_id = any($2::uuid[])), '{}') as planned`, [user.id, list.map(c => c.id)])
  const done = new Set(r.planned ?? [])
  const missing = list.filter(c => !done.has(c.id))
  const applied = Boolean(r.applied)
  return { available: true, uploaded: Boolean(r.uploaded) || applied, applied, planned: list.length - missing.length, classes: list.length, missing, complete: applied && list.length > 0 && missing.length === 0 }
}
