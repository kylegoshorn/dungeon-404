import { requireRole, demoModeEnabled } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { demoLogin } from '@/app/actions/auth'
import { Admin } from './admin'

export const metadata = { title: 'Demo Controls' }

export default async function AdminPage() {
  await requireRole('admin')
  const db = await getDb()
  const [stats] = await db.query<Row>(`select (select count(*)::int from students) as students, (select count(*)::int from classrooms) as classes, (select count(*)::int from xp_events) as xp_events,
    (select count(*)::int from loot_boxes) as boxes, (select count(*)::int from content where status = 'published') as published, (select count(*)::int from app_users where not is_demo) as real_accounts`)
  const teachers = await db.query<Row>(`select id, display_name from app_users where role in ('teacher','admin') and active order by role desc, display_name`)
  const views = await db.query<Row>(`(select u.id, u.role, u.display_name as label from app_users u where u.is_demo and u.role = 'teacher' limit 1)
    union all (select distinct on (c.id) s.user_id, 'student', s.crawler_name || ' (' || c.name || ', Lv ' || s.level || ')' from students s join classrooms c on c.id = s.classroom_id order by c.id, s.xp desc)`)
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Administrator</div><h1>Demo Controls</h1></div></div>
      <section className="panel">
        <div className="panel-title"><h2>Environment</h2></div>
        <div className="stats">{Object.entries(stats).map(([k, v]) => <div key={k} className="stat"><div className="k">{k.replace('_', ' ')}</div><div className="v">{v}</div></div>)}</div>
        <p className="dim">Database: {process.env.DATABASE_URL ? 'Postgres (DATABASE_URL)' : 'embedded local database (.data/pglite)'} · Demo mode {demoModeEnabled() ? 'on' : 'off'}</p>
      </section>
      <section className="panel">
        <div className="panel-title"><h2>View switcher</h2></div>
        <p className="dim">Signs you in as a demo account so you can see exactly what they see. Use “Sign out” to return.</p>
        <div className="row">{views.map(v => <form key={v.id} action={demoLogin}><input type="hidden" name="userId" value={v.id} /><button className="btn sm">{v.role === 'teacher' ? 'Teacher view' : `Student: ${v.label}`}</button></form>)}
          <a className="btn sm" href="/display" target="_blank">Projector view ↗</a></div>
      </section>
      <Admin teachers={teachers.map(t => ({ id: t.id as string, name: t.display_name as string }))} realAccounts={stats.real_accounts} />
    </div>
  )
}
