'use server'
import { actionError } from '@/lib/action-error'
import { revalidatePath } from 'next/cache'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { savePolicy } from '@/lib/grading/policy'
import { approveDaily, approveWeek, addFlag, resolveFlag } from '@/lib/grading/ledger'
import { createBatch, gradeExportClassrooms, previewImport, commitImport, acceptSuggestions } from '@/lib/grading/gemini'
import { parseCanvas, canvasPreview, canvasExport } from '@/lib/grading/canvas'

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
      if (action === 'export') {
        const classroomIds=await gradeExportClassrooms(q,user,payload.classroomIds)
        const r = await createBatch(q, user, {...payload,classroomIds} as Parameters<typeof createBatch>[2])
        return { batchId: r.batchId, label: r.label, fileName: r.fileName, prompt: r.prompt, rows: r.rows, excludedOpen: r.excludedOpen, base64: r.workbook.toString('base64') }
      }
      if (action === 'import-preview') return previewImport(q, user, String(payload.batchId), String(payload.csv ?? ''))
      if (action === 'import-commit') return commitImport(q, user, String(payload.batchId), String(payload.csv ?? ''), String(payload.hash ?? ''))
      if (action === 'canvas-columns') return parseCanvas(String(payload.csv ?? '')).assignments.map(a => a.header)
      if (action === 'canvas-preview') { const { decided: _d, header: _h, ...rest } = await canvasPreview(q, user, payload as Parameters<typeof canvasPreview>[2]); return rest }
      if (action === 'canvas-export') return canvasExport(q, user, payload as Parameters<typeof canvasExport>[2])
      if (action === 'accept') return acceptSuggestions(q, user, String(payload.batchId), payload.dailyIds as string[])
      throw new Error('Unknown grading action')
    })
    revalidatePath('/teacher/grading')
    return { ok: true, result: JSON.parse(JSON.stringify(result ?? null)) }
  } catch (e) {
    const msg = actionError(e, 'Unable to save')
    // zod errors arrive as JSON; show the first message only.
    try { const parsed = JSON.parse(msg); if (Array.isArray(parsed) && parsed[0]?.message) return { ok: false, error: parsed[0].message } } catch { /* plain message */ }
    return { ok: false, error: msg }
  }
}
