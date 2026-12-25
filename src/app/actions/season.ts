'use server'
import { actionError } from '@/lib/action-error'
import { revalidatePath } from 'next/cache'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { assertGrade } from '@/lib/access'
import { calendarReady, reconcile } from '@/lib/season/server'
import {
  type Calendar,
} from '@/lib/season/calendar'
import { activeSeasonId, audit } from '@/lib/game/engine'
import {saveCalendarRecord} from '@/lib/season/calendar-write'

export async function saveCalendar(
  grade: string,
  raw: Calendar,
  info?: { name: string; start: string; end: string },
  expected?: { calendar: Calendar | null; info: {name:string;start:string;end:string} },
) {
  try {
    const user = await assertRole('teacher', 'admin'),
      db = await getDb()
    const config=await db.tx(q=>saveCalendarRecord(q,user,grade,raw,info,expected))
    revalidatePath('/teacher')
    return { ok: true as const, config }
  } catch (e) {
    return { ok: false as const, error: actionError(e, 'Unable to save') }
  }
}
export async function previewCalendar(grade: string) {
  try {
    const user = await assertRole('teacher', 'admin'),
      db = await getDb()
    return await db.tx(async (q) => {
      await assertGrade(q, user, grade)
      const season = await activeSeasonId(q)
      if (!season) throw Error('No active season.')
      return {
        ok: true as const,
        result: await reconcile(q, season, grade, new Date(), true),
      }
    })
  } catch (e) {
    return { ok: false as const, error: actionError(e, 'Unable to save') }
  }
}

export async function clearCalendarOverrides(grade: string) {
  try {
    const user = await assertRole('teacher', 'admin'),
      db = await getDb()
    await db.tx(async (q) => {
      await assertGrade(q, user, grade)
      if (!(await calendarReady(q)))
        throw Error('Migration 005_season_automation.sql is required.')
      const season = await activeSeasonId(q)
      if (!season) throw Error('No active season.')
      await q.query(
        "select pg_advisory_xact_lock(hashtextextended('calendar:'||$1||':'||$2,0))",
        [season, grade],
      )
      await q.query(
        'update season_calendars set config=config || \'{"floorOverrides":{},"bossOverrides":{}}\'::jsonb,updated_by=$3,updated_at=now() where season_id=$1 and grade=$2',
        [season, grade, user.id],
      )
      await audit(q, user.id, 'season.overrides.clear', 'season', season, {
        grade,
      })
    })
    revalidatePath('/teacher')
    return { ok: true as const }
  } catch (e) {
    return { ok: false as const, error: actionError(e, 'Unable to save') }
  }
}
