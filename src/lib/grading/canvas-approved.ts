import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { weeklyLedger } from './ledger.ts'

/** Teacher-scoped ledger snapshot; Canvas identity and mapping are never submitted. */
export async function approvedGradesForCanvas(q: Queryable, user: SessionUser, seasonId: string, week: number) {
  if (!/^[0-9a-f-]{36}$/i.test(seasonId) || !Number.isInteger(week) || week < 1 || week > 9) throw new Error('Choose a valid season and week')
  const rows = await weeklyLedger(q, user, { seasonId, week })
  return rows.filter(g => !user.isDemo || g.isDemo).map(g => ({
    id: g.studentId, classroomId: g.classroomId, grade: g.grade,
    points: g.weekGrade?.points ?? null, maxPoints: g.weekGrade?.maxPoints ?? null,
    stale: g.weekGrade?.stale ?? false,
  }))
}
