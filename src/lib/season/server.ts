import type { Queryable } from '../db.ts'
import { audit, setFloorReleased, setBossDefeated } from '../game/engine.ts'
import {
  calendarState,
  dueEvents,
  validateCalendar,
  type Calendar,
} from './calendar.ts'
import { STORIES } from './stories.ts'

export async function calendarReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(
    "select to_regclass('public.season_calendars') is not null and to_regclass('public.season_deliveries') is not null as ok",
  )
  return r.ok
}
export async function reconcile(
  q: Queryable,
  seasonId: string,
  grade: string,
  now = new Date(),
  dryRun = false,
) {
  if (!(await calendarReady(q))) return { unavailable: true, events: [] }
  await q.query(
    "select pg_advisory_xact_lock(hashtextextended('calendar:'||$1||':'||$2,0))",
    [seasonId, grade],
  )
  const [row] = await q.query<{ config: Calendar; updated_by: string }>(
    `select c.config,c.updated_by from season_calendars c join seasons s on s.id=c.season_id where c.season_id=$1 and c.grade=$2 and s.status='active'`,
    [seasonId, grade],
  )
  if (!row) return { events: [] }
  const config = validateCalendar(row.config)
  const state = calendarState(config, now)
  const delivered = new Set(
    (
      await q.query<{ event_key: string }>(
        'select event_key from season_deliveries where season_id=$1 and grade=$2',
        [seasonId, grade],
      )
    ).map((e) => e.event_key),
  )
  const due = dueEvents(config, now).filter((e) => !delivered.has(e.key))
  if (dryRun || config.paused) return { state, events: due }
  for (const e of due) {
    const story = STORIES[e.week - 1]
    const detail =
      e.type === 'summary'
        ? await seasonSummary(q, seasonId, grade)
        : { week: e.week, type: e.type, title: story.title }
    await q.query(
      'insert into season_deliveries(season_id,grade,event_key,detail) values($1,$2,$3,$4::jsonb) on conflict do nothing',
      [seasonId, grade, e.key, JSON.stringify(detail)],
    )
    if (
      e.type === 'opening' &&
      config.floorOverrides[String(e.week)] !== false
    ) {
      const [floor] = await q.query(
        'select released from floor_states where season_id=$1 and grade=$2 and floor_number=$3',
        [seasonId, grade, e.week],
      )
      if (floor && !floor.released)
        await setFloorReleased(
          q,
          seasonId,
          grade,
          e.week,
          true,
          row.updated_by,
          true,
        )
    }
    // Recover missed releases without flooding a returning class with old episodes.
    if (e.week === state.week && e.type !== 'summary') {
      if (
        e.type === 'opening' &&
        [3, 6, 9].includes(e.week) &&
        config.floorOverrides[String(e.week)] !== false
      ) {
        const [boss] = await q.query(
          'select b.name,b.data from floor_states f join content b on b.id=f.boss_id where f.season_id=$1 and f.grade=$2 and f.floor_number=$3',
          [seasonId, grade, e.week],
        )
        const members = await q.query<{ user_id: string }>(
          'select s.user_id from students s join classrooms c on c.id=s.classroom_id join app_users u on u.id=s.user_id where c.campaign_grade=$1 and c.active and u.active order by s.user_id',
          [grade],
        )
        for (const member of members)
          await q.query(
            "insert into announcements(student_id,kind,headline,body,expression,payload,is_public) values($1,'boss-introduction',$2,$3,'dramatic',$4::jsonb,false)",
            [
              member.user_id,
              'Encounter available: ' + (boss?.name ?? 'World boss'),
              String(
                boss?.data?.intro ??
                  'The chamber is open. Verified learning unlocks victory.',
              ),
              JSON.stringify({ cta: '/crawler/bosses' }),
            ],
          )
      }
      const body =
        e.type === 'opening'
          ? [story.opening, story.objective, story.environment].join(' ')
          : story.closing
      const classes = await q.query<{ id: string }>(
        'select id from classrooms where campaign_grade=$1 and active',
        [grade],
      )
      for (const cls of classes)
        await q.query(
          `insert into announcements(classroom_id,kind,headline,body,expression,payload,is_public) values($1,$2,$3,$4,'dramatic',$5::jsonb,true)`,
          [
            cls.id,
            e.type === 'opening' && [4, 7].includes(e.week)
              ? 'season'
              : 'floor',
            story.title,
            body,
            JSON.stringify({ week: e.week, cta: '/crawler/map' }),
          ],
        )
    }
    await audit(q, row.updated_by, 'season.automatic', 'season', seasonId, {
      grade,
      event: e.key,
    })
  }
  // A cleared manual hold returns an already-delivered week to calendar control.
  const locked = await q.query<{ floor_number: number }>(
    'select floor_number from floor_states where season_id=$1 and grade=$2 and floor_number<=$3 and not released order by floor_number',
    [seasonId, grade, state.week],
  )
  for (const { floor_number: week } of locked) {
    if (config.floorOverrides[String(week)] === false) continue
    await setFloorReleased(q, seasonId, grade, week, true, row.updated_by, true)
  }
  // Only the three major encounters participate in automatic completion.
  for (const week of [3, 6, 9].filter((w) => w <= state.week)) {
    if (config.bossOverrides[String(week)] !== undefined) continue
    const [floor] = await q.query(
      'select boss_defeated_at,released from floor_states where season_id=$1 and grade=$2 and floor_number=$3',
      [seasonId, grade, week],
    )
    if (!floor?.released || floor.boss_defeated_at) continue
    const [eligible] = await q.query<{ ok: boolean }>(
      `select exists(select 1 from objectives where season_id=$1 and grade=$2 and floor_number=$3 and not optional) and
      exists(select 1 from students s join classrooms c on c.id=s.classroom_id join app_users u on u.id=s.user_id where c.campaign_grade=$2 and c.active and u.active) and
      not exists(select 1 from students s join classrooms c on c.id=s.classroom_id join app_users u on u.id=s.user_id cross join objectives o
      where c.campaign_grade=$2 and c.active and u.active and o.season_id=$1 and o.grade=$2 and o.floor_number=$3 and not o.optional
      and not exists(select 1 from objective_progress p where p.objective_id=o.id and p.student_id=s.user_id and p.status='complete' and p.verified_by is not null)) as ok`,
      [seasonId, grade, week],
    )
    if (eligible.ok && floor?.released && !floor.boss_defeated_at)
      await setBossDefeated(q, seasonId, grade, week, true, row.updated_by)
  }
  if (state.finished)
    await q.query(
      "update season_deliveries set detail=$3::jsonb where season_id=$1 and grade=$2 and event_key='completion-summary' and detail is distinct from $3::jsonb",
      [
        seasonId,
        grade,
        JSON.stringify(await seasonSummary(q, seasonId, grade)),
      ],
    )
  return { state, events: due }
}
export async function seasonSummary(
  q: Queryable,
  seasonId: string,
  grade: string,
) {
  const [summary] = await q.query(
    `select
    (select count(*)::int from floor_states where season_id=$1 and grade=$2 and floor_number in(3,6,9) and boss_defeated_at is not null) as worlds_completed,
    (select count(*)::int from objective_progress p join objectives o on o.id=p.objective_id where o.season_id=$1 and o.grade=$2 and p.status='complete' and p.verified_by is not null) as verified_objectives,
    (select coalesce(sum(x.delta),0)::int from xp_events x join students st on st.user_id=x.student_id join classrooms c on c.id=st.classroom_id join seasons se on se.id=$1 where c.campaign_grade=$2 and x.category<>'seed' and x.created_at>=se.created_at and x.created_at<=coalesce(se.archived_at,now())) as net_xp,
    (select count(*)::int from achievements_earned a join students st on st.user_id=a.student_id join classrooms c on c.id=st.classroom_id join seasons se on se.id=$1 where c.campaign_grade=$2 and a.earned_at>=se.created_at and a.earned_at<=coalesce(se.archived_at,now())) as achievements,
    (select count(*)::int from inventory i join students st on st.user_id=i.student_id join classrooms c on c.id=st.classroom_id join seasons se on se.id=$1 where c.campaign_grade=$2 and i.first_acquired_at>=se.created_at and i.first_acquired_at<=coalesce(se.archived_at,now())) as unique_collectibles`,
    [seasonId, grade],
  )
  const encounters = await q.query(
    'select floor_number,boss_id,boss_defeated_at from floor_states where season_id=$1 and grade=$2 and floor_number in(3,6,9) order by floor_number',
    [seasonId, grade],
  )
  const keys = await q.query(
    `select a.metadata->>'key' as key_type,count(*)::int as earned from audit_log a join students st on st.user_id::text=a.entity_id join classrooms c on c.id=st.classroom_id where a.entity_type='student' and a.action='keycard.bonus' and a.metadata->>'season'=$1::text and c.campaign_grade=$2 group by 1`,
    [seasonId, grade],
  )
  return {
    ...summary,
    encounters,
    keys,
    next_quarter: 'Awaiting teacher review. Progress retained.',
  }
}

export async function currentInstructionalWeek(
  q: Queryable,
  seasonId: string,
  grade: string,
  fallback: number,
) {
  if (!(await calendarReady(q))) return fallback
  const [row] = await q.query<{ config: Calendar }>(
    'select config from season_calendars where season_id=$1 and grade=$2',
    [seasonId, grade],
  )
  return row
    ? calendarState(validateCalendar(row.config), new Date()).week || 1
    : fallback
}
