// Sprint 19 · Classroom phase (Before class → Bell Work → Instruction → … → Cleanup).
// Teacher-controlled only: nothing advances automatically, and the Bell Work clock and Mission Timer
// are never touched. No new table: each transition is an audited event (audit_log, migration 001) and
// the current phase is the latest transition for the class today (school time). A new day starts at
// "Before class".
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit } from '../game/engine.ts'
import { schoolDate } from '../season/calendar.ts'

import { PHASE_LABEL, isPhase, type Phase } from './phase-labels.ts'
export { PHASES, PHASE_LABEL, isPhase, type Phase } from './phase-labels.ts'

export async function currentPhase(q: Queryable, classroomId: string, now = new Date()): Promise<{ phase: Phase; since: string | null }> {
  const [r] = await q.query(`select metadata->>'phase' as phase, created_at from audit_log
    where action='classroom.phase' and entity_type='classroom' and entity_id=$1 and created_at >= ($2::date::timestamp at time zone 'America/Indiana/Indianapolis')
    order by created_at desc, id desc limit 1`, [classroomId, schoolDate(now)])
  return r && isPhase(r.phase) ? { phase: r.phase, since: new Date(r.created_at).toISOString() } : { phase: 'before', since: null }
}

export async function setPhase(q: Queryable, user: SessionUser, classroomId: string, phase: unknown) {
  if (!['teacher', 'admin'].includes(user.role)) throw new Error('Staff authorization required')
  await assertClassroom(q, user, classroomId)
  if (!isPhase(phase)) throw new Error('Unknown classroom phase')
  const before = await currentPhase(q, classroomId)
  if (before.phase !== phase) await audit(q, user.id, 'classroom.phase', 'classroom', classroomId, { phase, from: before.phase })
  return { phase, label: PHASE_LABEL[phase] }
}
