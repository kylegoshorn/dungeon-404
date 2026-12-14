import { CrawlerIdentity } from '@/components/crawler-identity'
import { notFound } from 'next/navigation'
import { requireStudent } from '@/lib/auth'
import { getCrawler, getDashboard } from '@/lib/crawler-data'
import { BroadcastPanel } from '@/components/broadcast/panel'
import { LiveCheckpoint } from '@/components/live-checkpoint'
import { PreferenceControls } from '@/components/prefs'
import { PageHeader, Panel, StateMessage, Progress } from '@/components/ui/core'
import { locationLabel, shortLocation } from '@/lib/worlds'

const titles: Record<string, string> = {
  identity: 'My Crawler',
  quests: 'Quests',
  events: 'Events',
  objectives: 'Academic Objectives',
  projects: 'Projects',
  rankings: 'Class Rankings',
  season: 'Season Progress',
  checkpoint: 'Live Checkpoint',
  broadcast: 'The Broadcast Room',
  preferences: 'Settings',
}
export default async function CrawlerSection({
  params,
}: {
  params: Promise<{ section: string }>
}) {
  const user = await requireStudent(),
    { section } = await params
  if (!Object.hasOwn(titles, section)) notFound()
  let body
  if (section === 'broadcast')
    body = (await BroadcastPanel({ studentId: user.id })) ?? (
      <StateMessage>No broadcast is available this week.</StateMessage>
    )
  else if (section === 'checkpoint') body = <LiveCheckpoint standalone />
  else if (section === 'preferences')
    body = (
      <Panel>
        <PreferenceControls />
      </Panel>
    )
  else {
    const c = await getCrawler(user.id)
    if (!c)
      return <StateMessage error>Crawler record unavailable.</StateMessage>
    if (section === 'identity')
      return (
        <div className="stack">
          <PageHeader title={titles.identity} context={user.displayName} />
          <CrawlerIdentity c={c} />
        </div>
      )
    const d = await getDashboard(c)
    if (section === 'rankings')
      body = d.ranking ? (
        <Panel
          title={'Your rank · ' + d.ranking.rank + ' of ' + d.ranking.total}
        >
          <ol className="list">
            {d.ranking.top.map((s, i) => (
              <li key={s.user_id}>
                #{i + 1} · {s.crawler_name} · Level {s.level}
              </li>
            ))}
          </ol>
        </Panel>
      ) : (
        <StateMessage>Your teacher has class rankings turned off.</StateMessage>
      )
    else if (section === 'season')
      body = (
        <Panel title={c.season?.name ?? 'Off-season'}>
          <p>
            {locationLabel(c.floor)} · Level {c.s.level} · {c.s.xp} XP
          </p>
          <Progress
            label="Progress to next level"
            value={c.progress.pct}
            max={100}
          />
        </Panel>
      )
    else if (section === 'events')
      body = d.events.length ? (
        d.events.map((e) => (
          <Panel key={e.id} title={e.name}>
            <p>{e.announcement}</p>
            <p>{e.objective}</p>
            {e.mode === 'collective' && (
              <Progress
                label="Class progress"
                value={e.progress}
                max={e.goal}
              />
            )}
          </Panel>
        ))
      ) : (
        <StateMessage>No classroom events are active.</StateMessage>
      )
    else {
      const rows = d.objectives.filter((o) =>
        section === 'quests'
          ? o.optional
          : section === 'projects'
            ? o.category === 'Project'
            : !o.optional,
      )
      body = rows.length ? (
        <Panel>
          <ul className="list">
            {rows.map((o) => (
              <li key={o.id}>
                <div>
                  <strong>{o.title}</strong>
                  <div className="muted">
                    {shortLocation(o.floor_number)} · {o.category} ·{' '}
                    {o.status || 'Awaiting verification'}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : (
        <StateMessage>
          No {titles[section].toLowerCase()} on your current floor.
        </StateMessage>
      )
    }
  }
  return (
    <div className="stack">
      <PageHeader title={titles[section]} context={user.displayName} />
      {body}
    </div>
  )
}
