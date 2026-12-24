'use server'
// Student actions. Every action acts ONLY on the signed-in student's own record (the user id comes
// from the server session, never from the browser), so a student cannot affect anyone else.
import { revalidatePath } from 'next/cache'
import { getDb } from '@/lib/db'
import type { LookKind } from '@/lib/art/customize'
import { assertRole, rateLimited } from '@/lib/auth'
import { openBox, chooseIdentity, equip, setPalette, chooseLook, craft, GameError, EQUIP_SLOTS, type EquipSlot } from '@/lib/game/engine'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }

async function run<T>(fn: (uid: string) => Promise<T>, paths: string[] = ['/crawler']): Promise<Result<T>> {
  try {
    const user = await assertRole('student')
    if (await rateLimited(`act:${user.id}`, 120, 1)) return { ok: false, error: 'Slow down, crawler. The System needs a breather.' }
    const data = await fn(user.id)
    for (const p of paths) revalidatePath(p, 'layout')
    return { ok: true, data }
  } catch (e) {
    return { ok: false, error: e instanceof GameError ? e.message : (e as Error).message === 'Not authorized' ? 'Please sign in again.' : 'Something went wrong. The System has filed a report.' }
  }
}

export async function openBoxAction(boxId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(boxId)) return { ok: false as const, error: 'Invalid box' }
  return run(async uid => { const db = await getDb(); return db.tx(q => openBox(q, uid, boxId)) })
}

/** A race is confirmed for the whole quarter, so the request must say that the student accepted that (`lockRace`). */
export async function chooseIdentityAction(raceId: string | null, classId: string | null, lockRace = false) {
  if (raceId && lockRace !== true) return { ok: false as const, error: 'Confirm that you want to keep this race for the rest of the quarter.' }
  return run(async uid => { const db = await getDb(); return db.tx(q => chooseIdentity(q, uid, { raceId, classId })) })
}

export async function equipAction(slot: string, contentId: string | null) {
  if (!EQUIP_SLOTS.includes(slot as EquipSlot)) return { ok: false as const, error: 'Unknown slot' }
  return run(async uid => { const db = await getDb(); return db.tx(q => equip(q, uid, slot as EquipSlot, contentId)) })
}

export async function paletteAction(palette: string) {
  return run(async uid => { const db = await getDb(); await db.tx(q => setPalette(q, uid, palette)); return true })
}

export async function craftAction(contentId: string) {
  return run(async uid => { const db = await getDb(); return db.tx(q => craft(q, uid, contentId)) })
}

export async function markSeenAction() {
  return run(async uid => { const db = await getDb(); await db.query('update announcements set seen_at = now() where student_id = $1 and seen_at is null', [uid]); return true }, [])
}
/** Level-unlocked portrait border or crawler background, for the signed-in student only. */
export async function chooseLookAction(kind: LookKind, key: string) {
  return run(async uid => (await getDb()).tx(q => chooseLook(q, uid, kind, String(key))))
}
