import { paintedArt } from '@/lib/art/painted'
import './map.css'
import Link from 'next/link'
import { floorStates } from './floor-states'
import { requireStudent } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { ContentArt, FloorScene } from '@/components/art'
import { WORLDS, isMajorBossWeek, weekForFloor, worldForFloor, type World } from '@/lib/worlds'

export const metadata = { title: 'Dungeon Map' }

type NodeState = 'cleared' | 'current' | 'open' | 'locked'
const STATE_LABEL: Record<NodeState, string> = { cleared: 'Cleared', current: 'You are here', open: 'Open', locked: 'Locked' }
// Node positions along each world's route (x %, y %). The middle week dips so the path reads as a trail, not a table.
const SPOTS: [number, number][] = [[16, 62], [50, 34], [84, 58]]

/**
 * The season map: three worlds as cinematic panels, each with a trail through its three weeks and its world boss at
 * the end, joined by world gates. Below, one dossier per week. Presentation only: the same floor_states and
 * objectives queries as before, so the calendar, XP and schema are untouched.
 */
export default async function MapPage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const floors = await db.query<Row>(`select id, kind, name, description, data from content where kind = 'floor' and status = 'published' order by sort_order`)
  const states = await floorStates(db, c)
  const objectives = c.season ? await db.query<Row>(`select o.floor_number, o.title, o.category, o.game_label, o.optional, p.status from objectives o
    left join objective_progress p on p.objective_id = o.id and p.student_id = $1 where o.season_id = $2 and o.grade = $3 order by o.floor_number, o.due_on nulls last`, [user.id, c.season.id, c.s.campaign_grade]) : []
  const byNum = new Map(states.map(s => [s.floor_number as number, s]))
  const here = weekForFloor(c.floor)
  const stateOf = (n: number): NodeState => {
    const st = byNum.get(n)
    if (!st?.released) return 'locked'
    if (n === here) return 'current'
    return st.boss_defeated_at ? 'cleared' : 'open'
  }
  const floorFor = (n: number) => floors.find(f => Number(f.data?.number) === n)
  const cleared = states.filter(s => s.boss_defeated_at).length
  const worldState = (w: World) => {
    const s = w.weeks.map(stateOf)
    if (s.every(x => x === 'cleared')) return 'cleared'
    if (w.weeks.includes(here)) return 'current'
    return s.every(x => x === 'locked') ? 'locked' : 'open'
  }
  const objsFor = (n: number) => objectives.filter(o => o.floor_number === n)

  return (
    <div className="wm">
      <header className="wm-head">
        <div>
          <p className="wm-kicker">{c.season?.name ?? 'No active season'} · {c.s.campaign_grade} grade campaign</p>
          <h1>Dungeon Map</h1>
          <p className="wm-sub">Three worlds, nine academic weeks. Your teacher opens each week and confirms boss victories. Your XP level is separate: it is yours alone.</p>
        </div>
        <dl className="wm-stats">
          <div><dt>Location</dt><dd>{worldForFloor(here).name} · Week {here}</dd></div>
          <div><dt>Bosses cleared</dt><dd>{cleared} / 9</dd></div>
        </dl>
      </header>

      <nav className="wm-route" aria-label="Season route">
        {WORLDS.map((w, wi) => {
          const ws = worldState(w)
          return (
            <div key={w.id} className="wm-leg">
              {wi > 0 && <div className={`wm-gate is-${ws === 'locked' ? 'locked' : 'open'}`} aria-hidden="true"><span /><b>{ws === 'locked' ? 'Gate sealed' : 'Gate open'}</b></div>}
              <section className={`wm-world is-${ws}`} style={{ ['--acc' as string]: w.accent, ['--glow' as string]: w.glow }} aria-labelledby={`wm-w${w.number}`}>
                <div className="wm-scene" aria-hidden="true" style={{ backgroundImage: `url(${paintedArt('world-'+w.id) ?? w.scene})` }} />
                <div className="wm-world-text">
                  <p className="wm-world-k">World {w.number} · Weeks {w.weeks[0]}–{w.weeks[2]}{ws === 'cleared' ? ' · Cleared' : ws === 'current' ? ' · You are here' : ''}</p>
                  <h2 id={`wm-w${w.number}`}>{w.name}</h2>
                  <p>{w.summary}</p>
                </div>
                <div className="wm-trail">
                  <svg className="wm-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    {[0, 1].map(i => {
                      const [x0, y0] = SPOTS[i], [x1, y1] = SPOTS[i + 1], mid = (x0 + x1) / 2
                      const reached = ['cleared', 'current'].includes(stateOf(w.weeks[i + 1]))
                      return <path key={i} className={reached ? 'wm-path-lit' : 'wm-path-base'} d={`M${x0} ${y0} C ${mid} ${y0}, ${mid} ${y1}, ${x1} ${y1}`} />
                    })}
                  </svg>
                  <ol>
                    {w.weeks.map((n, i) => {
                      const st = stateOf(n), f = floorFor(n), boss = isMajorBossWeek(n), objs = objsFor(n)
                      const name = st === 'locked' ? 'Sealed by Management' : (f?.name as string ?? `Week ${n}`)
                      return (
                        <li key={n} className={`wm-node is-${st}${boss ? ' is-boss' : ''}`} style={{ left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%` }}>
                          <a href={`#week-${n}`} aria-label={`Week ${n}: ${name}. ${STATE_LABEL[st]}.${boss ? ' World boss.' : ''}${objs.length && st !== 'locked' ? ` ${objs.filter(o => o.status).length} of ${objs.length} objectives done.` : ''}`}>
                            <span className="wm-pin" aria-hidden="true">
                              {st === 'cleared' ? <NodeIcon kind="check" /> : st === 'locked' ? <NodeIcon kind="lock" /> : boss ? <NodeIcon kind="crown" /> : <b>{n}</b>}
                            </span>
                            <span className="wm-label" aria-hidden="true">Week {n}{boss ? <small>World boss</small> : null}</span>
                            {st === 'current' && <span className="wm-here" aria-hidden="true">You are here</span>}
                          </a>
                        </li>)
                    })}
                  </ol>
                </div>
              </section>
            </div>)
        })}
      </nav>

      {WORLDS.map(w => (
        <section key={w.id} className="wm-dossiers" style={{ ['--acc' as string]: w.accent }} aria-label={`${w.name} weeks`}>
          <h2 className="wm-dh"><span>World {w.number}</span>{w.name}</h2>
          <ol className="wm-cards">
            {w.weeks.map(n => {
              const f = floorFor(n), st = stateOf(n), info = byNum.get(n), objs = objsFor(n)
              const done = objs.filter(o => o.status).length
              if (!f) return null
              return (
                <li key={n} id={`week-${n}`} className={`wm-card is-${st}`} tabIndex={-1}>
                  <div className="wm-card-art"><FloorScene floor={f as never} /><span className="wm-chip">{STATE_LABEL[st]}</span></div>
                  <div className="wm-card-body">
                    <p className="wm-card-k">Week {n}{isMajorBossWeek(n) ? ' · World boss week' : ''}</p>
                    <h3>{st === 'locked' ? 'Sealed by Management' : f.name as string}</h3>
                    {st === 'locked'
                      ? <p className="dim">The System is still installing this week. Estimated completion: whenever your teacher says so.</p>
                      : <>
                        <p className="muted">{f.description as string}</p>
                        {objs.length > 0 && <>
                          <div className="wm-obj-head"><strong>Objectives</strong><span>{done}/{objs.length}</span></div>
                          <ul className="wm-objs">{objs.map((o, i) => <li key={i} className={o.status ? 'done' : ''}><span aria-hidden="true">{o.status === 'complete' ? '✔' : o.status === 'excused' ? '–' : '○'}</span><span><strong>{o.category as string}:</strong> {o.title as string}{o.game_label ? <span className="dim"> ({o.game_label as string})</span> : null}{o.optional ? <span className="dim"> · optional</span> : null}<span className="sr-only">{o.status === 'complete' ? ' (complete)' : o.status === 'excused' ? ' (excused)' : ' (not done yet)'}</span></span></li>)}</ul>
                        </>}
                        {info?.boss_id && (
                          <div className={`wm-boss${info.boss_defeated_at ? ' is-down' : ''}`}>
                            <ContentArt item={{ id: info.boss_id as string, kind: 'boss', name: info.boss_name as string, data: info.boss_data as Record<string, unknown> }} size={72} />
                            <div><strong>{isMajorBossWeek(n) ? 'World boss' : 'Weekly encounter'}: {info.boss_name as string}</strong><br /><span className="dim">{info.boss_defeated_at ? `Defeated ${new Date(info.boss_defeated_at as string).toLocaleDateString()}` : (info.boss_desc as string)}</span></div>
                          </div>)}
                        {st === 'current' && <Link className="btn primary wm-go" href="/crawler#cx-obj">Go to this week’s objectives</Link>}
                      </>}
                  </div>
                </li>)
            })}
          </ol>
        </section>))}
    </div>
  )
}

function NodeIcon({ kind }: { kind: 'check' | 'lock' | 'crown' }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {kind === 'check' && <path d="M5 12.5l4.5 4.5L19 7.5" />}
      {kind === 'lock' && <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>}
      {kind === 'crown' && <path d="M4 17h16M5 17l-1-9 5 4 3-6 3 6 5-4-1 9" />}
    </svg>
  )
}
