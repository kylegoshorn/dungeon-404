// Classroom sound policy storage. No migration: the student-device switch is the existing
// classroom_presentation.quiet (migration 006, read by the student feed), and the full three-way choice is an
// audited event (audit_log), the same pattern as the classroom phase. A class with no recorded choice keeps
// its earlier behavior: quiet → Mute everybody, otherwise Allow student audio.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit } from '../game/engine.ts'
import { presentationReady, classroomQuiet, setClassroomQuiet } from '../classroom-presentation.ts'
import { isAudioMode, studentsQuiet, type AudioMode } from './audio-model.ts'
export * from './audio-model.ts'

export async function classroomAudio(q: Queryable, classroomId: string): Promise<AudioMode> {
  const quiet = await classroomQuiet(q, classroomId)
  const [r] = await q.query(`select metadata->>'mode' as mode from audit_log where action='classroom.audio' and entity_type='classroom' and entity_id=$1 order by created_at desc, id desc limit 1`, [classroomId])
  // The quiet column is authoritative for student devices; an older direct quiet toggle overrides a stale choice.
  if (r && isAudioMode(r.mode) && studentsQuiet(r.mode) === quiet) return r.mode
  return quiet ? 'mute' : 'students'
}

/** One action for one class or every authorized class. */
export async function setClassroomAudio(q: Queryable, user: SessionUser, classroomIds: string[], mode: unknown) {
  if (!['teacher', 'admin'].includes(user.role)) throw Error('Staff authorization required')
  if (!isAudioMode(mode)) throw Error('Choose a sound setting')
  if (!Array.isArray(classroomIds) || !classroomIds.length || classroomIds.length > 40) throw Error('Choose at least one class')
  if (!(await presentationReady(q))) throw Error('Migration 006_classroom_quiet.sql required')
  for (const id of [...new Set(classroomIds)]) {
    await assertClassroom(q, user, id)
    await setClassroomQuiet(q, user, id, studentsQuiet(mode))
    await audit(q, user.id, 'classroom.audio', 'classroom', id, { mode })
  }
  return { mode, count: new Set(classroomIds).size }
}
