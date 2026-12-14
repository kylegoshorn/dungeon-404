import Link from 'next/link'
import {currentInstructionalWeek} from '@/lib/season/server'
import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { SystemFace, FloorScene, ContentArt, Corp } from '@/components/art'
import { AutoRefresh } from './refresh'
import { locationLabel } from '@/lib/worlds'

export const metadata = { title: 'Projector Display' }
export const dynamic = 'force-dynamic'

// Projector mode: crawler tags only, never real names, XP deductions, help counts or private data.
export default async function Display({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireStaff()
  const { c } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, c)
  if (!cls) return <p>No classes.</p>
  const [[season], events, feed, ad] = await Promise.all([
    db.query<Row>(`select id, name from seasons where status = 'active'`),
    db.query<Row>(`select name, objective, progress, goal, mode from classroom_events where status = 'active' and $1 = any(classroom_ids) order by created_at desc limit 2`, [cls.id]),
    db.query<Row>(`select headline, body, expression, created_at from announcements where classroom_id = $1 and is_public order by created_at desc limit 6`, [cls.id]),
    db.query<Row>(`select name, description from content where kind = 'ad' and status = 'published' order by random() limit 1`),
  ])
  const floors = season ? await db.query<Row>(`select fs.floor_number, fs.released, fs.boss_defeated_at, f.id, f.kind, f.name, f.data, b.id as bid, b.name as boss, b.data as bdata
    from floor_states fs join content f on f.id = fs.floor_id left join content b on b.id = fs.boss_id where fs.season_id = $1 and fs.grade = $2 order by fs.floor_number`, [season.id, cls.campaign_grade]) : []
  const released = [...floors].reverse().find(f => f.released) ?? floors[0]
  const week=season?await currentInstructionalWeek(db,season.id,cls.campaign_grade,released?.floor_number??1):1
  const current=floors.find(f=>f.floor_number===week)??released
  const top = cls.rankings_enabled ? await db.query<Row>(`select s.crawler_name, s.level, s.xp from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = $1 order by s.xp desc limit 5`, [cls.id]) : []
  const latest = feed[0]
  return (
    <main className="display">
      <AutoRefresh seconds={15} />
      <header style={{ gridColumn: '1 / -1' }} className="row">
        <Link className="btn" href={'/display/lesson?c='+cls.id}>Today’s lesson</Link><Corp /><h1 style={{ margin: 0 }}>DUNGEON <span style={{ color: 'var(--hazard)' }}>404</span></h1>
        <span className="spacer" /><span className="chip">{cls.name}</span><span className="chip">{season?.name ?? ''}</span>
      </header>
      <section className="stack">
        <div className="panel row" style={{ alignItems: 'center', gap: '1.5em' }}>
          <SystemFace expression={latest?.expression ?? 'smug'} size={170} />
          <div style={{ flex: 1 }}><div className="mono" style={{ color: 'var(--term)' }}>H.A.L.L. MONITOR SAYS</div>
            <div className="big" style={{ fontSize: '1.6em' }}>{latest?.headline ?? 'ALL SYSTEMS NOMINAL'}</div>
            <p style={{ fontSize: '.9em' }}>{latest?.body ?? 'Education is mandatory. Escape not found.'}</p></div>
        </div>
        {current && <div className="panel">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ margin: 0 }}>{locationLabel(current.floor_number)}: {current.name}</h2>
            {current.bid && <span className="chip">{current.boss_defeated_at ? 'BOSS DEFEATED' : `Boss: ${current.boss}`}</span>}</div>
          <FloorScene floor={current as never} />
          <div className="depth" style={{ marginTop: ".6em" }} role="group" aria-label="Week progress">{floors.map(f => <a key={f.floor_number} className={f.boss_defeated_at ? 'done' : f.released ? 'open' : ''} aria-label={`Week ${f.floor_number}`}>{f.floor_number}</a>)}</div>
        </div>}
      </section>
      <section className="stack">
        {events.map(e => <div key={e.name} className="panel"><div className="mono" style={{ color: 'var(--orange)' }}>CLASSROOM EVENT · {e.mode}</div><h2>{e.name}</h2><p>{e.objective}</p>
          <div className="bar gold" style={{ height: 34 }}><span style={{ width: `${Math.min(100, (e.progress / e.goal) * 100)}%` }} /></div><div className="big" style={{ fontSize: '1.4em' }}>{e.progress} / {e.goal}</div></div>)}
        {cls.rankings_enabled && <div className="panel"><h2>Top crawlers</h2><ol>{top.map(t => <li key={t.crawler_name}><strong>{t.crawler_name}</strong> · Lv {t.level}</li>)}</ol></div>}
        {current?.bid && !current.boss_defeated_at && <div className="panel row"><ContentArt item={{ id: current.bid, kind: 'boss', name: current.boss, data: current.bdata }} size={120} /><div><div className="mono dim">CURRENT BOSS</div><h2>{current.boss}</h2></div></div>}
        <div className="panel"><h2>System feed</h2><ul className="plain">{feed.slice(1, 5).map((f, i) => <li key={i}><strong>{f.headline}</strong></li>)}</ul></div>
        {ad[0] && <div className="panel hazard"><div className="mono dim">A MESSAGE FROM GLIMMERDYNE</div><strong>{ad[0].name}</strong><p style={{ margin: 0 }}>{ad[0].description}</p></div>}
      </section>
    </main>
  )
}
