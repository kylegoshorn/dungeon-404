import { requireStudent } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { SystemFace } from '@/components/art'
import { ReplayButton } from '@/components/announcer'

export const metadata = { title: 'System Feed' }

export default async function FeedPage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const rows = await db.query<Row>(`select id::text, kind, headline, body, expression, payload, is_public, created_at from announcements
    where student_id = $1 or (classroom_id = $2 and is_public) order by created_at desc limit 100`, [user.id, c.s.classroom_id])
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Transmission archive</div><h1>System Feed</h1></div>
        <p className="muted">Your last {rows.length} announcements from H.A.L.L. Monitor. Public lines are visible to the class; everything else is just for you. Press Replay to hear any of them again.</p></div>
      <ul className="plain stack" aria-label="Announcements">
        {rows.map(r => (
          <li key={r.id as string} className="panel row" style={{ alignItems: 'flex-start', gap: '1rem' }}>
            <SystemFace expression={r.expression as string} size={64} />
            <div style={{ flex: 1 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><strong>{r.headline as string}</strong>
                <span className="dim mono">{r.is_public ? 'CLASS · ' : ''}{new Date(r.created_at as string).toLocaleString()}</span></div>
              {r.body ? <p style={{ margin: '.3rem 0 0' }}>{r.body as string}</p> : null}
              <div style={{ marginTop: '.4rem' }}><ReplayButton item={{ id: r.id as string, kind: r.kind as string, headline: r.headline as string, body: r.body as string, expression: r.expression as string, payload: r.payload as Record<string, unknown> }} /></div>
            </div>
          </li>))}
        {!rows.length && <p className="muted">No announcements yet. The System is unusually quiet. Suspicious.</p>}
      </ul>
    </div>
  )
}
