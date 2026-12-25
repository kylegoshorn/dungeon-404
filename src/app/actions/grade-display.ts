'use server'
// Pacing & display readiness: the grade display editor's three separate actions.
import { actionError } from '@/lib/action-error'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { revalidatePath } from 'next/cache'
import { saveLessonPermanently, saveToday, publishGradeLesson, lockGradeDay, unlockGradeDay, relockGradeDay } from '@/lib/curriculum/grade-display'

export async function gradeLessonAction(action: 'permanent' | 'today' | 'publish' | 'lock' | 'unlock' | 'relock', payload: any) {
  try {
    const user = await assertRole('teacher', 'admin'), db = await getDb()
    const result = await db.tx(async q => {
      if (action === 'lock') return lockGradeDay(q, user, payload)
      if (action === 'unlock') return unlockGradeDay(q, user, payload)
      if (action === 'relock') return relockGradeDay(q, user, payload)
      if (action === 'permanent') return saveLessonPermanently(q, user, payload.itemId, payload.version, payload.fields)
      if (action === 'today') return saveToday(q, user, payload.itemId, payload.targets, payload.fields)
      if (action === 'publish') return publishGradeLesson(q, user, payload.itemId, payload.classIds)
      throw Error('Unknown action')
    })
    for (const p of ['/teacher/display', '/display/lesson', '/teacher/bell-display', '/teacher/pacing', '/teacher/lessons', '/teacher/curriculum']) revalidatePath(p)
    return { ok: true as const, result: JSON.parse(JSON.stringify(result ?? null)) }
  } catch (e) { return { ok: false as const, error: actionError(e, 'Unable to save') } }
}
