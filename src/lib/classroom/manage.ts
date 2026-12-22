// Classroom creation and quarterly classroom management for the TEACHER role (Phase A/B). A teacher creates and manages
// only their own classrooms; administrators may create a classroom for any active teacher. Never deletes anything.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError, audit } from '../game/engine.ts'

export const GRADES = ['6th', '7th', '8th'] as const
export type Grade = (typeof GRADES)[number]
/** "8.1", "7.3"…: grade digit + period. Stored as the classroom name; the period column stays alphanumeric. */
export const periodLabel = (grade: string, period: string) => `${grade.slice(0, 1)}.${period}`

export type NewClassroom = { name?: string; grade: string; period: string; teacherId?: string }

export async function createClassroom(q: Queryable, user: SessionUser, input: NewClassroom) {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff only', 403)
  if (!(GRADES as readonly string[]).includes(input.grade)) throw new GameError('Choose 6th, 7th or 8th grade')
  const period = String(input.period ?? '').trim()
  if (!/^[0-9A-Za-z]{1,4}$/.test(period)) throw new GameError('Period: 1–4 letters or numbers, for example 1 or 5')
  const name = (input.name ?? '').trim().replace(/\s+/g, ' ') || periodLabel(input.grade, period)
  if (name.length < 2 || name.length > 60) throw new GameError('Class name must be 2–60 characters')
  // Teachers always create their own classroom; only an administrator may create one for someone else.
  const teacherId = user.role === 'admin' && input.teacherId ? input.teacherId : user.id
  const [t] = await q.query(`select 1 from app_users where id = $1 and role in ('teacher','admin') and active`, [teacherId])
  if (!t) throw new GameError('Unknown teacher')
  await q.query("select pg_advisory_xact_lock(hashtextextended('classroom-create:'||$1, 0))", [teacherId])
  const [dup] = await q.query('select 1 from classrooms where teacher_id = $1 and active and campaign_grade = $2 and lower(period) = lower($3)', [teacherId, input.grade, period])
  if (dup) throw new GameError(`You already have an active ${input.grade} grade class for period ${period}.`)
  const [c] = await q.query<{ id: string }>('insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ($1,$2,$3,$2,$4) returning id', [name, input.grade, period, teacherId])
  await audit(q, user.id, 'classroom.create', 'classroom', c.id, { grade: input.grade, period, by: user.role })
  return { id: c.id, name }
}

