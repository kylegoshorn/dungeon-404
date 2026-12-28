import { redirect } from 'next/navigation'
import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { studentView, type Card } from '@/lib/achievements/view'
import { shortDay } from '@/lib/achievements/rules'
import { AllTime } from './all-time'
import { BadgeCard } from './badge-card'
import './achievements.css'

export const metadata = { title: 'Achievements' }

export default async function AchievementsPage() {
  const user = await requireStudent()
  const v = await studentView(await getDb(), user.id)
  if (!v) redirect('/crawler/codex?tab=achievement') // switched off: everything is where it always was
  const grid = (list: Card[]) => <div className="av-grid">{list.map(c => <BadgeCard key={c.id} card={c} />)}</div>
  return (
    <div className="stack av">
      <header className="page-head">
        <div><div className="kicker">Achievements</div><h1>What you have earned</h1><p className="av-private">Only you and your teacher see this page.</p></div>
        <dl className="av-sum">
          {v.sums.quarter && <div><dt>this quarter</dt><dd>{v.sums.quarter.have} of {v.sums.quarter.of}</dd></div>}
          <div><dt>all time</dt><dd>{v.sums.all.have} of {v.sums.all.of}</dd></div>
        </dl>
      </header>

      {v.firstRun && <p className="av-first" role="note"><strong>H.A.L.L. went through your records.</strong> You had already earned {v.firstRun} badges. They are all here now, and there is nothing you need to do.</p>}

      {v.recent.length > 0 && <section className="panel" aria-labelledby="av-recent"><h2 id="av-recent">Recently earned</h2><div className="av-recent">{v.recent.map(c => <BadgeCard key={c.id} card={c} compact />)}</div></section>}

      {v.close.length > 0 && <section className="panel" aria-labelledby="av-close"><h2 id="av-close">Almost there</h2>{grid(v.close)}</section>}

      {v.thisQuarter.length > 0 && <section className="av-part" aria-labelledby="av-quarter">
        <h2 id="av-quarter">This quarter</h2>
        <p className="muted">{v.quarter?.endsOn ? `The quarter ends ${shortDay(v.quarter.endsOn)}. ` : ''}A badge you earn stays yours for good. Time you were absent or excused never counts against you.</p>
        {grid(v.thisQuarter)}
      </section>}

      <AllTime open={v.open} earned={v.earned} />
      {v.elsewhere.length > 0 && <p className="dim av-else">Not part of this quarter for you: {v.elsewhere.join(', ')}. You are not missing anything.</p>}

      <section className="panel" aria-labelledby="av-titles">
        <h2 id="av-titles">Your titles</h2>
        {v.titles.length ? <ul className="av-titles">{v.titles.map(t => <li key={t.id}><span>{t.name}</span>{t.worn && <em>worn now</em>}</li>)}</ul> : <p className="muted">No titles yet. Some badges come with one.</p>}
        <div className="row"><Link className="btn sm" href="/crawler/inventory#equipment">Choose a title</Link>{v.undiscovered > 0 && <Link className="btn sm ghost" href="/crawler/codex?tab=achievement">{v.undiscovered} more to discover in the Codex</Link>}</div>
      </section>
      {v.counted && <p className="dim">Counted up to {shortDay(v.counted)}. A class day is added after your class is over.</p>}
    </div>
  )
}
