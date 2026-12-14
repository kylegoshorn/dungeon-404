import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { calendarReady, reconcile } from '@/lib/season/server'
import {
  generateWeeks,
  calendarState,
  type Calendar,
} from '@/lib/season/calendar'
import { SeasonControls } from './client'
import { WORLDS } from '@/lib/worlds'
export default async function SeasonControl({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>
}) {
  const user = await requireStaff(),
    db = await getDb()
  const cls = await pickClass(
    await staffClassrooms(db, user),
    (await searchParams).c,
  )
  if (!cls) return <p className="notice">No authorized classroom.</p>
  if (!(await calendarReady(db)))
    return (
      <div className="stack">
        <h1>Season Control</h1>
        <p className="notice warn">
          Season automation is unavailable. Migration 005_season_automation.sql
          requires approval and application to this database. Existing game
          tools remain available.
        </p>
      </div>
    )
  const [season] = await db.query(
    "select id,name,starts_on::text,ends_on::text from seasons where status='active'",
  )
  if (!season)
    return <p className="notice">Create a season in Campaigns first.</p>
  const [row] = await db.query<{ config: Calendar }>(
    'select config from season_calendars where season_id=$1 and grade=$2',
    [season.id, cls.campaign_grade],
  )
  const initial = row?.config ?? {
    weeks: generateWeeks(season.starts_on, []),
    holidays: [],
    paused: false,
    override: null,
    floorOverrides: {},
    bossOverrides: {},
  }
  const state = calendarState(initial, new Date())
  const events = await db.query(
    'select event_key,detail,delivered_at::text from season_deliveries where season_id=$1 and grade=$2 order by delivered_at desc limit 15',
    [season.id, cls.campaign_grade],
  )
  const next = initial.weeks.find((w) => w.start > state.day)
  const boss = [3, 6, 9].find((w) => w >= state.week)
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <div className="kicker">{cls.name}</div>
          <h1>Season Control</h1>
        </div>
      </div>
      <section className="panel">
        <h2>{season.name}</h2>
        <p>
          {row
            ? initial.paused
              ? 'Paused'
              : 'Automation active'
            : 'Not configured'}{' '}
          ·{' '}
          {state.week
            ? 'Week ' +
              state.week +
              ' · ' +
              WORLDS[Math.ceil(state.week / 3) - 1].name
            : 'Before Week 1'}
        </p>
        <p>
          Next week opening {next?.start ?? 'None remaining'} · Upcoming boss{' '}
          {boss ? 'Week ' + boss : 'None remaining'}
        </p>
      </section>
      <SeasonControls
        key={cls.campaign_grade}
        grade={cls.campaign_grade}
        initial={initial}
        name={season.name}
        start={season.starts_on}
        end={season.ends_on}
        admin={user.role === 'admin'}
      />
      <section className="panel">
        <h2>Automatic events and audit</h2>
        {events.length ? (
          <ul className="list">
            {events.map((e) => (
              <li key={e.event_key}>
                <div>
                  <strong>{e.event_key}</strong>
                  <p>{e.delivered_at}</p>
                  {e.event_key === 'completion-summary' && (
                    <pre style={{ whiteSpace: 'pre-wrap' }}>
                      {JSON.stringify(e.detail, null, 2)}
                    </pre>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>No automatic events delivered.</p>
        )}
        <a href="/teacher/audit">Full audit history</a>
      </section>
    </div>
  )
}
