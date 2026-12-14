'use server'
// The Broadcast Room (OASIS Friday Throwback / Music Time Capsule). Music ratings never award XP.
import { revalidatePath } from 'next/cache'
import { getDb, type Queryable } from '@/lib/db'
import { assertRole, rateLimited, type SessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import { isUuid } from '@/lib/cfu/model'
import { staffClassrooms } from '@/lib/access'
import {
  broadcastReady, createSong, updateSong, songAction, deleteDraft, setReviewStatus, reviewSuggestion, setSuggestions,
  submitRating, suggestSong, SONG_ACTIONS, type SongAction, type SongInput,
} from '@/lib/broadcast'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
const NOT_READY = 'The Broadcast Room is not activated on this database yet (migration 003 pending).'

async function act<T>(roles: ('teacher' | 'admin' | 'student')[], bucket: string, max: number, fn: (q: Queryable, user: SessionUser) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole(...roles)
    if (await rateLimited(`${bucket}:${user.id}`, max, 1)) return { ok: false, error: 'Too many actions in one minute.' }
    const db = await getDb()
    const data = await db.tx(async q => {
      if (!(await broadcastReady(q))) throw new GameError(NOT_READY, 503)
      return fn(q, user)
    })
    revalidatePath('/teacher/broadcast'); revalidatePath('/crawler')
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[broadcast action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}
const staff = <T,>(fn: (q: Queryable, user: SessionUser) => Promise<T>) => act(['teacher', 'admin'], 'staff-act', 600, fn)
/** Classrooms whose student reviews/suggestions this staff member may see (null = admin, all). */
async function scopeOf(q: Queryable, user: SessionUser) {
  return user.role === 'admin' ? null : (await staffClassrooms(q, user)).map(c => c.id as string)
}
const id = (v: unknown) => { if (!isUuid(v)) throw new GameError('Invalid selection'); return v }

export async function createSongAction(input: SongInput & { status: 'draft' | 'published' | 'open' }) {
  return staff((q, u) => {
    if (!['draft', 'published', 'open'].includes(input.status)) throw new GameError('Invalid status')
    return createSong(q, u.id, input, input.status)
  })
}
export async function updateSongAction(songId: string, input: SongInput) {
  return staff((q, u) => updateSong(q, u.id, id(songId), input))
}
export async function songControlAction(songId: string, action: string) {
  return staff((q, u) => {
    if (!(SONG_ACTIONS as readonly string[]).includes(action)) throw new GameError('Unknown action')
    return songAction(q, u.id, id(songId), action as SongAction)
  })
}
export async function deleteDraftAction(songId: string) {
  return staff((q, u) => deleteDraft(q, u.id, id(songId)))
}
export async function reviewStatusAction(songId: string, studentIds: string[], status: string) {
  return staff(async (q, u) => {
    if (!Array.isArray(studentIds) || !studentIds.every(isUuid)) throw new GameError('Invalid selection')
    return setReviewStatus(q, u.id, id(songId), studentIds, status, await scopeOf(q, u))
  })
}
export async function suggestionDecisionAction(suggestionId: string, decision: string) {
  return staff(async (q, u) => {
    if (decision !== 'approve' && decision !== 'decline') throw new GameError('Invalid decision')
    return reviewSuggestion(q, u.id, id(suggestionId), decision, await scopeOf(q, u))
  })
}
export async function suggestionsToggleAction(on: boolean) {
  return staff((q, u) => setSuggestions(q, u.id, on === true))
}

// Students: the student id always comes from the session.
export async function rateSongAction(songId: string, rating: number, comment: string) {
  return act(['student'], 'act', 120, (q, u) => submitRating(q, u.id, id(songId), rating, comment))
}
export async function suggestSongAction(input: { songTitle: string; artist: string; note?: string }) {
  return act(['student'], 'suggest', 10, (q, u) => suggestSong(q, u.id, input))
}
