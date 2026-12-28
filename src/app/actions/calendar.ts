'use server'
// Academic Calendar (Phase C): preview, then save with the preview's token. Rules live in src/lib/calendar/academic.ts.
import { revalidatePath } from 'next/cache'
import { assertRole, rateLimited } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import { planAcademicCalendar, type CalendarInput } from '@/lib/calendar/academic'

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
const KNOWN = /^(Past|Every|Choose|Keep|Enter|Name|Too many|The |Quarter|Semester|“|School years|A published|Existing Bell Work|Archived|Set up|Class plans|A quarter plan|\d(th|rd) grade plans|\d{4}-\d{2}-\d{2} )/

async function plan(input: CalendarInput, apply: boolean, token?: string): Promise<Result<Awaited<ReturnType<typeof planAcademicCalendar>>>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`calendar:${user.id}`, 40, 1)) return { ok: false, error: 'Too many calendar changes in one minute.' }
    const data = await (await getDb()).tx(q => planAcademicCalendar(q, user, input, apply, token))
    if (apply) for (const p of ['/teacher/calendar', '/teacher/pacing', '/teacher/display', '/teacher/bell-work', '/teacher/curriculum/quarter-setup', '/teacher/curriculum/dashboard', '/teacher']) revalidatePath(p)
    return { ok: true, data }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    const m = (e as Error).message ?? ''
    if (m === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    if (KNOWN.test(m)) return { ok: false, error: m }
    console.error('[calendar action]', e)
    return { ok: false, error: 'Something went wrong. Nothing was changed.' }
  }
}

export async function previewCalendarAction(input: CalendarInput) { return plan(input, false) }
export async function saveCalendarAction(input: CalendarInput, token: string) { return plan(input, true, String(token ?? '')) }
