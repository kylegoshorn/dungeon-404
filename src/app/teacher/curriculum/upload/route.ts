// Sprint 18 · Pacing-guide upload. Parses and stores a PREVIEW only; nothing reaches the curriculum until the
// teacher reviews and applies it. Same-origin form posts only; the workbook is read as data (see xlsx-read.ts).
import { getSessionUser, rateLimited } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { curriculumReady, previewImport } from '@/lib/curriculum/import'
import { XLSX_LIMITS } from '@/lib/sheets/xlsx-read'

export const dynamic = 'force-dynamic'
const back = (req: Request, params: Record<string, string>) =>
  Response.redirect(new URL('/teacher/curriculum?' + new URLSearchParams(params), req.url), 303)

export async function POST(req: Request) {
  const user = await getSessionUser()
  if (!user || !['teacher', 'admin'].includes(user.role)) return new Response('Not authorized', { status: 401 })
  const origin = req.headers.get('origin'), host = req.headers.get('host')
  if (req.headers.get('sec-fetch-site') === 'cross-site' || (origin && host && new URL(origin).host !== host)) return new Response('Cross-site upload refused', { status: 403 })
  if (await rateLimited(`curriculum-upload:${user.id}`, 10, 1)) return back(req, { error: 'Too many uploads in one minute. Wait and try again.' })
  const db = await getDb()
  if (!(await curriculumReady(db))) return back(req, { error: 'Pacing-guide import needs migration 011_curriculum_engine.sql (pending approval).' })
  const length = Number(req.headers.get('content-length') ?? 0)
  if (length > XLSX_LIMITS.fileBytes + 64 * 1024) return back(req, { error: `The workbook is larger than ${XLSX_LIMITS.fileBytes / 1024 / 1024} MB.` })
  try {
    const form = await req.formData()
    const file = form.get('workbook')
    if (!(file instanceof File) || !file.size) return back(req, { error: 'Choose an .xlsx workbook to upload.' })
    if (file.size > XLSX_LIMITS.fileBytes) return back(req, { error: `The workbook is larger than ${XLSX_LIMITS.fileBytes / 1024 / 1024} MB.` })
    const bytes = Buffer.from(await file.arrayBuffer())
    const { id } = await db.tx(q => previewImport(q, user, file.name, bytes))
    return back(req, { import: id })
  } catch (e) {
    return back(req, { error: e instanceof Error ? e.message : 'The workbook could not be read.' })
  }
}
