import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'

export const metadata = { title: 'Audit History' }

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ a?: string; p?: string }> }) {
  const user = await requireStaff()
  const { a, p } = await searchParams
  const page = Math.max(0, Math.min(200, Number(p) || 0))
  const action = (a ?? '').replace(/[^a-z_.]/g, '').slice(0, 40)
  const db = await getDb()
  // Teachers see their own actions plus actions on their students; admins see everything.
  const rows = await db.query<Row>(`select l.id::text, l.action, l.entity_type, l.entity_id, l.metadata - 'refs' as metadata, l.created_at, u.display_name as actor, s.real_name as student
    from audit_log l left join app_users u on u.id = l.actor_id
    left join students s on l.entity_type = 'student' and s.user_id::text = l.entity_id
    left join classrooms c on c.id = s.classroom_id
    where ($1 = 'admin' or l.actor_id = $2 or c.teacher_id = $2) and ($3 = '' or l.action like $3 || '%')
    order by l.created_at desc limit 100 offset $4`, [user.role, user.id, action, page * 100])
  const actions = await db.query<{ a: string }>(`select distinct split_part(action, '.', 1) as a from audit_log order by 1`)
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Every reward, correction and change</div><h1>Audit History</h1></div></div>
      <nav className="row"><a className={`btn sm ${action ? 'ghost' : ''}`} href="/teacher/audit">All</a>{actions.map(x => <a key={x.a} className={`btn sm ${action === x.a ? '' : 'ghost'}`} href={`/teacher/audit?a=${x.a}`}>{x.a}</a>)}</nav>
      <div className="panel table-wrap"><table>
        <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.id}><td className="mono dim">{new Date(r.created_at).toLocaleString()}</td><td>{r.actor ?? 'System'}</td><td className="mono">{r.action}</td><td>{r.student ?? `${r.entity_type ?? ''} ${String(r.entity_id ?? '').slice(0, 24)}`}</td><td className="dim mono" style={{ maxWidth: 360, overflowWrap: 'anywhere' }}>{JSON.stringify(r.metadata)}</td></tr>)}</tbody>
      </table>{!rows.length && <p className="muted">No entries.</p>}</div>
      <div className="row">{page > 0 && <a className="btn sm" href={`/teacher/audit?a=${action}&p=${page - 1}`}>Newer</a>}{rows.length === 100 && <a className="btn sm" href={`/teacher/audit?a=${action}&p=${page + 1}`}>Older</a>}</div>
    </div>
  )
}
