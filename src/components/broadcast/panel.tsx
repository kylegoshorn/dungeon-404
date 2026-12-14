// The Broadcast Room on the student dashboard (OASIS Friday Throwback). Server component: data for the signed-in student only.
import { getDb } from '@/lib/db'
import { broadcastReady, currentForStudent, suggestionsEnabled, mySuggestions, STUDENT_TITLE } from '@/lib/broadcast'
import { RateForm, SuggestForm } from './forms'

export async function BroadcastPanel({ studentId }: { studentId: string }) {
  const db = await getDb()
  const data = await db.tx(async q => {
    if (!(await broadcastReady(q))) return null
    try {
      const cur = await currentForStudent(q, studentId)
      const sug = await suggestionsEnabled(q)
      return { cur, sug, mine: sug ? await mySuggestions(q, studentId) : [] }
    } catch { return null } // inactive students simply do not see the panel
  })
  if (!data || (!data.cur && !data.sug)) return null
  const { cur } = data
  return (
    <section className="panel" aria-labelledby="bc-h">
      <div className="panel-title"><h2 id="bc-h">📻 {STUDENT_TITLE}</h2>{cur && <span className={`chip ${cur.song.open ? 'on' : ''}`}>{cur.song.open ? 'Voting open' : 'Voting closed'}</span>}</div>
      {cur ? (
        <div className="stack" style={{ gap: '.6rem' }}>
          <div>
            <div className="muted" style={{ fontSize: '.85rem' }}>Song of week {cur.song.week}</div>
            <div style={{ fontSize: '1.2rem' }}><strong>{cur.song.title}</strong> — {cur.song.artist}{cur.song.year ? ` (${cur.song.year})` : ''}</div>
            {cur.song.videoUrl && <a href={cur.song.videoUrl} target="_blank" rel="noopener noreferrer">Watch the video ↗</a>}
          </div>
          {cur.mine ? (
            <div className="notice ok">
              Your verdict: <strong>{'★'.repeat(cur.mine.rating)}{'☆'.repeat(5 - cur.mine.rating)}</strong> ({cur.mine.rating}/5). Ratings are final.
              <div>Class verdict: <strong>{cur.average ?? '—'} / 5</strong> from {cur.votes} vote{cur.votes === 1 ? '' : 's'}.</div>
            </div>
          ) : cur.song.open ? (
            <RateForm songId={cur.song.id} />
          ) : (
            <p className="muted">Voting is not open yet for this song.</p>
          )}
          <p className="muted" style={{ fontSize: '.8rem' }}>Just for fun: music ratings do not earn XP. Written notes are read only by your teacher.</p>
        </div>
      ) : <p className="muted">No song this week yet.</p>}
      {data.sug && <SuggestForm mine={data.mine.map(m => ({ title: String(m.song_title), artist: String(m.artist), status: String(m.status) }))} />}
    </section>
  )
}
