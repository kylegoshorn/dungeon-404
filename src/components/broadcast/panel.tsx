// Song of the Week (The Broadcast Room). Server component: data for the signed-in student only.
import Link from 'next/link'
import { getDb } from '@/lib/db'
import { broadcastReady, currentForStudent, songHistory, suggestionsEnabled, mySuggestions, MIN_VOTES_SHOWN } from '@/lib/broadcast'
import { RateForm, SuggestForm } from './forms'
import { SongCover } from './cover'
import './sotw.css'

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)

/** `compact`: the Today page, which links to Activities for the rating itself. */
export async function BroadcastPanel({ studentId, compact = false }: { studentId: string; compact?: boolean }) {
  const db = await getDb()
  const data = await db.tx(async q => {
    if (!(await broadcastReady(q))) return null
    try {
      const cur = await currentForStudent(q, studentId)
      const sug = !compact && await suggestionsEnabled(q)
      return { cur, sug, mine: sug ? await mySuggestions(q, studentId) : [], past: compact ? [] : await songHistory(q, studentId) }
    } catch { return null } // inactive students simply do not see the panel
  })
  if (!data || (!data.cur && !data.sug && !data.past.length)) return null
  const { cur } = data, song = cur?.song
  return (
    <section className="panel" aria-labelledby="bc-h" id="song-of-the-week">
      <div className="panel-title"><h2 id="bc-h">Song of the Week</h2>{song && <span className={`chip ${song.open ? 'on' : ''}`}>{song.open ? 'Voting open' : 'Voting not open yet'}</span>}</div>
      {cur && song ? (
        <div className="sotw-card">
          <SongCover title={song.title} artist={song.artist} />
          <div className="stack" style={{ gap: '.6rem' }}>
            <div>
              <div className="muted" style={{ fontSize: '.85rem' }}>Week {song.week}</div>
              <h3>{song.title}</h3>
              <p className="sotw-artist">{song.artist}{song.year ? ` · ${song.year}` : ''}</p>
              {song.videoUrl && <a href={song.videoUrl} target="_blank" rel="noopener noreferrer">Open the video your teacher chose ↗</a>}
            </div>
            {compact ? <>
              {cur.mine && <p style={{ margin: 0 }}>Your rating: <strong>{stars(cur.mine.rating)}</strong> ({cur.mine.rating}/5)</p>}
              <div><Link className={`btn ${song.open && !cur.mine ? 'primary' : ''}`} href="/crawler/checkpoint#song-of-the-week">{song.open ? cur.mine ? 'Change your rating' : 'Rate this song' : 'See Activities'}</Link></div>
            </> : <>
              {song.open ? <RateForm key={song.id} songId={song.id} title={song.title} mine={cur.mine} />
                : cur.mine ? <p className="notice ok">Your rating: <strong>{stars(cur.mine.rating)}</strong> ({cur.mine.rating}/5).</p>
                : <p className="muted">Your teacher has not opened voting yet.</p>}
              {cur.mine && <p style={{ margin: 0 }}>{cur.average !== null ? <>Class average: <strong>{cur.average} / 5</strong> from {cur.votes} votes.</> : `The class average appears after ${MIN_VOTES_SHOWN} votes (${cur.votes} so far).`}</p>}
              <p className="muted" style={{ fontSize: '.85rem', margin: 0 }}>Just for fun: ratings never affect grades or XP. Other students cannot see your rating.</p>
            </>}
          </div>
        </div>
      ) : <p className="muted">No song to rate right now.</p>}
      {data.past.length > 0 && <details style={{ marginTop: '.9rem' }}><summary>Earlier songs</summary>
        <ul className="list sotw-history">{data.past.map(p => <li key={p.id}><span><strong>{p.title}</strong> · {p.artist} <span className="muted">(week {p.week})</span></span>
          <span className="muted">{p.mine ? `You: ${p.mine}/5` : 'Not rated'}{p.average !== null ? ` · Class: ${p.average}/5` : ''}</span></li>)}</ul></details>}
      {data.sug && <SuggestForm mine={data.mine.map(m => ({ title: String(m.song_title), artist: String(m.artist), status: String(m.status) }))} />}
    </section>
  )
}
