'use server'
// Check for Understanding (teacher) / Live Checkpoint (student) actions.
// Teachers: staff session + ownership of the classroom/question, one transaction each, audited.
// Students: act only on their own record; the student id always comes from the session.
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import { assertClassroom } from '@/lib/access'
import { isUuid, validateConfig, timerSeconds } from '@/lib/cfu/model'
import {
  prepareQuestion, launchAdhoc, launchFromBank, control, controlSet, submit, updateQuestion, saveTeacherNotes, setArchived, addQuestion,
  CONTROL_ACTIONS, SET_ACTIONS, type ControlAction,
} from '@/lib/cfu/server'
import { setCancelled } from '@/lib/cfu/cancel'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }

async function staff<T>(fn: (q: Queryable, user: SessionUser) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`staff-act:${user.id}`, 600, 1)) return { ok: false, error: 'Too many actions in one minute.' }
    const db = await getDb()
    return { ok: true, data: await db.tx(q => fn(q, user)) }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if (e instanceof Error && /^(Choose|Question|Use|Select|Thresholds|Enter|Prompt|Reflections|Teacher notes)/.test(e.message)) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[cfu action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

/** The classroom a live question belongs to must be one this staff member manages. */
async function ownQuestion(q: Queryable, user: SessionUser, id: string) {
  if (!isUuid(id)) throw new GameError('Invalid question')
  const [row] = await q.query<{ classroom_id: string }>('select classroom_id from live_questions where id = $1', [id])
  if (!row) throw new GameError('Question not found', 404)
  await assertClassroom(q, user, row.classroom_id)
}

export async function launchLessonAction(input: { classroomId: string; lessonId: string; questionId: string | null; ready?: number; review?: number; seconds?: number }) {
  return staff(async (q, user) => {
    await assertClassroom(q, user, input.classroomId)
    if (!isUuid(input.lessonId) || (input.questionId !== null && !isUuid(input.questionId))) throw new GameError('Invalid selection')
    let seconds: number | undefined
    try { seconds = timerSeconds(input.seconds) } catch (e) { throw new GameError((e as Error).message) }
    return launchFromBank(q, user.id, input.classroomId, input.lessonId, input.questionId, { ready: input.ready, review: input.review, seconds })
  })
}

/** Show the chosen question (prompt only) as a waiting screen on the class's devices, or take it down with null. */
export async function prepareCheckpointAction(input: { classroomId: string; questionId: string | null }) {
  return staff(async (q, user) => {
    await assertClassroom(q, user, input.classroomId)
    if (input.questionId !== null && !isUuid(input.questionId)) throw new GameError('Invalid selection')
    await prepareQuestion(q, user.id, input.classroomId, input.questionId)
  })
}

export async function launchAdhocAction(input: { classroomId: string; config: unknown; seconds?: number }) {
  return staff(async (q, user) => {
    await assertClassroom(q, user, input.classroomId)
    let seconds: number | undefined
    try { seconds = timerSeconds(input.seconds) } catch (e) { throw new GameError((e as Error).message) }
    return launchAdhoc(q, user.id, input.classroomId, validateConfig(input.config), seconds)
  })
}

export async function controlAction(input: { id: string; action: string; responseId?: string | null; text?: string | null; set?: boolean }) {
  return staff(async (q, user) => {
    await ownQuestion(q, user, input.id)
    // Cancelling is the teacher's own decision about the whole check; ending, archiving or replacing one never cancels it.
    if (input.action === 'cancel' || input.action === 'restore') return setCancelled(q, user.id, input.id, input.action === 'cancel')
    if (input.set) {
      if (!(SET_ACTIONS as readonly string[]).includes(input.action)) throw new GameError('Invalid set action')
      return controlSet(q, user.id, input.id, input.action as typeof SET_ACTIONS[number])
    }
    if (!(CONTROL_ACTIONS as readonly string[]).includes(input.action)) throw new GameError('Unknown action')
    if (input.responseId != null && !isUuid(input.responseId)) throw new GameError('Invalid response')
    return control(q, user.id, input.id, input.action as ControlAction, input.responseId ?? null, input.text ?? null)
  })
}

// Curriculum bank editing. The bank is shared by every teacher of the grade, like OASIS.
export async function updateQuestionAction(input: { id: string; updatedAt: string; question: unknown }) {
  return staff(async (q, user) => { if (!isUuid(input.id)) throw new GameError('Invalid question'); await updateQuestion(q, user.id, input.id, input.updatedAt, input.question) })
}
export async function saveNotesAction(input: { id: string; notes: unknown; acknowledge?: boolean }) {
  return staff(async (q, user) => { if (!isUuid(input.id)) throw new GameError('Invalid question'); await saveTeacherNotes(q, user.id, input.id, input.notes, input.acknowledge === true) })
}
export async function archiveAction(input: { kind: 'question' | 'lesson'; id: string; archived: boolean }) {
  return staff(async (q, user) => {
    if (!isUuid(input.id) || !['question', 'lesson'].includes(input.kind)) throw new GameError('Invalid selection')
    await setArchived(q, user.id, input.kind, input.id, input.archived === true)
  })
}
export async function addQuestionAction(input: { baseId: string; variant: 'primary' | 'alternate' | 'recheck' }) {
  return staff(async (q, user) => {
    if (!isUuid(input.baseId) || !['primary', 'alternate', 'recheck'].includes(input.variant)) throw new GameError('Invalid selection')
    return addQuestion(q, user.id, input.baseId, input.variant)
  })
}

/** Student submits to the Live Checkpoint. Objective answers are sent as exact answer text. */
export async function submitCheckpointAction(input: { id: string; round: number; attempt: number; answer?: string | null; text?: string | null }): Promise<Result<{ earned: number }>> {
  try {
    const user = await assertRole('student')
    if (await rateLimited(`act:${user.id}`, 120, 1)) return { ok: false, error: 'Slow down, crawler. The System needs a breather.' }
    if (!isUuid(input.id) || !Number.isInteger(input.round) || !Number.isInteger(input.attempt)) return { ok: false, error: 'Refresh the checkpoint.' }
    const db = await getDb()
    await db.tx(q => submit(q, user.id, input.id, { round: input.round, attempt: input.attempt, answer: input.answer ?? null, text: input.text ?? null }))
    // A receipt must not leak correctness through a differing XP award.
    return { ok: true, data: { earned: 0 } }
  } catch (e) {
    return { ok: false, error: e instanceof GameError ? e.message : (e as Error).message === 'Not authorized' ? 'Please sign in again.' : 'Something went wrong. Try again.' }
  }
}
