'use server'
import { revalidatePath } from 'next/cache'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import { moveRehearsalClock, rehearsalClock, type ClockCommand } from '@/lib/rehearsal/clock'

export async function rehearsalClockAction(cmd: ClockCommand) {
  if (!rehearsalClock()) return { ok: false as const, error: 'The rehearsal clock exists only in the local fictional sandbox.' }
  try {
    const user = await assertRole('teacher', 'admin')
    const state = await moveRehearsalClock(await getDb(), user, cmd)
    revalidatePath('/', 'layout')
    return { ok: true as const, state }
  } catch (e) { return { ok: false as const, error: e instanceof GameError ? e.message : 'The rehearsal clock did not change.' } }
}
