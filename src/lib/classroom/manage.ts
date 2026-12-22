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

/** Six-class quarter template (configurable in the UI before creating): grades share curriculum, rosters stay separate. */
export const SIX_CLASS_TEMPLATE: { grade: Grade; period: string }[] = [
  { grade: '8th', period: '1' }, { grade: '8th', period: '2' }, { grade: '7th', period: '3' },
  { grade: '7th', period: '4' }, { grade: '6th', period: '5' }, { grade: '6th', period: '6' },
]

/** Creates the template classes the teacher does not already have (same grade + period, active). Idempotent. */
export async function createFromTemplate(q: Queryable, user: SessionUser, rows: { grade: string; period: string; name?: string }[]) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 12) throw new GameError('Choose 1–12 classes')
  const created: { id: string; name: string }[] = [], skipped: string[] = []
  for (const r of rows) {
    const period = String(r.period ?? '').trim()
    const [dup] = await q.query('select 1 from classrooms where teacher_id = $1 and active and campaign_grade = $2 and lower(period) = lower($3)', [user.id, r.grade, period])
    if (dup) { skipped.push(periodLabel(String(r.grade), period)); continue }
    created.push(await createClassroom(q, user, { grade: r.grade, period, name: r.name }))
  }
  return { created, skipped }
}

export type ClassRow = { id: string; name: string; grade: string; period: string; active: boolean; students: number; pending: number; seated: number; isOpen: boolean }

/** The teacher's classes (an administrator sees all), active first, with counts. Read-only. */
export async function classroomList(q: Queryable, user: SessionUser) {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff only', 403)
  const reg = (await q.query<{ ok: boolean }>(`select to_regclass('public.classroom_registration') is not null as ok`))[0]?.ok
  return q.query<ClassRow>(`select c.id, c.name, c.campaign_grade as grade, c.period, c.active,
      (select count(*)::int from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = c.id) as students,
      ${reg ? `(select count(*)::int from student_registrations r where r.classroom_id = c.id and r.status = 'pending')` : '0'} as pending,
      (select count(*)::int from seating_charts sc cross join lateral jsonb_array_elements_text(sc.cells) as cell(v)
         join students s on s.user_id::text = cell.v join app_users u on u.id = s.user_id and u.active
        where sc.classroom_id = c.id and s.classroom_id = c.id) as seated,
      ${reg ? `coalesce((select r.is_open and (r.open_until is null or r.open_until > now()) from classroom_registration r where r.classroom_id = c.id), false)` : 'false'} as "isOpen"
    from classrooms c where ($1 or c.teacher_id = $2) order by c.active desc, c.campaign_grade desc, c.period`, [user.role === 'admin', user.id])
}

async function ownClass(q: Queryable, user: SessionUser, id: string) {
  const [c] = await q.query<{ id: string; teacher_id: string; active: boolean; campaign_grade: string; period: string }>('select id, teacher_id, active, campaign_grade, period from classrooms where id = $1 for update', [id])
  if (!c || (user.role !== 'admin' && c.teacher_id !== user.id)) throw new GameError('Class not found', 404)
  return c
}

/** Rename or change the period. Grade is fixed (it decides curriculum and progression); create a new class instead. */
export async function updateClassroom(q: Queryable, user: SessionUser, id: string, input: { name?: string; period?: string }) {
  const c = await ownClass(q, user, id)
  const name = input.name === undefined ? undefined : String(input.name).trim().replace(/\s+/g, ' ')
  if (name !== undefined && (name.length < 2 || name.length > 60)) throw new GameError('Class name must be 2–60 characters')
  const period = input.period === undefined ? undefined : String(input.period).trim()
  if (period !== undefined && !/^[0-9A-Za-z]{1,4}$/.test(period)) throw new GameError('Period: 1–4 letters or numbers')
  if (period !== undefined && c.active) {
    const [dup] = await q.query('select 1 from classrooms where teacher_id = $1 and active and campaign_grade = $2 and lower(period) = lower($3) and id <> $4', [c.teacher_id, c.campaign_grade, period, id])
    if (dup) throw new GameError(`Another active ${c.campaign_grade} grade class already uses period ${period}.`)
  }
  await q.query('update classrooms set name = coalesce($2, name), period = coalesce($3, period) where id = $1', [id, name ?? null, period ?? null])
  await audit(q, user.id, 'classroom.update', 'classroom', id, { name: name !== undefined, period: period ?? null })
}

/** Archive (hide from daily tools, lock registration) or restore. Nothing is deleted; students keep their accounts. */
export async function setClassroomActive(q: Queryable, user: SessionUser, id: string, active: boolean) {
  const c = await ownClass(q, user, id)
  if (c.active === active) return
  if (active) {
    const [dup] = await q.query('select 1 from classrooms where teacher_id = $1 and active and campaign_grade = $2 and lower(period) = lower($3) and id <> $4', [c.teacher_id, c.campaign_grade, c.period, id])
    if (dup) throw new GameError(`Another active ${c.campaign_grade} grade class already uses period ${c.period}. Change one period first.`)
  }
  await q.query('update classrooms set active = $2 where id = $1', [id, active])
  if (!active && (await q.query<{ ok: boolean }>(`select to_regclass('public.classroom_registration') is not null as ok`))[0]?.ok)
    await q.query('update classroom_registration set is_open = false, open_until = null, changed_by = $2, changed_at = now() where classroom_id = $1', [id, user.id])
  await audit(q, user.id, active ? 'classroom.restore' : 'classroom.archive', 'classroom', id)
}
