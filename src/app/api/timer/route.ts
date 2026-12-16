// Sprint 18 · Mission Timer state for the teacher console and the projector (staff only, no student data).
import { getSessionUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { loadTimer, timerReady } from '@/lib/classroom/timer'
import { classroomAudio, projectorQuiet } from '@/lib/classroom/audio'
export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const user = await getSessionUser()
  if (!user || !['teacher', 'admin'].includes(user.role)) return Response.json({ error: 'Not authorized' }, { status: 401 })
  const c = new URL(req.url).searchParams.get('c') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(c)) return Response.json({ error: 'Choose a classroom' }, { status: 400 })
  const db = await getDb()
  if (!(await timerReady(db))) return Response.json({ unavailable: true }, { headers: { 'Cache-Control': 'no-store' } })
  try {
    const timer = await loadTimer(db, user, c)
    const audio = await classroomAudio(db, c)
    // `quiet` is for this (teacher/projector) device: silent only when the teacher muted everybody.
    return Response.json({ timer, quiet: projectorQuiet(audio), audio }, { headers: { 'Cache-Control': 'no-store' } })
  } catch { return Response.json({ error: 'Not authorized' }, { status: 403 }) }
}
