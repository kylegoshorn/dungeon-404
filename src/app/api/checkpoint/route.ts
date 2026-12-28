// Live Checkpoint polling endpoint (Dungeon 404 has no Realtime channel; clients poll every few seconds).
//   student:            GET /api/checkpoint                    -> own class's current checkpoint + own answers
//   teacher (private):  GET /api/checkpoint?q=<id>[&round=n]   -> roster, responses, private preview
//   projector (staff):  GET /api/checkpoint?c=<classroom>      -> anonymous public boards only
import { getDb } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'
import { GameError } from '@/lib/game/engine'
import { assertClassroom } from '@/lib/access'
import { isUuid } from '@/lib/cfu/model'
import { checkNotes } from '@/lib/cfu/cancel'
import { studentView, teacherView, projectorView, projectorPreview } from '@/lib/cfu/server'

export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

export async function GET(req: Request) {
  const user = await getSessionUser()
  if (!user) return json({ error: 'Please sign in.' }, 401)
  if (user.role === 'team_teacher') return json({ error: 'Not authorized' }, 403)
  const url = new URL(req.url)
  const q = url.searchParams.get('q'), c = url.searchParams.get('c'), roundRaw = url.searchParams.get('round'), preview = url.searchParams.get('preview')
  try {
    const db = await getDb()
    if (user.role === 'student') {
      if (q || c || preview) return json({ error: 'Not available.' }, 404)
      return json(await db.tx(t => studentView(t, user.id)))
    }
    if (q) {
      if (!isUuid(q)) return json({ error: 'Invalid question.' }, 400)
      return json(await db.tx(async t => {
        const [row] = await t.query<{ classroom_id: string }>('select classroom_id from live_questions where id = $1', [q])
        if (!row) throw new GameError('Question not found', 404)
        await assertClassroom(t, user, row.classroom_id)
        const view = await teacherView(t, q, roundRaw ? Number(roundRaw) : null)
        const [note] = await checkNotes(t, [row.classroom_id], '1970-01-01', view.question.objective_set_id ?? q)
        return { ...view, note: note ?? null }
      }))
    }
    if (c && isUuid(c)) return json(await db.tx(async t => { await assertClassroom(t, user, c); if(preview){if(!isUuid(preview))throw new GameError('Invalid preview',400);return {preview:await projectorPreview(t,c,preview),boards:[],summary:null}} return projectorView(t, c) }))
    return json({ error: 'Choose a class or question.' }, 400)
  } catch (e) {
    if (e instanceof GameError) return json({ error: e.message }, e.status)
    console.error('[checkpoint api]', e)
    return json({ error: 'Checkpoint temporarily unavailable.' }, 503)
  }
}
