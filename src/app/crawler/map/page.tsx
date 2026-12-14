import { floorStates } from './floor-states'
import { requireStudent } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { ContentArt, FloorScene } from '@/components/art'
import { WORLDS, isMajorBossWeek, worldForFloor } from '@/lib/worlds'

export const metadata = { title: 'Dungeon Map' }

export default async function MapPage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const floors = await db.query<Row>(`select id, kind, name, description, data from content where kind = 'floor' and status = 'published' order by sort_order`)
  const states = await floorStates(db,c)
  const objectives = c.season ? await db.query<Row>(`select o.floor_number, o.title, o.category, o.game_label, o.optional, p.status from objectives o
    left join objective_progress p on p.objective_id = o.id and p.student_id = $1 where o.season_id = $2 and o.grade = $3 order by o.floor_number, o.due_on nulls last`, [user.id, c.season.id, c.s.campaign_grade]) : []
  const byNum = new Map(states.map(s => [s.floor_number as number, s]))
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">{c.season?.name ?? 'No active season'} · {c.s.campaign_grade} grade campaign</div><h1>Dungeon Map</h1></div>
        <p className="muted" style={{ maxWidth: 460 }}>Three worlds, nine academic weeks. Your teacher opens each week and confirms boss victories. Your XP level is separate: it is yours alone.</p></div>
      {WORLDS.map(w => (
      <section key={w.id} aria-labelledby={`world-${w.number}`} className="stack">
        <div className="world-heading"><div className="kicker" style={{ color: w.accent }}>World {w.number} · Weeks {w.weeks[0]}–{w.weeks[2]}</div><h2 id={`world-${w.number}`} style={{ margin: 0 }}>{w.name}</h2><p className="muted" style={{ margin: 0 }}>{w.summary}</p></div>
      <ol className="map" aria-label={`${w.name} weeks`}>
        {floors.filter(f => worldForFloor(Number(f.data?.number)).number === w.number).map(f => {
          const n = Number(f.data?.number); const st = byNum.get(n); const released = !!st?.released
          const objs = objectives.filter(o => o.floor_number === n)
          const done = objs.filter(o => o.status).length
          const current = n === c.floor
          return (
            <li key={f.id as string} className={`panel map-floor ${released ? '' : 'locked'} ${current ? 'current' : ''}`}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h3 style={{ margin: 0 }}>Week {n}: {released ? f.name as string : 'Sealed by Management'}</h3>
                <span className={`chip ${released ? 'on' : ''}`}>{!released ? 'Locked' : st?.boss_defeated_at ? 'Cleared' : current ? 'You are here' : 'Open'}</span>
              </div>
              <div style={{ filter: released ? undefined : 'grayscale(1) brightness(.45)' }}><FloorScene floor={f as never} /></div>
              {released ? <>
                <p className="muted">{f.description as string}</p>
                {objs.length > 0 && <>
                  <div className="row" style={{ justifyContent: 'space-between' }}><strong className="mono">OBJECTIVES</strong><span className="mono">{done}/{objs.length}</span></div>
                  <ul className="plain">{objs.map((o, i) => <li key={i}>{o.status === 'complete' ? '✔' : o.status === 'excused' ? '–' : '○'} <strong>{o.category as string}:</strong> {o.title as string}{o.game_label ? <span className="dim"> ({o.game_label as string})</span> : null}{o.optional ? <span className="dim"> · optional</span> : null}</li>)}</ul>
                </>}
                {st?.boss_id && (
                  <div className="row" style={{ alignItems: 'center', gap: '.8rem' }}>
                    <span style={{ filter: st.boss_defeated_at ? 'grayscale(.7)' : undefined }}><ContentArt item={{ id: st.boss_id as string, kind: 'boss', name: st.boss_name as string, data: st.boss_data as Record<string, unknown> }} size={72} /></span>
                    <div><strong>{isMajorBossWeek(n) ? 'World boss' : 'Weekly encounter'}: {st.boss_name as string}</strong><br /><span className="dim">{st.boss_defeated_at ? `Defeated ${new Date(st.boss_defeated_at as string).toLocaleDateString()}` : (st.boss_desc as string)}</span></div>
                  </div>)}
              </> : <p className="dim">The System is still installing this week. Estimated completion: whenever your teacher says so.</p>}
            </li>)
        })}
      </ol>
      </section>))}
    </div>
  )
}
