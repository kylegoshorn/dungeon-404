// Download the exact workbook a teacher uploaded (kept byte for byte with each import). Owner only.
import { getSessionUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { curriculumReady } from '@/lib/curriculum/import'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const user = await getSessionUser()
  if (!user || !['teacher', 'admin'].includes(user.role)) return new Response('Not authorized', { status: 401 })
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('Not found', { status: 404 })
  const db = await getDb()
  if (!(await curriculumReady(db))) return new Response('Not available', { status: 409 })
  const [row] = await db.query('select filename, original_b64 from curriculum_imports where id=$1 and owner_id=$2', [id, user.id])
  if (!row) return new Response('Not found', { status: 404 })
  return new Response(Buffer.from(row.original_b64, 'base64'), { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${String(row.filename).replace(/[^\w .()-]/g, '_')}"`, 'Cache-Control': 'no-store' } })
}
