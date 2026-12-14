import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { isUuid } from '@/lib/cfu/model'
import { broadcastReady, reviews, REVIEW_STATUSES } from '@/lib/broadcast'
import { FlashArea, ReviewTable, type ReviewRow } from '../client'

export const metadata = { title: 'Broadcast Room · Reviews' }
type SP = { c?: string; r?: string; st?: string; wc?: string; p?: string }

/** OASIS /teacher/music-reviews: private, names visible to staff only, newest first, 50 per page. */
export default async function ReviewsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requireStaff()
  const { id } = await params
  const sp = await searchParams
  if (!isUuid(id)) notFound()
  const db = await getDb()
  if (!(await db.tx(q => broadcastReady(q)))) notFound()
  const [song] = await db.query<Record<string, unknown>>(`select s.id, s.song_title, s.artist, s.week_number, s.status, se.name as season_name from broadcast_songs s join seasons se on se.id = s.season_id where s.id = $1`, [id])
  if (!song) notFound()
  const classes = await staffClassrooms(db, user)
  const scope = user.role === 'admin' ? null : classes.map(c => c.id as string)
  const classId = classes.some(c => c.id === sp.c) ? sp.c : undefined
  const page = Math.max(1, Number.parseInt(sp.p ?? '1', 10) || 1)
  const res = await reviews(db, id, { classroomId: classId, rating: sp.r ? Number(sp.r) : undefined, status: sp.st, withComments: sp.wc === '1', page, scope })
  const keep = { c: classId, r: sp.r, st: sp.st, wc: sp.wc }
  const href = (p: number) => ({ pathname: `/teacher/broadcast/${id}`, query: Object.fromEntries(Object.entries({ ...keep, p: String(p) }).filter(([, v]) => v)) as Record<string, string> })

  return (
    <FlashArea>
    <div className="stack">
      <div className="page-head"><div><div className="kicker"><Link href={{ pathname: '/teacher/broadcast', query: { s: id } }}>← Broadcast Room</Link> · private teacher view</div>
        <h1>{String(song.song_title)} — {String(song.artist)}</h1>
        <p className="muted">Week {String(song.week_number)} · {String(song.season_name)} · {String(song.status)}</p></div>
        <p className="muted" style={{ maxWidth: 520 }}>Student reviews are private to teachers and are never shown to other students or on the projector. Hiding a review only removes it from this list; the rating still counts.</p></div>

      <section className="panel private">
        <form className="row" style={{ flexWrap: 'wrap', gap: '.5rem' }} action={`/teacher/broadcast/${id}`}>
          <label>Class <select name="c" defaultValue={classId ?? ''}><option value="">{scope ? 'All my classes' : 'All classes'}</option>{classes.map(c => <option key={c.id as string} value={c.id as string}>{String(c.name)}</option>)}</select></label>
          <label>Rating <select name="r" defaultValue={sp.r ?? ''}><option value="">Any</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} ★</option>)}</select></label>
          <label>Status <select name="st" defaultValue={sp.st ?? ''}><option value="">New + reviewed</option>{REVIEW_STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label className="row"><input type="checkbox" style={{ minHeight: 0 }} name="wc" value="1" defaultChecked={sp.wc === '1'} /> Written reviews only</label>
          <button className="btn">Filter</button>
          <Link className="btn" href={`/teacher/broadcast/${id}`}>Clear</Link>
          <span className="muted">{res.total} review{res.total === 1 ? '' : 's'}</span>
        </form>
      </section>

      <section className="panel private">
        <ReviewTable songId={id} rows={res.rows as unknown as ReviewRow[]} />
        {res.pages > 1 && (
          <div className="row" style={{ marginTop: '.5rem' }}>
            {res.page > 1 && <Link className="btn" href={href(res.page - 1)}>← Newer</Link>}
            <span className="muted">Page {res.page} of {res.pages}</span>
            {res.page < res.pages && <Link className="btn" href={href(res.page + 1)}>Older →</Link>}
          </div>
        )}
      </section>
    </div>
    </FlashArea>
  )
}
