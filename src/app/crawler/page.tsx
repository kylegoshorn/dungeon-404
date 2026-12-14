import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getCrawler, getDashboard } from '@/lib/crawler-data'
import { Avatar, ClassEmblem, ContentArt, Glyph } from '@/components/art'
import { SystemTicker, CompanionQuip } from '@/components/ticker'
import { LiveCheckpoint } from '@/components/live-checkpoint'
import { LINES } from '@/lib/content/announcer'
import type { ContentLike } from '@/components/art'

export const metadata = { title: 'Crawler Interface' }

const SLOT_LABELS: [string, string][] = [['companion', 'Companion'], ['headwear', 'Headwear'], ['accessory', 'Accessory'], ['tool', 'Tool'], ['artifact', 'Artifact'], ['title', 'Title'], ['frame', 'Frame'], ['background', 'Backdrop']]

export default async function CrawlerInterface() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const d = await getDashboard(c)
  const s = c.s
  const pct = d.collection.total ? Math.round((d.collection.owned / d.collection.total) * 100) : 0
  const required = d.objectives.filter(o => !o.optional)
  const quests = d.objectives.filter(o => o.optional)
  const latest = d.announcements[0]
  const companion = c.equipped.companion
  return (
    <div className="stack" style={{ gap: '1rem' }}>
      <div className="page-head">
        <div><div className="kicker">Crawler Interface · {c.season?.name ?? 'Off-season'}</div><h1>Welcome back, {s.crawler_name}</h1></div>
        <div className="row"><span className="chip">{s.classroom_name}</span><span className="chip on">Floor {c.floor}</span></div>
      </div>

      {(c.canChooseRace && !s.race_id) || (c.canChooseClass && !s.class_id) ? (
        <Link href="/crawler/character" className="panel hazard" style={{ display: 'flex', gap: '1rem', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
          <Glyph glyph="sparkle" color="#ffd23f" accent="#b46bff" size={56} />
          <div className="grow"><div className="display-font" style={{ fontSize: '1.3rem', color: 'var(--hazard)' }}>{!s.race_id && c.canChooseRace ? 'RACE SELECTION UNLOCKED' : 'CLASS SELECTION UNLOCKED'}</div><div className="muted">The Office of Questionable Qualifications is ready for you. Tap to begin the selection event.</div></div>
          <span className="btn primary">Begin</span>
        </Link>
      ) : null}

      <LiveCheckpoint />
      <Link className="btn" style={{justifySelf:'start'}} href="/crawler/broadcast">The Broadcast Room</Link>

      <div className="hud">
        <section className="panel" aria-labelledby="id-h">
          <h2 id="id-h" className="sr">Your crawler</h2>
          <div className="identity">
            <div style={{ position: 'relative' }}>
              <Avatar size={170} raceArt={(c.race?.data?.art as string) ?? 'human'} palette={s.palette} frameArt={c.equipped.frame?.data?.art as string} backgroundArt={c.equipped.background?.data?.art as string} headwear={c.equipped.headwear as ContentLike} accessory={c.equipped.accessory as ContentLike} label={`${s.crawler_name}'s portrait`} />
              <span style={{ position: 'absolute', left: -6, bottom: -4 }}><ClassEmblem klass={c.klass as ContentLike} size={54} /></span>
            </div>
            <div className="stack" style={{ gap: '.45rem' }}>
              <p className="name">{s.crawler_name}</p>
              <div className="title">« {c.title} »</div>
              <div><strong>{c.race?.name ?? 'Unregistered Crawler'}</strong> · <strong>{c.klass?.name ?? 'Unemployed'}</strong></div>
              {c.combo && <div className="combo">{c.combo}</div>}
              <div>
                <div className="row" style={{ justifyContent: 'space-between' }}><span className="mono">LEVEL {c.progress.level}{c.progress.max ? ' · MAX' : ''}</span><span className="mono dim">{c.progress.max ? 'Maximum level reached' : `${c.progress.needed} XP to level ${c.progress.level + 1}`}</span></div>
                <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.progress.pct} aria-label="Progress to next level"><span style={{ width: `${c.progress.pct}%` }} /></div>
              </div>
            </div>
          </div>
          <div className="stats" style={{ marginTop: '1rem' }}>
            <div className="stat"><div className="k">Total XP</div><div className="v gold">{s.xp}</div></div>
            <div className="stat"><div className="k">Level</div><div className="v portal">{s.level}</div></div>
            <div className="stat"><div className="k">Floor</div><div className="v term">B{c.floor}</div></div>
            <Link href="/crawler/loot" className="stat" style={{ textDecoration: 'none', color: 'inherit' }}><div className="k">Unopened Boxes</div><div className="v gold">{c.unopened}</div></Link>
            <div className="stat"><div className="k">Keycards</div><div className="v" role="img" aria-label={`Copper ${s.copper_key ? 'earned' : 'not yet'}, Jade ${s.jade_key ? 'earned' : 'not yet'}, Crystal ${s.crystal_key ? 'earned' : 'not yet'}`}>
              <span style={{ opacity: s.copper_key ? 1 : .25 }}><Glyph glyph="key" color="#d9734e" size={28} /></span><span style={{ opacity: s.jade_key ? 1 : .25 }}><Glyph glyph="key" color="#4fd18b" size={28} /></span><span style={{ opacity: s.crystal_key ? 1 : .25 }}><Glyph glyph="key" color="#9cd6ff" size={28} /></span></div></div>
            <div className="stat"><div className="k">Salvage</div><div className="v">{s.salvage}</div></div>
          </div>
          {companion && (
            <div className="row" style={{ marginTop: '1rem' }}>
              <ContentArt item={companion as ContentLike} size={64} />
              <CompanionQuip name={companion.name} quips={c.cfg.companionQuips ? (companion.data?.quips as string[]) ?? [] : []} />
            </div>
          )}
        </section>

        <div className="stack">
          <section className="panel system-panel" aria-label="System announcements">
            <SystemTicker latest={latest ? { headline: latest.headline, body: latest.body, expression: latest.expression } : null} idle={LINES.idle.body} />
          </section>
          <section className="panel" aria-labelledby="obj-h">
            <div className="panel-title"><h2 id="obj-h">Current Academic Objectives</h2><Link href="/crawler/map" className="btn xs">Map</Link></div>
            {required.length ? <ul className="list">{required.map(o => (
              <li key={o.id} className="objective">
                <span role="img" className={`check ${o.status === 'complete' ? 'done' : o.status === 'excused' ? 'excused' : ''}`} aria-label={o.status === 'complete' ? 'Verified complete' : o.status === 'excused' ? 'Excused' : 'Not yet verified'}>{o.status === 'complete' ? '✓' : o.status === 'excused' ? '–' : ''}</span>
                <div className="grow"><div className="t">{o.title}</div><div className="s"><span className="cat">{o.category}</span> · {o.game_label || 'Objective'} · Floor {o.floor_number}{o.due_on ? ` · Due ${new Date(o.due_on + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}</div></div>
              </li>))}</ul> : <p className="muted">No objectives have been posted for your floor yet.</p>}
            <p className="dim" style={{ marginTop: '.6rem' }}>Checkmarks appear only after your teacher verifies an objective. Official grades live in Canvas.</p>
          </section>
          {quests.length > 0 && <section className="panel" aria-labelledby="q-h"><div className="panel-title"><h2 id="q-h">Optional Side Quests</h2></div><ul className="list">{quests.map(o => <li key={o.id}><Glyph glyph="map" color="#e0a85c" size={34} /><div className="grow"><div className="t">{o.title}</div><div className="s">{o.category} · {o.status === 'complete' ? 'Complete' : 'Available'}</div></div></li>)}</ul></section>}
        </div>
      </div>

      {d.events.map(e => (
        <section key={e.id} className="panel hazard" aria-label={`Classroom event ${e.name}`}>
          <div className="row"><Glyph glyph={e.art} color="#ffd23f" size={56} /><div className="grow"><div className="floor-tag">CLASSROOM EVENT IN PROGRESS</div><h2 style={{ margin: 0 }}>{e.name}</h2><p className="muted" style={{ margin: 0 }}>{e.announcement}</p></div></div>
          {e.mode === 'collective' && <div style={{ marginTop: '.6rem' }}><div className="row" style={{ justifyContent: 'space-between' }}><span className="mono">CLASS PROGRESS</span><span className="mono">{Math.min(e.progress, e.goal)} / {e.goal}</span></div><div className="bar gold"><span style={{ width: `${Math.min(100, Math.round((e.progress / e.goal) * 100))}%` }} /></div></div>}
          <p className="dim" style={{ marginTop: '.4rem' }}>Objective: {e.objective}</p>
        </section>
      ))}

      <div className="grid cols-3">
        <section className="panel" aria-labelledby="eq-h">
          <div className="panel-title"><h2 id="eq-h">Equipped</h2><Link className="btn xs" href="/crawler/inventory">Change</Link></div>
          <div className="slots">{SLOT_LABELS.map(([slot, label]) => { const it = c.equipped[slot]; return <div key={slot} className="slot">{it ? <ContentArt item={it as ContentLike} size={56} /> : <span className="empty">+</span>}<span>{it?.name ?? label}</span></div> })}</div>
        </section>
        <section className="panel" aria-labelledby="ach-h">
          <div className="panel-title"><h2 id="ach-h">Recent Achievements</h2><Link className="btn xs" href="/crawler/codex?tab=achievement">All</Link></div>
          {d.achievements.length ? <ul className="list">{d.achievements.map(a => <li key={a.id}><ContentArt item={a as ContentLike} size={42} /><div className="grow"><div className="t">{a.name}</div><div className="s">{a.description}</div></div></li>)}</ul> : <p className="muted">None yet. The System is watching (supportively).</p>}
        </section>
        <section className="panel" aria-labelledby="up-h">
          <div className="panel-title"><h2 id="up-h">Upcoming Unlocks</h2></div>
          <ul className="list">{d.upcoming.map(u => <li key={u.label}><span className="chip">Lv {u.at}</span><span className="grow">{u.label}</span></li>)}</ul>
          <div style={{ marginTop: '.8rem' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}><span className="mono">CODEX COLLECTION</span><span className="mono">{d.collection.owned}/{d.collection.total} · {pct}%</span></div>
            <div className="bar green"><span style={{ width: `${pct}%` }} /></div>
          </div>
        </section>
        {d.ranking && (
          <section className="panel" aria-labelledby="rank-h">
            <div className="panel-title"><h2 id="rank-h">Class Rankings</h2><span className="chip">You: #{d.ranking.rank} of {d.ranking.total}</span></div>
            <ol className="list">{d.ranking.top.map((r, i) => <li key={r.user_id} style={r.user_id === s.user_id ? { borderColor: 'var(--hazard)' } : undefined}><span className="mono" style={{ width: 24 }}>#{i + 1}</span><span className="grow">{r.crawler_name}</span><span className="mono dim">Lv {r.level}</span></li>)}</ol>
            <p className="dim">Rankings are shown because your teacher enabled them. They are just for fun.</p>
          </section>
        )}
        <section className="panel" aria-labelledby="feed-h">
          <div className="panel-title"><h2 id="feed-h">System Log</h2><Link className="btn xs" href="/crawler/feed">History</Link></div>
          <ul className="list">{d.announcements.slice(0, 4).map(a => <li key={a.id}><span className="grow"><span className="t mono" style={{ color: 'var(--term)', fontSize: '.85rem' }}>{a.headline}</span></span></li>)}</ul>
        </section>
        {d.ad && <aside className="ad" aria-label="Fictional in-world advertisement"><Glyph glyph="megaphone" color="#ffd23f" size={44} /><div><div className="sponsor">Fictional sponsor message</div><div className="name">{d.ad.name}</div><div className="muted">{d.ad.description}</div></div></aside>}
      </div>
    </div>
  )
}
