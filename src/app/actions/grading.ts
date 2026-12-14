'use server'
import { revalidatePath } from 'next/cache'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { savePolicy } from '@/lib/grading/policy'
import { approveDaily, approveWeek, addFlag, resolveFlag } from '@/lib/grading/ledger'

type Result = { ok: true; result: unknown } | { ok: false; error: string }

export async function gradingAction(action: string, payload: Record<string, unknown>): Promise<Result> {
  try {
    const user = await assertRole('teacher', 'admin'), db = await getDb()
    const result = await db.tx(async q => {
      if (action === 'policy') return savePolicy(q, user, payload as { name: string; config: unknown; policyKey?: string })
      if (action === 'daily') return approveDaily(q, user, payload as Parameters<typeof approveDaily>[2])
      if (action === 'week') return approveWeek(q, user, payload as Parameters<typeof approveWeek>[2])
      if (action === 'flag') return addFlag(q, user, payload as Parameters<typeof addFlag>[2])
      if (action === 'resolve') return resolveFlag(q, user, String(payload.flagId))
      throw new Error('Unknown grading action')
    })
    revalidatePath('/teacher/grading')
    return { ok: true, result: JSON.parse(JSON.stringify(result ?? null)) }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unable to save'
    // zod errors arrive as JSON; show the first message only.
    try { const parsed = JSON.parse(msg); if (Array.isArray(parsed) && parsed[0]?.message) return { ok: false, error: parsed[0].message } } catch { /* plain message */ }
    return { ok: false, error: msg }
  }
}
