'use server'
// Weekly Bell Work Export: files are returned to the signed-in teacher's browser and stored nowhere.
import { assertRole, rateLimited } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { GameError } from '@/lib/game/engine'
import { createWeeklyExport, exportKey } from '@/lib/bell-work/weekly-export'

type Result<T> = { ok: true; data: T } | { ok: false; error: string }
async function staff<T>(fn: (user: Awaited<ReturnType<typeof assertRole>>, db: Awaited<ReturnType<typeof getDb>>) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertRole('teacher', 'admin')
    if (await rateLimited(`bell-export:${user.id}`, 30, 5)) return { ok: false, error: 'Too many downloads. Wait a few minutes.' }
    return { ok: true, data: await fn(user, await getDb()) }
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message }
    if ((e as Error).message === 'Not authorized') return { ok: false, error: 'Your session expired. Please sign in again.' }
    console.error('[bell export]', (e as Error).name)
    return { ok: false, error: 'The workbook could not be made. Nothing was changed; please try again.' }
  }
}
export async function weeklyExportAction(grade: string, monday: string) {
  return staff((user, db) => db.tx(async q => {
    const { workbook, key, ...r } = await createWeeklyExport(q, user, { grade, monday })
    return { ...r, base64: workbook.toString('base64'), keyBase64: key.toString('base64') }
  }))
}
export async function exportKeyAction(exportId: string) {
  return staff((user, db) => db.tx(async q => { const r = await exportKey(q, user, String(exportId)); return { fileName: r.fileName, base64: r.key.toString('base64') } }))
}
