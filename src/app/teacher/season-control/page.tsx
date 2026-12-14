import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { calendarReady } from '@/lib/season/server'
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
  const upcoming = initial.weeks
    .flatMap((w, i) => [
      { day: w.start, label: 'Week ' + (i + 1) + ' opening' },
      {
        day: new Date(Date.parse(w.end + 'T12:00:00Z') + 86400000)
          .toISOString()
          .slice(0, 10),
        label: 'Week ' + (i + 1) + ' closing',
      },
    ])
    .filter((e) => e.day > state.day)
    .sort((a, b) => a.day.localeCompare(b.day))[0]
  const encounters = await db.query(
    'select f.floor_number,f.released,f.boss_defeated_at,b.name from floor_states f left join content b on b.id=f.boss_id where f.season_id=$1 and f.grade=$2 and f.floor_number in(3,6,9) order by f.floor_number',
    [season.id, cls.campaign_grade],
  )
  const boss = encounters.find(
    (e) => e.floor_number >= state.week && !e.boss_defeated_at,
  )?.floor_number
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
          Next event{' '}
          {initial.paused
            ? 'Paused'
            : initial.override
              ? 'Manual week override active'
              : upcoming
                ? upcoming.label + ' · ' + upcoming.day
                : 'Season summary ready'}{' '}
          · Upcoming boss {boss ? 'Week ' + boss : 'None remaining'}
        </p>
      </section>
      <section className="panel">
        <h2>Major encounters</h2>
        <ul className="list">
          {encounters.map((e) => (
            <li key={e.floor_number}>
              <div>
                <strong>
                  Week {e.floor_number} · {e.name ?? 'Boss not assigned'}
                </strong>
                <p>
                  {e.boss_defeated_at
                    ? 'Verified complete'
                    : e.released
                      ? 'Encounter available'
                      : 'Scheduled'}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <div className="row">
          <a className="btn" href={'/teacher/objectives?c=' + cls.id}>
            Encounter objectives
          </a>
          <a className="btn ghost" href={'/teacher/campaign?c=' + cls.id}>
            Manual encounter controls
          </a>
        </div>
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
                  <p>
                    {new Date(e.delivered_at).toLocaleString('en-US', {
                      timeZone: 'America/Indiana/Indianapolis',
                    })}{' '}
                    ET
                  </p>
                  {e.event_key === 'completion-summary' && (
                    <div>
                      <dl className="kv">
                        <dt>Worlds completed</dt>
                        <dd>{e.detail.worlds_completed}</dd>
                        <dt>Verified objectives</dt>
                        <dd>{e.detail.verified_objectives}</dd>
                        <dt>Net XP since season creation</dt>
                        <dd>{e.detail.net_xp}</dd>
                        <dt>Achievements earned</dt>
                        <dd>{e.detail.achievements}</dd>
                        <dt>Unique collectibles earned</dt>
                        <dd>{e.detail.unique_collectibles}</dd>
                      </dl>
                      <p>
                        Keycards earned ·{' '}
                        {e.detail.keys
                          .map(
                            (k: { key_type: string; earned: number }) =>
                              k.key_type + ' ' + k.earned,
                          )
                          .join(' · ') || 'None'}
                      </p>
                      <a className="btn" href="/teacher/campaign#seasons">
                        Review next quarter
                      </a>
                    </div>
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
