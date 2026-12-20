'use server'
import { revalidatePath } from 'next/cache'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { assertGrade } from '@/lib/access'
import { calendarReady, reconcile } from '@/lib/season/server'
import {
  validateCalendar,
  validDate,
  type Calendar,
} from '@/lib/season/calendar'
import { activeSeasonId, audit } from '@/lib/game/engine'

export async function saveCalendar(
  grade: string,
  raw: Calendar,
  info?: { name: string; start: string; end: string },
  expected?: { calendar: Calendar | null; info: {name:string;start:string;end:string} },
) {
  try {
    const user = await assertRole('teacher', 'admin'),
      db = await getDb()
    const config = validateCalendar({
      ...raw,
      holidays: raw.holidays.map((d) => d.trim()).filter(Boolean),
    })
    await db.tx(async (q) => {
      await assertGrade(q, user, grade)
      if (!(await calendarReady(q)))
        throw Error(
          'Season automation requires migration 005_season_automation.sql.',
        )
      const season = await activeSeasonId(q)
      if (!season) throw Error('Create a season in Campaigns first.')
      if (!expected) throw Error('The calendar was updated in another tab. Refresh before saving.')
      const classrooms=await q.query<{id:string}>('select id::text from classrooms where active and campaign_grade=$1 order by id',[grade])
      for(const c of classrooms) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))",[c.id])
      if(info)await q.query("select pg_advisory_xact_lock(hashtextextended('season-calendar-info:'||$1,0))",[season])
      await q.query(
        "select pg_advisory_xact_lock(hashtextextended('calendar:'||$1||':'||$2,0))",
        [season, grade],
      )
      const [previous] = await q.query(
        'select config from season_calendars where season_id=$1 and grade=$2',
        [season, grade],
      )
      const editable=(v:Calendar|null)=>v?{weeks:v.weeks,holidays:v.holidays,paused:v.paused,override:v.override}:null
      const [comparison]=await q.query('select $1::jsonb is not distinct from $2::jsonb as same',[JSON.stringify(editable(previous?.config??null)),JSON.stringify(editable(expected.calendar))])
      if(!comparison.same)throw Error('The calendar was updated in another tab. Refresh before saving.')
      const added=config.holidays.filter(d=>!(previous?.config?.holidays??[]).includes(d))
      if(added.length){
        const [ready]=await q.query("select to_regclass('public.bell_sessions') is not null as bell,to_regclass('public.classroom_lessons') is not null as lessons")
        const [session]=ready.bell?await q.query("select 1 from bell_sessions b join classrooms c on c.id=b.classroom_id where c.active and c.campaign_grade=$1 and b.instructional_date::text in (select jsonb_array_elements_text($2::jsonb)) limit 1",[grade,JSON.stringify(added)]):[]
        const [confirmed]=ready.lessons?await q.query("select 1 from classroom_lessons l join classrooms c on c.id=l.classroom_id where c.active and (c.campaign_grade=$1 or (c.campaign_grade='6th' and exists(select 1 from classrooms other where other.active and other.campaign_grade=$1 and other.teacher_id=c.teacher_id))) and l.published_source->'body'->>'dailyLockDate' in (select jsonb_array_elements_text($2::jsonb)) limit 1",[grade,JSON.stringify(added)]):[]
        if(session||confirmed)throw Error('A confirmed lesson or Bell Work session already exists on a selected holiday. Review it before changing the calendar.')
      }
      config.pausedAt = config.paused
        ? (previous?.config.pausedAt ?? new Date().toISOString())
        : null
      config.floorOverrides = previous?.config.floorOverrides ?? {}
      config.bossOverrides = previous?.config.bossOverrides ?? {}
      const [bounds] = await q.query(
        'select name,starts_on::text,ends_on::text from seasons where id=$1',
        [season],
      )
      if(info&&(bounds.name!==expected.info.name||bounds.starts_on!==expected.info.start||bounds.ends_on!==expected.info.end))throw Error('Season details changed in another tab. Refresh before saving.')
      if (
        config.weeks[0].start < (info?.start ?? bounds.starts_on) ||
        config.weeks[8].end > (info?.end ?? bounds.ends_on)
      )
        throw Error('The calendar must fit inside the season dates.')
      if (info) {
        if (user.role !== 'admin')
          throw Error(
            'Only an administrator can edit season-wide dates and name.',
          )
        if (
          !info.name.trim() ||
          info.name.length > 90 ||
          !validDate(info.start) ||
          !validDate(info.end) ||
          info.start > info.end
        )
          throw Error('Enter valid season details.')
        if (
          config.weeks[0].start < info.start ||
          config.weeks[8].end > info.end
        )
          throw Error('The nine weeks must fit inside the season dates.')
        await q.query(
          'update seasons set name=$2,starts_on=$3,ends_on=$4 where id=$1',
          [season, info.name.trim(), info.start, info.end],
        )
      }
      await q.query(
        'insert into season_calendars(season_id,grade,config,updated_by) values($1,$2,$3::jsonb,$4) on conflict(season_id,grade) do update set config=excluded.config,updated_by=excluded.updated_by,updated_at=now()',
        [season, grade, JSON.stringify(config), user.id],
      )
      await audit(q, user.id, 'season.calendar', 'season', season, {
        grade,
        config,
      })
    })
    revalidatePath('/teacher')
    return { ok: true as const, config }
  } catch (e) {
    return { ok: false as const, error: (e as Error).message }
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
    return { ok: false as const, error: (e as Error).message }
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
    return { ok: false as const, error: (e as Error).message }
  }
}
