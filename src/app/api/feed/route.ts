import {classroomQuiet} from '@/lib/classroom-presentation'
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'
import { currentPhase } from '@/lib/classroom/phase'
import { waitingQuestion } from '@/lib/cfu/server'

export const dynamic = 'force-dynamic'

// Polled by the Crawler Interface for live System announcements.
export async function GET(req: Request) {
  const user = await getSessionUser()
  if (!user || user.role !== 'student') return NextResponse.json({ error: 'Not authorized' }, { status: 401 })
  const after = Number(new URL(req.url).searchParams.get('after') ?? 0)
  const db = await getDb()
  const [s] = await db.query<{ classroom_id: string; xp: number; level: number }>('select classroom_id, xp, level from students where user_id = $1', [user.id])
  if (!s) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const items = await db.query(`select id::text as id, kind, headline, body, expression, payload from announcements
    where id > $3::bigint and ((student_id = $1 and seen_at is null) or (classroom_id = $2 and is_public and created_at > now() - interval '10 minutes'))
    order by id limit 10`, [user.id, s.classroom_id, Number.isFinite(after) ? Math.max(0, Math.floor(after)) : 0])
  const [{ n }] = await db.query<{ n: number }>('select count(*)::int as n from loot_boxes where student_id = $1 and opened_at is null', [user.id])
  const [{ maxid }] = await db.query<{ maxid: string }>('select coalesce(max(id),0)::text as maxid from announcements')
  // Timed Live Checkpoint open for this class right now: the client holds H.A.L.L.'s narration until it closes.
  const [{ cfu }] = await db.query<{ cfu: boolean }>(`select exists(select 1 from live_questions where classroom_id = $1 and status = 'open'
    and expires_at is not null and expires_at > now()) as cfu`, [s.classroom_id])
  // Any Live Checkpoint not yet archived for this class: the client's checkpoint panel polls only while one exists.
  const [{ live }] = await db.query<{ live: boolean }>(`select exists(select 1 from live_questions where classroom_id = $1 and status <> 'archived') as live`, [s.classroom_id])
  // Changes whenever something new is chosen, launched, reopened or ended, so the overlay polls at once even when an older check is still on file.
  const waiting = await waitingQuestion(db, s.classroom_id)
  const [{ k }] = await db.query<{ k: string | null }>(`select string_agg(id::text || round || '.' || attempt || status, ',' order by id) as k from live_questions where classroom_id = $1 and status <> 'archived'`, [s.classroom_id])
  return NextResponse.json({ items, xp: s.xp, level: s.level, unopened: n, cursor: maxid, cfuActive: cfu, checkpoint: live || Boolean(waiting), checkpointKey: `${waiting?.id ?? ''}|${k ?? ''}`, phase: (await currentPhase(db, s.classroom_id)).phase, classroomQuiet: await classroomQuiet(db,s.classroom_id) }, { headers: { 'Cache-Control': 'no-store' } })
}
