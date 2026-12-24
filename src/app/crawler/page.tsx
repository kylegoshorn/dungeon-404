import {BellWork} from '@/components/bell-work'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import './cinematic.css'
import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { peekProgress } from '@/lib/ascension/server'
import { todaysLesson } from '@/lib/classroom/today'
import { getCrawler, getDashboard } from '@/lib/crawler-data'
import { Glyph } from '@/components/art'
import { HallAvatar } from '@/components/hall-avatar'
import { hallMood } from '@/lib/hall/look'
import { LiveCheckpoint } from '@/components/live-checkpoint'
import { BroadcastPanel } from '@/components/broadcast/panel'
import { ReplayButton } from '@/components/announcer'
import { BRAND, isMajorBossWeek, weekForFloor, weekInWorld, worldForFloor } from '@/lib/worlds'

export const metadata = { title: 'Today' }

const due = (d: unknown) => (d ? new Date(String(d) + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '')

/**
 * Today: what class needs from this student now. Bell Work first, then the live checkpoint panel, today's lesson,
 * activities and objectives. The character has its own page (/crawler/identity) with none of this above it.
 */
export default async function Today() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  // A self-registered crawler creates their character first (resumable; skipping it is always possible there).
  const startPrefs = (c.s.prefs ?? {}) as Record<string, unknown>
  if (startPrefs.createCharacter === true && startPrefs.onboarding === 'pending') redirect('/crawler/welcome')
  const d = await getDashboard(c)
  const db = await getDb()
  const lesson = await todaysLesson(db, user.id)
  const points = (await peekProgress(db, user.id, c.s.level))?.unspent ?? 0
  const s = c.s
  const week = weekForFloor(c.floor), world = worldForFloor(c.floor)
  const required = d.objectives.filter(o => !o.optional)
  const quests = d.objectives.filter(o => o.optional)
  const openReq = required.filter(o => !o.status).sort((a, b) => String(a.due_on ?? '9999').localeCompare(String(b.due_on ?? '9999')))
  const doneReq = required.filter(o => o.status)
  const openObjectives = openReq.length
  const latest = d.announcements[0]
  const chooser = (c.canChooseRace && !s.race_id) || (c.canChooseClass && !s.class_id)

  return (
    <div className="cx" style={{ ['--world' as string]: world.accent, ['--world-glow' as string]: world.glow }}>
      {(s.prefs as Record<string, unknown> | null)?.onboarding === 'pending' && (
        <p className="notice" style={{ margin: '0 0 .6rem' }}>{(s.prefs as Record<string, unknown>).renameRequested === true ? 'Your teacher asked you to choose a new crawler name. Start below.' : 'New here?'} <Link href="/crawler/welcome">Take the two-minute orientation</Link> — or skip it there and start on your objectives.</p>
      )}
      <BellWork/>
      <LiveCheckpoint />
      <header className="td-head">
        <div><p className="cx-location"><span>World {world.number}</span> {world.name} <span>Week {week}</span></p><h1>Today</h1></div>
        <Link className="td-me" href="/crawler/identity"><span><strong>{s.crawler_name}</strong><small>Level {c.progress.level} · {s.xp} XP{c.unopened ? ` · ${c.unopened} loot ${c.unopened === 1 ? 'box' : 'boxes'} ready` : ''}</small></span><em>My Crawler ›</em></Link>
      </header>
      {lesson && <section className="td-lesson" aria-labelledby="td-lesson-h">
        <header className="cx-head"><h2 id="td-lesson-h">{lesson.title}</h2><span className="cx-k">Today’s lesson</span></header>
        <div className="td-lesson-body">
          {lesson.sections.map(x => <div key={x.title}><h3>{x.title}</h3>{x.numbered ? <ol>{x.lines.map((l, i) => <li key={i}>{l}</li>)}</ol> : x.lines.length > 1 ? <ul>{x.lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : <p>{x.lines[0]}</p>}</div>)}
        </div>
      </section>}
      {chooser ? (
        <Link href="/crawler/character" className="cx-callout">
          <Glyph glyph="sparkle" color="#ffc177" accent="#b46bff" size={40} />
          <span><strong>{!s.race_id && c.canChooseRace ? 'Choose your race' : 'Choose your class'}</strong> The Office of Questionable Qualifications is ready for you.</span>
          <span className="btn sm primary">Begin</span>
        </Link>
      ) : points ? (
        <Link href="/crawler/identity#attributes" className="cx-callout">
          <Glyph glyph="bolt" color="#ffc177" accent="#b46bff" size={40} />
          <span><strong>{points} stat {points === 1 ? 'point' : 'points'} to spend</strong> Make your crawler stronger, faster or more charming.</span>
          <span className="btn sm primary">Allocate Stat Points</span>
        </Link>
      ) : null}

      {/* ------------------------------------------------------------ mission deck */}
      <nav className="cx-deck" aria-label="Academic quick access">
        <a href="#cx-obj"><Glyph glyph="clipboard" color="#ffc177" size={30} /><span>Objectives<small>{openObjectives ? `${openObjectives} awaiting` : 'All verified'}</small></span></a>
        <Link href="/crawler/checkpoint"><Glyph glyph="bolt" color="#99dabd" size={30} /><span>Live Checkpoint<small>Answer when your teacher opens one</small></span></Link>
        <Link href="/crawler/quests"><Glyph glyph="map" color="#c5aeff" size={30} /><span>Quests<small>{quests.length} side quest{quests.length === 1 ? '' : 's'}</small></span></Link>
        <Link href="/crawler/checkpoint#song-of-the-week"><Glyph glyph="megaphone" color="#98cef6" size={30} /><span>Song of the Week<small>Rate this week’s song</small></span></Link>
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
          <BroadcastPanel studentId={user.id} compact />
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
