import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { curriculumReady } from '@/lib/curriculum/import'
import { loadPlan } from '@/lib/curriculum/pacing'
import { bossAlignment } from '@/lib/curriculum/boss'
import { schoolDate } from '@/lib/season/calendar'
import {CurriculumTracking,type TrackingClass} from './tracking'
import '../curriculum.css'

export const dynamic = 'force-dynamic'
const fmt = (d: string | null) => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—'

export default async function Page({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await curriculumReady(db))) return <div className="stack"><h1>Curriculum Command Center</h1><p className="notice warn">Unavailable · migration 011_curriculum_engine.sql requires approval and application.</p></div>
  const today=schoolDate(new Date()), day = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today
  const classes = await staffClassrooms(db, user)
  const plans = (await Promise.all(classes.map(c => loadPlan(db, user, c.id, day)))).filter(p => p.plan)
  const items = await db.query(`select grade, day_number, title, content->>'world' as world from curriculum_items where owner_id=$1 and retired_at is null and day_number is not null`, [user.id])
  const tracking:TrackingClass[]=plans.map(p=>{
    const rows=p.rows!,live=rows.filter(r=>r.status!=='skipped'),cal=p.calendar!,used=new Set(live.map(r=>r.planned_date).filter(Boolean))
    return {id:String(p.cls.id),label:String(p.cls.name),grade:String(p.cls.campaign_grade),version:Number(p.plan!.version),total:live.length,completed:live.filter(r=>r.status==='completed').length,behind:p.standing!.behind,ahead:p.standing!.ahead,flex:cal.dates.filter(d=>!used.has(d)&&d>=day).length,overflow:live.filter(r=>r.status==='planned'&&!r.planned_date).length,rows:rows.map(r=>({id:String(r.id),label:String(r.label),date:r.planned_date?String(r.planned_date).slice(0,10):null,status:String(r.status),published:Boolean(r.published_at)}))}
  })
  return <div className="stack curriculum pacing">
    <header><div className="kicker">Quarterly curriculum engine</div><h1>Quarterly Pacing Dashboard</h1>
      <p className="muted">Track instruction across every class period, confirm completed lessons and adjust missed days. Viewing {fmt(day)}.</p>
      <form className="row" action="/teacher/curriculum/dashboard"><label>Date<input type="date" name="d" defaultValue={day} /></label><button className="btn ghost">View</button></form></header>
    {!plans.length && <p className="notice">No class has a pacing plan yet. <Link href="/teacher/pacing">Create one</Link>.</p>}
    {tracking.length>0&&<CurriculumTracking key={day} classes={tracking} day={day} today={today}/>}
    {classes.length>plans.length&&<p className="notice warn">{classes.length-plans.length} class periods do not have a pacing plan yet. <Link href="/teacher/pacing">Set up class pacing</Link> before tracking their lessons or declaring closures here.</p>}
    <h2>Detailed class plans</h2>
    {plans.map(p => {
      const rows: any[] = p.rows!, live = rows.filter(r => r.status !== 'skipped'), cal = p.calendar!
      const count = (f: (r: any) => boolean) => live.filter(f).length
      const upcoming = live.filter(r => r.planned_date && r.planned_date >= day)
      const off = new Set(cal.daysOff), seen = new Map<string, number>()
      for (const r of live) if (r.planned_date && !r.same_day) seen.set(r.planned_date, (seen.get(r.planned_date) ?? 0) + 1)
      const conflicts = [
        ...live.filter(r => r.planned_date && off.has(r.planned_date)).map(r => `${r.label} is on a day off (${fmt(r.planned_date)})`),
        ...[...seen].filter(([, n]) => n > 1).map(([d, n]) => `${n} lessons share ${fmt(d)}`),
        ...live.filter(r => r.status === 'planned' && !r.published_at && !r.planned_date).map(r => `${r.label} no longer fits in the quarter (overfill)`),
      ]
      // School days in this class's calendar with nothing planned are open flex time, like "38 planned · +6 flex days".
      const planned = new Set(live.map(r => r.planned_date).filter(Boolean)), openDays = (cal.dates as string[]).filter(d => !planned.has(d)).length
      const dateOf = (n: number) => rows.find(r => r.day_number === n && r.status !== 'skipped')?.planned_date ?? null
      const boss = bossAlignment(p.cls.campaign_grade, items.filter(i => i.grade === p.cls.campaign_grade) as any[], dateOf, cal.dates)
      return <section key={p.cls.id} className="panel stack">
        <div className="row spread"><h2>{p.cls.name}</h2><Link className="btn" href={`/teacher/pacing?c=${p.cls.id}&d=${day}`}>Open class pacing</Link></div>
        <div className="cards">
          <div className="card"><div className="kicker">Lessons</div><strong className="big">{count(r => r.day_number != null)}</strong><small>{count(r => r.status === 'completed')} completed · {count(r => r.status === 'planned')} remaining · {rows.length - live.length} skipped</small></div>
          <div className="card"><div className="kicker">Flexible time</div><strong className="big">{count(r => r.kind === 'flex') + openDays}</strong><small>{count(r => r.kind === 'flex')} flex activit{count(r => r.kind === 'flex') === 1 ? 'y' : 'ies'} · {openDays} open day{openDays === 1 ? '' : 's'} · {count(r => r.kind === 'makeup')} makeup · {count(r => r.kind === 'review')} review · {count(r => (r.tags ?? []).includes('optional') && r.kind !== 'flex')} optional project</small></div>
          <div className="card"><div className="kicker">Pace</div><strong className="big">{p.standing!.behind ? `${p.standing!.behind} behind` : p.standing!.ahead ? `${p.standing!.ahead} ahead` : 'On pace'}</strong><small>Today: {p.standing!.today.map((e: any) => e.label).join(' + ') || 'nothing planned'}</small></div>
          <div className="card"><div className="kicker">Conflicts</div><strong className="big">{conflicts.length}</strong><small>{conflicts.slice(0, 3).join(' · ') || 'None'}</small></div>
        </div>
        <div className="cols-2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12 }}>
          <div><h3>Upcoming assignments</h3><ul>{upcoming.filter(r => r.assessment).slice(0, 5).map(r => <li key={r.id}>{fmt(r.planned_date)} · {r.label}: {r.assessment}</li>)}{!upcoming.some(r => r.assessment) && <li className="muted">None listed in the pacing guide.</li>}</ul></div>
          <div><h3>Upcoming Boss Battles</h3><ul>{upcoming.filter(r => (r.tags ?? []).includes('boss')).map(r => <li key={r.id}>{fmt(r.planned_date)} · {r.label}</li>)}{!upcoming.some(r => (r.tags ?? []).includes('boss')) && <li className="muted">None ahead.</li>}</ul></div>
        </div>
        <details><summary>Boss checkpoint alignment (preview only)</summary>
          <p className="muted small">Compares the curriculum checkpoint days with the game’s existing encounters. Nothing here changes progression, XP, Boss eligibility, loot, keycards or achievements, and Boss completion still requires verified academic evidence.</p>
          <div className="table-wrap"><table><thead><tr><th>#</th><th>Curriculum day</th><th>Curriculum World</th><th>This class’s date</th><th>Game world</th><th>Scheduled encounter</th><th>Conflicts</th></tr></thead><tbody>
            {boss.map(b => <tr key={b.checkpoint}><td>{b.checkpoint}</td><td>Day {b.day}: {b.title ?? '—'}</td><td>{b.curriculumWorld || '—'}</td><td>{fmt(b.date)}{b.week ? ` · week ${b.week}` : ''}</td><td>{b.gameWorld ?? '—'}</td><td>Week {b.encounterWeek} · {b.encounterWorld}</td>
              <td className={b.conflicts.length ? 'warn-text' : ''}>{b.conflicts.join('; ') || 'Aligned'}</td></tr>)}</tbody></table></div>
        </details>
      </section>
    })}
  </div>
}
