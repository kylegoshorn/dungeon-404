'use server'
// Canvas names, IDs, mappings and assignment choices never leave the teacher's browser.
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { approvedGradesForCanvas } from '@/lib/grading/canvas-approved'

export async function loadApprovedGrades(seasonId: string, week: number) {
  const user = await assertRole('teacher', 'admin'), db = await getDb()
  return approvedGradesForCanvas(db, user, seasonId, week)
}
