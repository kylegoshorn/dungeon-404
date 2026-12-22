import {BellWork} from '@/components/bell-work'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import './cinematic.css'
import { requireStudent } from '@/lib/auth'
import { getCrawler, getDashboard } from '@/lib/crawler-data'
import { Avatar, ContentArt, Glyph, type ContentLike } from '@/components/art'
import { HallAvatar } from '@/components/hall-avatar'
import { Keycard, LootCrate, type KeycardKind } from '@/components/game-art'
import { hallMood } from '@/lib/hall/look'
import { CompanionQuip } from '@/components/ticker'
import { LiveCheckpoint } from '@/components/live-checkpoint'
import { BroadcastPanel } from '@/components/broadcast/panel'
import { ReplayButton } from '@/components/announcer'
import { paintedArt, crawlerPortraitPath } from '@/lib/art/painted'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { BRAND, isMajorBossWeek, sceneForFloor, weekForFloor, weekInWorld, worldForFloor } from '@/lib/worlds'

export const metadata = { title: 'Crawler Interface' }

const SLOTS: [string, string][] = [['headwear', 'Headwear'], ['accessory', 'Accessory'], ['tool', 'Tool'], ['artifact', 'Artifact'], ['frame', 'Frame'], ['background', 'Backdrop']]
const KEYS: [string, string, KeycardKind][] = [['copper_key', 'Copper', 'copper'], ['jade_key', 'Jade', 'jade'], ['crystal_key', 'Crystal', 'crystal']]
const CACHE_BOX = { id: 'box-slightly-better', tier: 2, color: '#4fd18b', label: 'STD-02+', name: 'Loot cache' }
const due = (d: unknown) => (d ? new Date(String(d) + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '')

/**
 * The crawler home: a cinematic "character select" stage set in the current world, with the
 * progression HUD layered over it, then the academic mission deck and the operations floor below.
 */
export default async function CrawlerInterface() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  // A self-registered crawler creates their character first (resumable; skipping it is always possible there).
  const startPrefs = (c.s.prefs ?? {}) as Record<string, unknown>
  if (startPrefs.createCharacter === true && startPrefs.onboarding === 'pending') redirect('/crawler/welcome')
  const d = await getDashboard(c)
  const s = c.s
  const week = weekForFloor(c.floor), world = worldForFloor(c.floor)
  const required = d.objectives.filter(o => !o.optional)
  const quests = d.objectives.filter(o => o.optional)
  const openReq = required.filter(o => !o.status).sort((a, b) => String(a.due_on ?? '9999').localeCompare(String(b.due_on ?? '9999')))
  const doneReq = required.filter(o => o.status)
  const openObjectives = openReq.length
  const nextObjective = openReq[0]
  const latest = d.announcements[0]
  const raceArt = (c.race?.data?.art as string) ?? null
  const appearance = appearanceFromPrefs(s.prefs)
  const portrait = crawlerPortraitPath(raceArt, appearance) ?? (c.race ? paintedArt(c.race.id as string) : undefined)
  const companion = c.equipped.companion
  const keys = KEYS.filter(([k]) => s[k]).length
  const pct = c.progress.pct
  const chooser = (c.canChooseRace && !s.race_id) || (c.canChooseClass && !s.class_id)
  const quips = c.cfg.companionQuips ? ((companion?.data?.quips as string[]) ?? []) : []

  return (
    <div className="cx" style={{ ['--world' as string]: world.accent, ['--world-glow' as string]: world.glow }}>
      {(s.prefs as Record<string, unknown> | null)?.onboarding === 'pending' && (
        <p className="notice" style={{ margin: '0 0 .6rem' }}>New here? <Link href="/crawler/welcome">Take the two-minute orientation</Link> — or skip it there and start on your objectives.</p>
      )}
      <BellWork/>
      <LiveCheckpoint />
      {/* ------------------------------------------------------------ stage */}
      <section className="cx-stage" aria-labelledby="cx-name">
        <div className="cx-backdrop" aria-hidden="true" style={{ backgroundImage: `url(${paintedArt('world-'+world.id) ?? sceneForFloor(c.floor)})` }} />
        <div className="cx-haze" aria-hidden="true" />

        <div className="cx-identity">
          <p className="cx-presents">{BRAND.presenter} · {BRAND.title}</p>
          <p className="cx-location"><span>World {world.number}</span> {world.name} <span>Week {week}</span></p>
          <h1 id="cx-name" className="cx-name">{s.crawler_name}</h1>
          <p className="cx-title">{c.title}</p>
          <p className="cx-build"><strong>{c.race?.name ?? 'Unregistered Crawler'}</strong><i aria-hidden="true">/</i><strong>{c.klass?.name ?? 'Unemployed'}</strong></p>
          {c.combo ? <p className="cx-combo">{c.combo}</p> : null}

          <div className="cx-xp" role="group" aria-label="Level and experience">
            <div className="cx-level" aria-hidden="true"><small>LVL</small>{c.progress.level}</div>
            <div className="cx-xp-track">
              <div className="cx-xp-meta"><span>Level {c.progress.level}{c.progress.max ? ' · Max' : ''}</span><span>{c.progress.max ? 'Maximum level reached' : `${c.progress.needed} XP to level ${c.progress.level + 1}`}</span></div>
              <div className="cx-xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Progress to next level">
                <span style={{ ['--pct' as string]: `${pct}%` }} />
                {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ left: `${(i + 1) * 10}%` }} />)}
              </div>
              <div className="cx-xp-meta dim"><span>{s.xp} total XP</span><span>{s.salvage} salvage</span></div>
            </div>
          </div>
          <a className="cx-next" href="#cx-obj">
            <span className="cx-k">{nextObjective ? 'Next objective' : 'Objectives'}</span>
            <span className="cx-next-t">{nextObjective ? nextObjective.title : 'Everything posted so far is verified. Nicely done.'}</span>
            {nextObjective ? <span className="cx-next-s">{nextObjective.category}{nextObjective.due_on ? ` · Due ${due(nextObjective.due_on)}` : ''}{openObjectives > 1 ? ` · ${openObjectives - 1} more open` : ''}</span> : null}
          </a>
        </div>

        <figure className="cx-hero" aria-label={`${s.crawler_name}, ${c.race?.name ?? 'crawler'}`}>
          <div className="cx-pedestal" aria-hidden="true"><i /><i /><i /></div>
          {portrait
            ? <img className="cx-portrait" src={portrait} alt="" width={208} height={208} />
            : <span className="cx-portrait"><Avatar size={260} raceArt={raceArt} appearance={appearance} palette={s.palette} label="" /></span>}
          {c.klass ? <span className="cx-emblem"><ContentArt item={c.klass as ContentLike} size={64} /></span> : null}
          {companion ? (
            <div className="cx-companion">
              <ContentArt item={companion as ContentLike} size={76} />
              <CompanionQuip name={companion.name as string} quips={quips} />
            </div>
          ) : null}
        </figure>

        <aside className="cx-instruments" aria-label="Crawler status">
          <div className="cx-inst">
            <span className="cx-k">Keycards · {keys}/3</span>
            <div className="cx-keys">
              {KEYS.map(([k, n, kind]) => <span key={k} className={s[k] ? 'on' : ''} title={`${n} keycard${s[k] ? '' : ' (not yet earned)'}`}><Keycard kind={kind} earned={Boolean(s[k])} size={64} label={false} /></span>)}
            </div>
          </div>
          <Link href="/crawler/loot" className={`cx-inst cx-loot ${c.unopened ? 'ready' : ''}`}>
            <span className="cx-k">Loot cache</span>
            <span className="cx-crate" aria-hidden="true"><LootCrate box={CACHE_BOX} size={58} state="closed" /></span>
            <span className="cx-v">{c.unopened}<small>{c.unopened === 1 ? 'box ready' : 'boxes ready'}</small></span>
          </Link>
          <div className="cx-inst">
            <span className="cx-k">Upcoming unlocks</span>
            <ol className="cx-track">
              {d.upcoming.slice(0, 4).map(u => <li key={u.label}><b>Lv {u.at}</b><span>{u.label}</span></li>)}
              {!d.upcoming.length && <li><span>Everything unlocked. Show-off.</span></li>}
            </ol>
          </div>
          <Link href="/crawler/inventory" className="cx-inst cx-loadout" aria-label="Loadout: change equipment">
            <span className="cx-k">Loadout</span>
            <span className="cx-slots">{SLOTS.map(([slot, label]) => { const it = c.equipped[slot]; return <span key={slot} title={it?.name as string ?? label}>{it ? <ContentArt item={it as ContentLike} size={34} /> : <em aria-hidden="true">+</em>}</span> })}</span>
          </Link>
        </aside>
      </section>

      {chooser ? (
        <Link href="/crawler/character" className="cx-callout">
          <Glyph glyph="sparkle" color="#ffc177" accent="#b46bff" size={40} />
          <span><strong>{!s.race_id && c.canChooseRace ? 'Race selection unlocked' : 'Class selection unlocked'}</strong> The Office of Questionable Qualifications is ready for you.</span>
          <span className="btn sm primary">Begin</span>
        </Link>
      ) : null}

      {/* ------------------------------------------------------------ mission deck */}
      <nav className="cx-deck" aria-label="Academic quick access">
        <a href="#cx-obj"><Glyph glyph="clipboard" color="#ffc177" size={30} /><span>Objectives<small>{openObjectives ? `${openObjectives} awaiting` : 'All verified'}</small></span></a>
        <Link href="/crawler/checkpoint"><Glyph glyph="bolt" color="#99dabd" size={30} /><span>Live Checkpoint<small>Answer when your teacher opens one</small></span></Link>
        <Link href="/crawler/quests"><Glyph glyph="map" color="#c5aeff" size={30} /><span>Quests<small>{quests.length} side quest{quests.length === 1 ? '' : 's'}</small></span></Link>
        <Link href="/crawler/broadcast"><Glyph glyph="megaphone" color="#98cef6" size={30} /><span>Broadcast Room<small>Rate this week’s song</small></span></Link>
        <Link href="/crawler/map"><Glyph glyph="portal" color="#c5aeff" size={30} /><span>{world.name}<small>Week {weekInWorld(week)} of 3{isMajorBossWeek(week) ? ' · World boss' : ''}</small></span></Link>
      </nav>

      {d.events.map(e => (
        <section key={e.id} className="cx-event" aria-label={`Classroom event ${e.name}`}>
          <Glyph glyph={e.art} color="#ffc177" size={48} />
          <div className="grow"><div className="cx-k">Classroom event in progress</div><h2>{e.name}</h2><p>{e.announcement}</p>
            {e.mode === 'collective' && <div className="cx-xp-bar thin" role="progressbar" aria-label="Class progress" aria-valuemin={0} aria-valuemax={e.goal} aria-valuenow={Math.min(e.progress, e.goal)}><span style={{ ['--pct' as string]: `${Math.min(100, Math.round((e.progress / e.goal) * 100))}%` }} /></div>}
            <p className="dim">Objective: {e.objective}</p></div>
        </section>
      ))}

      {/* ------------------------------------------------------------ operations floor */}
      <div className="cx-ops">
        <div className="cx-plane">
          <section id="cx-obj" aria-labelledby="obj-h">
            <header className="cx-head"><h2 id="obj-h">Academic Objectives</h2><span className="cx-k">{world.name} · Week {week}</span><Link href="/crawler/objectives" className="btn xs">All</Link></header>
            {required.length ? <>
              {openReq.length ? <ul className="cx-missions">{openReq.map(o => <Mission key={o.id} o={o} />)}</ul>
                : <p className="cx-alldone">All posted objectives are verified. The System has nothing to nag you about. It is unsettled.</p>}
              {doneReq.length > 0 && <details className="cx-verified">
                <summary>Verified ({doneReq.length})</summary>
                <ul className="cx-missions">{doneReq.map(o => <Mission key={o.id} o={o} />)}</ul>
              </details>}
            </> : <p className="muted">No objectives have been posted for this week yet.</p>}
            <p className="dim cx-note">Checkmarks appear only after your teacher verifies an objective. Official grades live in Canvas.</p>
          </section>
          {quests.length > 0 && (
            <section aria-labelledby="q-h">
              <header className="cx-head"><h2 id="q-h">Current Quests</h2><Link href="/crawler/quests" className="btn xs">Quest log</Link></header>
              <ul className="cx-missions">{quests.map(o => <li key={o.id} className={o.status ? 'done' : ''}><Glyph glyph="map" color="#e0a85c" size={28} /><div className="grow"><div className="t">{o.title}</div><div className="s">{o.category} · {o.status === 'complete' ? 'Complete' : 'Available'}</div></div></li>)}</ul>
            </section>
          )}
          <section aria-labelledby="ach-h">
            <header className="cx-head"><h2 id="ach-h">Recent Achievements</h2><Link className="btn xs" href="/crawler/codex?tab=achievement">Codex</Link></header>
            {d.achievements.length ? <ul className="cx-medals">{d.achievements.map(a => <li key={a.id as string}><ContentArt item={a as ContentLike} size={52} /><span><strong>{a.name as string}</strong><small>{a.description as string}</small></span></li>)}</ul>
              : <p className="muted">None yet. The System is watching (supportively).</p>}
          </section>
        </div>

        <div className="cx-side">
          <section className="cx-transmission" aria-labelledby="tx-h">
            <header className="cx-head"><h2 id="tx-h"><span className="cx-live" aria-hidden="true" />H.A.L.L. Monitor</h2><Link href="/crawler/feed" className="btn xs">Log</Link></header>
            <div className="cx-tx-body">
              <HallAvatar mood={hallMood(latest ? { kind: String(latest.kind ?? ''), expression: String(latest.expression ?? 'smug'), suspense: false } : null, { revealed: true })} size={96} />
              <div>
                <div className="cx-tx-h">{(latest?.headline as string) ?? 'ALL SYSTEMS NOMINAL'}</div>
                <p>{(latest?.body as string) ?? BRAND.tagline}</p>
                {latest ? <ReplayButton item={{ id: latest.id as string, kind: latest.kind as string, headline: latest.headline as string, body: latest.body as string, expression: latest.expression as string }} /> : null}
              </div>
            </div>
            {d.announcements.length > 1 && <ul className="cx-log">{d.announcements.slice(1, 4).map(a => <li key={a.id as string}>{a.headline as string}</li>)}</ul>}
          </section>
          <BroadcastPanel studentId={user.id} />
          {d.ranking && (
            <section className="cx-rank" aria-labelledby="rank-h">
              <header className="cx-head"><h2 id="rank-h">Class Rankings</h2></header>
              <ol>{d.ranking.map((r, i) => <li key={`${r.tag}-${i}`} className={r.you ? 'me' : ''}><b>#{r.rank}</b><span>{r.tag}</span><em>Lv {r.level} · {r.xp} XP</em></li>)}</ol>
            </section>
          )}
        </div>
      </div>

      {d.ad && <p className="cx-sponsor"><span>Fictional sponsor</span> {d.ad.name as string}: {d.ad.description as string}</p>}
    </div>
  )
}

type Objective = Awaited<ReturnType<typeof getDashboard>>['objectives'][number]
function Mission({ o }: { o: Objective }) {
  return (
    <li className={o.status ? 'done' : ''}>
      <span role="img" className={`cx-check ${o.status === 'complete' ? 'done' : o.status === 'excused' ? 'excused' : ''}`} aria-label={o.status === 'complete' ? 'Verified complete' : o.status === 'excused' ? 'Excused' : 'Not yet verified'}>{o.status === 'complete' ? '✓' : o.status === 'excused' ? '–' : ''}</span>
      <div className="grow"><div className="t">{o.title}</div><div className="s"><span className="cat">{o.category}</span>{o.game_label ? ` · ${o.game_label}` : ''} · Week {weekForFloor(o.floor_number)}{o.due_on ? ` · Due ${due(o.due_on)}` : ''}</div></div>
    </li>
  )
}
