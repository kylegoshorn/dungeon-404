// Pacing-guide onboarding status (simplified teacher experience). Read-only; uses the existing curriculum tables.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { curriculumReady } from './import.ts'

export type PacingSetup = { available: boolean; uploaded: boolean; applied: boolean; planned: number; classes: number; complete: boolean }

/** Where the teacher is in: upload → review → apply grades → class pacing plans → Today's Classroom. */
export async function pacingSetup(q: Queryable, user: SessionUser, classIds: string[]): Promise<PacingSetup> {
  if (!(await curriculumReady(q))) return { available: false, uploaded: false, applied: false, planned: 0, classes: classIds.length, complete: false }
  const [r] = await q.query<{ uploaded: boolean; applied: boolean; planned: number }>(
    `select exists (select 1 from curriculum_imports where owner_id = $1 and status <> 'discarded') as uploaded,
            exists (select 1 from curriculum_items where owner_id = $1 and retired_at is null) as applied,
            (select count(*)::int from pacing_plans where classroom_id = any($2::uuid[])) as planned`, [user.id, classIds])
  const applied = Boolean(r.applied)
  return { available: true, uploaded: Boolean(r.uploaded) || applied, applied, planned: r.planned, classes: classIds.length, complete: applied && r.planned > 0 }
}
