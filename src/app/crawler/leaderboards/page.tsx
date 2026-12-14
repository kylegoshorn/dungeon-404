import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { studentBoard, personalProgress, SCOPES, PERIODS, type Scope, type Period } from '@/lib/recognition/leaderboards'
import '../legends/legends.css'

export const metadata = { title: 'Leaderboards' }
const SCOPE_LABEL: Record<Scope, string> = { class: 'My class', grade: 'My grade', school: 'Schoolwide' }
const PERIOD_LABEL: Record<Period, string> = { week: 'This week', season: 'This season', lifetime: 'All time' }

export default async function Leaderboards({ searchParams }: { searchParams: Promise<{ scope?: string; period?: string }> }) {
  const user = await requireStudent()
  const sp = await searchParams
  const scope = (SCOPES.includes(sp.scope as Scope) ? sp.scope : 'class') as Scope
  const period = (PERIODS.includes(sp.period as Period) ? sp.period : 'week') as Period
  const db = await getDb()
  const [board, me] = await Promise.all([studentBoard(db, user.id, scope, period), personalProgress(db, user.id)])
  const href = (s: Scope, p: Period) => `/crawler/leaderboards?scope=${s}&period=${p}`
  return (
    <div className="hol">
      <header className="hol-hero"><div className="hol-arch" aria-hidden="true" /><p className="hol-k">Ratings department · XP only, never grades</p><h1>Leaderboards</h1>
        <p className="hol-sub">Only the top crawlers are posted. Everyone else is busy becoming a legend off-camera.</p></header>
      <section className="hol-panel" aria-labelledby="me-h">
        <div className="hol-head"><h2 id="me-h">Your progress</h2><span className="hol-k">Only you can see this</span></div>
        <div className="hol-stats">
          <div className="hol-stat"><b>+{me.week}</b><span>XP this week</span></div>
          <div className="hol-stat"><b>+{me.lastWeek}</b><span>XP last week</span></div>
          <div className="hol-stat"><b>{me.season}</b><span>Season XP</span></div>
          <div className="hol-stat"><b>{me.level}</b><span>Level</span></div>
          <div className="hol-stat"><b>{me.lifetime}</b><span>Lifetime XP</span></div>
        </div>
        {me.week > me.lastWeek && me.lastWeek > 0 && <p className="hol-k">Up on last week. H.A.L.L. has filed a memo about it.</p>}
      </section>
      <nav className="row" aria-label="Board scope">{SCOPES.map(s => <Link key={s} className={`btn sm${s === scope ? ' primary' : ''}`} aria-current={s === scope ? 'page' : undefined} href={href(s, period)}>{SCOPE_LABEL[s]}</Link>)}</nav>
      <nav className="row" aria-label="Board period">{PERIODS.map(p => <Link key={p} className={`btn sm${p === period ? ' primary' : ' ghost'}`} aria-current={p === period ? 'page' : undefined} href={href(scope, p)}>{PERIOD_LABEL[p]}</Link>)}</nav>
      <section className="hol-panel" aria-labelledby="board-h">
        <div className="hol-head"><h2 id="board-h">{SCOPE_LABEL[scope]} · {PERIOD_LABEL[period]}</h2>{board.available && <span className="hol-k">Top {board.size}</span>}</div>
        {!board.available ? <p className="hol-empty" role="status">{board.reason}</p>
          : !board.rows.length ? <p className="hol-empty">No XP posted yet. The scoreboard is suspiciously clean.</p>
          : <ol className="hol-board">{board.rows.map(r => <li key={r.rank + r.tag} className={r.you ? 'you' : ''}><span className="hol-rank">#{r.rank}</span><span className="hol-tag">{r.tag}{r.you && ' (you)'}</span><span>Lv {r.level}</span><b>{r.xp} XP</b></li>)}</ol>}
        {board.hidden && <p className="hol-k">You chose to stay off leaderboards. Change that in the Hall of Legends privacy controls.</p>}
      </section>
    </div>
  )
}
