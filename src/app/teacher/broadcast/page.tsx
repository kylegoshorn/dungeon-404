import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { isUuid } from '@/lib/cfu/model'
import { broadcastReady, teacherSongs, songStats, archive, suggestionQueue, suggestionsEnabled, STUDENT_TITLE, SONG_STATUSES } from '@/lib/broadcast'
import { RatingDistribution } from '@/components/rating-distribution'
import { FlashArea, NewSong, SongControls, SuggestionToggle, SuggestionDecision } from './client'

export const metadata = { title: 'Broadcast Room' }
type SP = { s?: string; q?: string; season?: string; status?: string; grade?: string; sort?: string; p?: string; sug?: string }
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const fields = (r: Record<string, unknown>) => ({ songTitle: str(r.song_title), artist: str(r.artist), releaseYear: str(r.release_year), videoUrl: str(r.video_url), weekNumber: str(r.week_number) })

export default async function BroadcastPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  const head = (
    <div className="page-head"><div><div className="kicker">Teacher tool · OASIS Friday Throwback / Music Time Capsule</div><h1>Broadcast Room</h1></div>
      <p className="muted" style={{ maxWidth: 560 }}>Post a weekly music video, open and close voting, and read private reviews. Students find the Song of the Week under Activities and on Today. Each student has one rating (1–5) with an optional 200-character note that only teachers read, and can change it until you close voting. They see the class average once five students have voted, never who voted what. Music ratings never award XP.</p></div>
  )
  if (!(await db.tx(q => broadcastReady(q)))) {
    return <div className="stack">{head}<p className="notice warn">The Broadcast Room is not activated on this database yet. It needs migration <code>003_broadcast_room.sql</code>, which is waiting for approval on the hosted database (see HANDOFF.md).</p></div>
  }
  const classes = await staffClassrooms(db, user)
  const scope = user.role === 'admin' ? null : classes.map(c => c.id as string)
  const mine = new Set(classes.map(c => c.id as string))
  const songs = await teacherSongs(db)
  const page = Math.max(1, Number.parseInt(sp.p ?? '1', 10) || 1)
  const arch = await archive(db, { search: sp.q, seasonId: sp.season, status: sp.status, grade: sp.grade, sort: sp.sort, page })
  const seasons = await db.query<{ id: string; name: string }>(`select id, name from seasons order by created_at desc`)
  const focus = isUuid(sp.s) ? sp.s : (songs.find(s => s.status === 'open') ?? songs[0] ?? arch.rows[0])?.id as string | undefined
  const [focusSong] = focus ? await db.query<Record<string, unknown>>(`select id, song_title, artist, status from broadcast_songs where id = $1`, [focus]) : []
  const stats = focusSong ? await songStats(db, focus!) : null
  const sugOn = await suggestionsEnabled(db)
  const sugStatus = ['pending', 'approved', 'declined'].includes(sp.sug ?? '') ? sp.sug! : 'pending'
  const sugs = await suggestionQueue(db, sugStatus, scope)
  const keep = { q: sp.q, season: sp.season, status: sp.status, grade: sp.grade, sort: sp.sort }
  const href = (extra: Record<string, string | undefined>) => ({ pathname: '/teacher/broadcast', query: Object.fromEntries(Object.entries({ ...keep, s: focus, ...extra }).filter(([, v]) => v)) as Record<string, string> })

  return (
    <FlashArea>
    <div className="stack">
      {head}

      <section className="panel stack" aria-label="Classroom presentation controls">
        <h2>Classroom presentations</h2>
        <p className="muted">Use the Projector Remote above to show the music review or East Time on the shared display. Lesson announcements are edited with each grade’s daily plan; H.A.L.L. announcements follow the existing classroom events and achievement controls.</p>
        <div className="row" style={{ flexWrap: 'wrap', gap: '.5rem' }}>
          <Link className="btn" href="/teacher/display">Lesson announcements</Link>
          <Link className="btn" href="/teacher/east-time">East Time controls</Link>
          <Link className="btn" href="/teacher/events">Classroom events</Link>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title"><h2>New song of the week</h2></div>
        <NewSong />
      </section>

      <section className="panel">
        <div className="panel-title"><h2>This season</h2><span className="muted">Only one song can be open for voting at a time.</span></div>
        {!songs.length && <p className="muted">No current songs. Add one above.</p>}
        <div className="stack">
          {songs.map(s => (
            <div key={s.id as string} className="panel" style={{ padding: '.7rem .9rem' }}>
              <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div>
                  <strong>Week {str(s.week_number)} · {str(s.song_title)}</strong> — {str(s.artist)}{s.release_year ? ` (${s.release_year})` : ''}
                  {' '}<span className={`chip ${s.status === 'open' ? 'on' : ''}`}>{s.status === 'open' ? 'voting open' : str(s.status)}</span>
                  {' '}<span className="muted">{str(s.votes)} vote{s.votes === 1 ? '' : 's'}</span>
                  {s.video_url ? <> · <a href={str(s.video_url)} target="_blank" rel="noopener noreferrer">video ↗</a></> : null}
                </div>
                <span className="row" style={{ gap: '.4rem' }}>
                  <Link className="btn" href={href({ s: s.id as string })}>Stats</Link>
                  <Link className="btn" href={`/teacher/broadcast/${s.id}`}>Reviews</Link>
                </span>
              </div>
              <SongControls id={s.id as string} status={s.status as string} votes={s.votes as number} initial={fields(s)} />
            </div>
          ))}
        </div>
      </section>

      {focusSong && stats && (
        <section className="panel" aria-labelledby="stats-h">
          <div className="panel-title"><h2 id="stats-h">Ratings · {str(focusSong.song_title)} — {str(focusSong.artist)}</h2>
            <Link className="btn" href={`/teacher/broadcast/${focusSong.id}`}>Private reviews →</Link></div>
          <div className="row" style={{ gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <div className="display-font" style={{ fontSize: '2.2rem' }}>{stats.overall.average ?? '—'}<span className="muted" style={{ fontSize: '1rem' }}> / 5</span></div>
              <div className="muted">{stats.overall.votes} of {stats.eligible} active students voted · {stats.overall.comments} written review{stats.overall.comments === 1 ? '' : 's'}</div>
            </div>
            <div className="grow" style={{ minWidth: 260, maxWidth: 460 }}><RatingDistribution distribution={stats.overall.distribution} label="All students" /></div>
          </div>
          <div className="row" style={{ gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start', marginTop: '1rem' }}>
            <div className="table-wrap grow">
              <table>
                <caption className="muted" style={{ textAlign: 'left' }}>By grade</caption>
                <thead><tr><th>Grade</th><th>Votes</th><th>Average</th><th>5★</th><th>4★</th><th>3★</th><th>2★</th><th>1★</th></tr></thead>
                <tbody>{stats.byGrade.map(g => <tr key={g.grade}><td>{g.grade}</td><td>{g.votes}</td><td>{g.average ?? '—'}</td>{[4, 3, 2, 1, 0].map(i => <td key={i}>{g.distribution[i]}</td>)}</tr>)}
                  {!stats.byGrade.length && <tr><td colSpan={8} className="muted">No votes yet.</td></tr>}</tbody>
              </table>
            </div>
            <div className="table-wrap grow">
              <table>
                <caption className="muted" style={{ textAlign: 'left' }}>By class{scope ? ' (your classes)' : ''}</caption>
                <thead><tr><th>Class</th><th>Votes</th><th>Average</th><th>5★</th><th>4★</th><th>3★</th><th>2★</th><th>1★</th></tr></thead>
                <tbody>{stats.byClass.filter(c => !scope || mine.has(c.id)).map(c => <tr key={c.id}><td>{c.name}</td><td>{c.votes}</td><td>{c.average ?? '—'}</td>{[4, 3, 2, 1, 0].map(i => <td key={i}>{c.distribution[i]}</td>)}</tr>)}
                  {!stats.byClass.length && <tr><td colSpan={8} className="muted">No votes yet.</td></tr>}</tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section className="panel" aria-labelledby="arch-h">
        <div className="panel-title"><h2 id="arch-h">Song archive</h2><span className="muted">{arch.total} song{arch.total === 1 ? '' : 's'}</span></div>
        <form className="row" style={{ flexWrap: 'wrap', gap: '.5rem' }} action="/teacher/broadcast">
          <label>Search <input name="q" defaultValue={sp.q ?? ''} placeholder="title or artist" maxLength={80} /></label>
          <label>Season <select name="season" defaultValue={sp.season ?? ''}><option value="">All</option>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Status <select name="status" defaultValue={sp.status ?? ''}><option value="">All</option>{SONG_STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Grade ratings <select name="grade" defaultValue={sp.grade ?? ''}><option value="">All grades</option><option>6th</option><option>7th</option><option>8th</option></select></label>
          <label>Sort <select name="sort" defaultValue={sp.sort ?? ''}><option value="">Newest</option><option value="oldest">Oldest</option><option value="top">Highest rated</option><option value="votes">Most votes</option><option value="title">Title A–Z</option></select></label>
          <button className="btn">Filter</button>
          <Link className="btn" href="/teacher/broadcast">Clear</Link>
        </form>
        <div className="table-wrap" style={{ marginTop: '.6rem' }}>
          <table>
            <thead><tr><th>Week</th><th>Song</th><th>Season</th><th>Status</th><th>Average</th><th>Votes</th><th>Reviews</th><th></th></tr></thead>
            <tbody>
              {arch.rows.map(r => (
                <tr key={r.id as string}>
                  <td>{str(r.week_number)}</td>
                  <td><strong>{str(r.song_title)}</strong> — {str(r.artist)}{r.release_year ? ` (${r.release_year})` : ''}{r.video_url ? <> · <a href={str(r.video_url)} target="_blank" rel="noopener noreferrer">video ↗</a></> : null}</td>
                  <td>{str(r.season_name)}</td>
                  <td>{str(r.status)}</td>
                  <td>{r.average ?? '—'}</td>
                  <td>{str(r.votes)}</td>
                  <td>{str(r.comments)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}><Link className="btn" href={href({ s: r.id as string })}>Stats</Link>{' '}<Link className="btn" href={`/teacher/broadcast/${r.id}`}>Reviews</Link></td>
                </tr>
              ))}
              {!arch.rows.length && <tr><td colSpan={8} className="muted">No songs match.</td></tr>}
            </tbody>
          </table>
        </div>
        {arch.pages > 1 && (
          <div className="row" style={{ marginTop: '.5rem' }}>
            {arch.page > 1 && <Link className="btn" href={href({ p: String(arch.page - 1) })}>← Newer</Link>}
            <span className="muted">Page {arch.page} of {arch.pages}</span>
            {arch.page < arch.pages && <Link className="btn" href={href({ p: String(arch.page + 1) })}>Older →</Link>}
          </div>
        )}
      </section>

      <section className="panel private" aria-labelledby="sug-h">
        <div className="panel-title"><h2 id="sug-h">Song suggestions</h2>
          <span className="row" style={{ gap: '.3rem' }}>{['pending', 'approved', 'declined'].map(st => <Link key={st} className={`chip ${st === sugStatus ? 'on' : ''}`} href={href({ sug: st })}>{st}</Link>)}</span></div>
        <SuggestionToggle on={sugOn} />
        <p className="muted" style={{ fontSize: '.85rem' }}>Optional. Students can have up to 3 suggestions waiting. Nothing a student suggests is shown to other students; approving one only creates a draft that you still check and publish.</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Song</th><th>Note</th><th>Student</th><th>Sent</th><th></th></tr></thead>
            <tbody>
              {sugs.map(g => (
                <tr key={g.id as string}>
                  <td><strong>{str(g.song_title)}</strong> — {str(g.artist)}</td>
                  <td style={{ maxWidth: 320, overflowWrap: 'anywhere' }}>{str(g.note) || <span className="muted">—</span>}</td>
                  <td>{str(g.real_name)} <span className="muted">({str(g.class_name)})</span></td>
                  <td className="muted">{new Date(g.created_at as string).toLocaleDateString()}</td>
                  <td>{g.status === 'pending' ? <SuggestionDecision id={g.id as string} /> : <span className="chip">{str(g.status)}</span>}</td>
                </tr>
              ))}
              {!sugs.length && <tr><td colSpan={5} className="muted">No {sugStatus} suggestions.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
    </FlashArea>
  )
}
