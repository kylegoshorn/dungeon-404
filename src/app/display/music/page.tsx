import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { broadcastReady } from '@/lib/broadcast'
import { AutoRefresh } from '../refresh'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Music projector' }

/** Only approved presentation fields are queried. Video links and written reviews stay teacher-only. */
export default async function MusicProjector() {
 await requireStaff()
 const db = await getDb()
 const ready = await broadcastReady(db)
 const [song] = ready ? await db.query<{song_title:string;artist:string;release_year:number|null;status:string}>(
  `select b.song_title,b.artist,b.release_year,b.status from broadcast_songs b
   join seasons s on s.id=b.season_id and s.status='active'
   where b.status in ('open','published')
   order by (b.status='open') desc,coalesce(b.opened_at,b.published_at) desc limit 1`) : []
 return <main className="music-projector">
  <style>{`
   .music-projector{min-height:100vh;background:#080b13;color:#f7fbff;display:grid;place-content:center;text-align:center;padding:4vw;font-family:system-ui,sans-serif}
   .music-projector section{border:3px solid #e9b95d;border-radius:1rem;padding:4vw;max-width:1000px;box-shadow:0 0 35px #cf9a3b40}
   .music-projector .eyebrow{color:#efc670;letter-spacing:.16em;font-weight:800}
   .music-projector h1{font-size:clamp(2.5rem,6vw,6rem);margin:.5em 0}
   .music-projector p{font-size:clamp(1.2rem,2.5vw,2.4rem)}
  `}</style>
  <AutoRefresh seconds={20}/>
  <section><div className="eyebrow">DUNGEON 404 · BROADCAST ROOM</div>
   {song ? <><h1>{song.song_title}</h1><p>{song.artist}{song.release_year ? ` · ${song.release_year}` : ''}</p><p>{song.status==='open'?'Reviews are open on your student dashboard.':'Reviews will open when your teacher is ready.'}</p></>
    : <><h1>Music Time Capsule</h1><p>Your teacher has not published a song yet.</p></>}
  </section>
 </main>
}
