// Who may run a quarterly transition (Phase B). The season is school-wide: starting one archives the current season for
// every class. An administrator may always do it. A teacher may do it only when they are the only teacher with active
// classes, which is this school's setup (one CS teacher), so the transition never changes another teacher's classes.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError } from '../game/engine.ts'

export async function quarterAuthority(q: Queryable, user: SessionUser): Promise<'admin' | 'sole-teacher'> {
  if (user.role === 'admin') return 'admin'
  if (user.role !== 'teacher') throw new GameError('Staff only', 403)
  const [other] = await q.query<{ n: number }>(`select count(*)::int as n from classrooms c join app_users u on u.id = c.teacher_id
     where c.active and c.teacher_id <> $1`, [user.id])
  if (other.n > 0) throw new GameError('Another teacher has active classes, so a new quarter affects them too. Ask an administrator to start it.', 403)
  return 'sole-teacher'
}
