'use client'
import { useState, useTransition } from 'react'
import { Fragment } from 'react'
import { isMajorBossWeek, weekInWorld, worldForFloor } from '@/lib/worlds'
import { useRouter } from 'next/navigation'
import { ContentArt, FloorScene } from '@/components/art'
import { floorAction, setFloorBossAction, createSeasonAction } from '@/app/actions/teacher'

type Floor = { floor_number: number; released: boolean; boss_defeated_at: string | null; boss_id: string | null; floor_name: string; floor_data: Record<string, unknown>; floor_id: string; boss_name: string | null; boss_data: Record<string, unknown> | null; objectives: number }

export function Campaign({ scheduled=false, grade, floors, bosses, seasons, isAdmin }: { scheduled?:boolean; grade: string; floors: Floor[]; bosses: { id: string; name: string }[]; seasons: { id: string; name: string; status: string; starts_on: string; ends_on: string }[]; isAdmin: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [ns, setNs] = useState({ name: '', theme: '', startsOn: '', endsOn: '', copyObjectives: true, carryXp: false })
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); router.refresh() })
  return (
    <div className="stack">
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <ol className="map" style={{ listStyle: 'none', padding: 0 }}>
        {floors.map(f => (<Fragment key={f.floor_number}>
          {weekInWorld(f.floor_number) === 1 && f.floor_number <= 9 ? <li className="world-heading"><h2 style={{ margin: '.6rem 0 0' }}>World {worldForFloor(f.floor_number).number} · {worldForFloor(f.floor_number).name}</h2><p className="muted" style={{ margin: 0 }}>Weeks {worldForFloor(f.floor_number).weeks[0]}–{worldForFloor(f.floor_number).weeks[2]} · {worldForFloor(f.floor_number).setting} · Major boss at the end of Week {worldForFloor(f.floor_number).bossWeek}</p></li> : null}
          <li className={`panel map-floor ${f.released ? '' : 'locked'}`}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>Week {f.floor_number}: {f.floor_name}{isMajorBossWeek(f.floor_number) ? ' · World boss' : ''}</h3>
              <span className={`chip ${f.released ? 'on' : ''}`}>{f.released ? (f.boss_defeated_at ? 'Cleared' : 'Released') : 'Locked'}</span></div>
            <div style={{ filter: f.released ? undefined : 'grayscale(1) brightness(.6)' }}><FloorScene floor={{ id: f.floor_id, kind: 'floor', name: f.floor_name, data: f.floor_data }} /></div>
            <div className="dim">{f.objectives} objectives</div>
            <div className="row">
              <button className={`btn sm ${f.released ? 'ghost' : 'term'}`} disabled={pending} onClick={() => (f.released ? confirm(`Lock floor ${f.floor_number} again? Students keep everything they earned.`) : true) && run(() => floorAction(grade, f.floor_number, f.released ? 'lock' : 'release'), f.released ? 'Floor locked' : `Floor ${f.floor_number} released: announcement sent`)}>{f.released ? 'Lock floor' : 'Release floor'}</button>
            </div>
            {(!scheduled||isMajorBossWeek(f.floor_number)) && <div className="row" style={{ alignItems: 'center' }}>
              {f.boss_id && <ContentArt item={{ id: f.boss_id, kind: 'boss', name: f.boss_name ?? '', data: f.boss_data }} size={56} />}
              <select aria-label={`Boss for floor ${f.floor_number}`} value={f.boss_id ?? ''} onChange={e => run(() => setFloorBossAction(grade, f.floor_number, e.target.value), 'Boss updated')}>{bosses.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
              <button className={`btn sm ${f.boss_defeated_at ? 'ghost' : 'primary'}`} disabled={pending || !f.released} onClick={() => run(() => floorAction(grade, f.floor_number, f.boss_defeated_at ? 'undefeat' : 'defeat'), f.boss_defeated_at ? 'Boss reset' : 'Boss defeated! Celebration sent to the campaign')}>{f.boss_defeated_at ? 'Undo defeat' : 'Confirm boss defeated'}</button>
            </div>
            }<p className="dim" style={{ margin: 0 }}>Boss victories require verified academic completion or teacher confirmation.</p>
          </li>
        </Fragment>))}
      </ol>
      <section id="seasons" className="panel">
        <div className="panel-title"><h2>Seasons</h2></div>
        <table><tbody>{seasons.map(s => <tr key={s.id}><td><strong>{s.name}</strong></td><td className="dim">{s.starts_on} → {s.ends_on}</td><td><span className={`chip ${s.status === 'active' ? 'on' : ''}`}>{s.status}</span></td></tr>)}</tbody></table>
        {isAdmin ? (
          <form className="stack" style={{ marginTop: '1rem' }} onSubmit={e => { e.preventDefault(); if (confirm('Start the new season now? The current season will be archived.')) run(() => createSeasonAction(ns), 'New season started') }}>
            <h3>Start a new season</h3>
            <div className="row"><input required placeholder="Season name" value={ns.name} onChange={e => setNs({ ...ns, name: e.target.value })} /><input type="date" required aria-label="Start" value={ns.startsOn} onChange={e => setNs({ ...ns, startsOn: e.target.value })} /><input type="date" required aria-label="End" value={ns.endsOn} onChange={e => setNs({ ...ns, endsOn: e.target.value })} /></div>
            <input placeholder="Theme (optional)" value={ns.theme} onChange={e => setNs({ ...ns, theme: e.target.value })} />
            <label className="row"><input type="checkbox" checked={ns.copyObjectives} onChange={e => setNs({ ...ns, copyObjectives: e.target.checked })} style={{ minHeight: 0 }} /> Duplicate objectives from the current season (without due dates)</label>
            <label className="row"><input type="checkbox" checked={ns.carryXp} onChange={e => setNs({ ...ns, carryXp: e.target.checked })} style={{ minHeight: 0 }} /> Carry XP, levels and keycards over (default: reset, like a new quarter)</label>
            <p className="dim">Races, classes, inventory, achievements and the Codex always carry over. Archived seasons keep their history.</p>
            <button className="btn primary" disabled={pending}>Start season</button>
          </form>) : <p className="dim">Only an administrator can start or archive seasons.</p>}
      </section>
    </div>
  )
}
