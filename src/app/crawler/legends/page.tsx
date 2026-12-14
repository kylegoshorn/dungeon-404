import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { hallFor, trophyShelf, recognitionPrefs } from '@/lib/recognition/hall'
import { AWARD_CATEGORIES } from '@/lib/recognition/awards'
import { ContentArt } from '@/components/art'
import { RARITY, type Rarity } from '@/lib/art/kit'
import { WORLDS } from '@/lib/worlds'
import { PrivacyToggles } from './privacy'
import './legends.css'

export const metadata = { title: 'Hall of Legends' }

const rc = (r: string) => RARITY[(r in RARITY ? r : 'common') as Rarity]

export default async function LegendsPage() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const [hall, shelf, prefs] = await Promise.all([hallFor(db, c.s.classroom_id), trophyShelf(db, user.id), recognitionPrefs(db, user.id)])
  const thisWeek = hall.awards.length ? hall.awards.filter(a => a.weekStart === hall.awards[0].weekStart) : []
  const earlier = hall.awards.filter(a => !thisWeek.includes(a))
  const label = (id: string) => AWARD_CATEGORIES.find(c => c.id === id)?.label ?? 'Award'
  return (
    <div className="hol">
      <header className="hol-hero">
        <div className="hol-arch" aria-hidden="true" />
        <p className="hol-k">Corporate Wall of Legends · Est. whenever H.A.L.L. noticed</p>
        <h1>Hall of Legends</h1>
        <p className="hol-sub">Plaques, trophies and suspiciously excellent crawlers. Gamer tags only. Nobody here is ranked by anything except awesomeness.</p>
      </header>

      <section className="hol-panel hol-shelf" aria-labelledby="shelf-h">
        <div className="hol-head"><h2 id="shelf-h">Your trophy shelf</h2><span className="hol-k">Only you can see this</span></div>
        <div className="hol-stats">
          <Link href="/crawler/codex?tab=achievement" className="hol-stat"><b>{shelf.counts.achievements}</b><span>Achievements</span></Link>
          <Link href="/crawler/codex?tab=title" className="hol-stat"><b>{shelf.counts.titles}</b><span>Titles</span></Link>
          <Link href="/crawler/codex?tab=companion" className="hol-stat"><b>{shelf.counts.companions}</b><span>Companions</span></Link>
          <Link href="/crawler/inventory" className="hol-stat"><b>{shelf.counts.legendary}</b><span>Legendary+ finds</span></Link>
          <Link href="/crawler/codex?tab=seasonal" className="hol-stat"><b>Seasonal</b><span>Codex</span></Link>
        </div>
        {shelf.awards.length > 0 ? (
          <ul className="hol-plaques mine">{shelf.awards.map(a => (
            <li key={a.id} className="hol-plaque"><span className="hol-k">{a.week_label} · {label(a.category)}</span><strong>{a.title}</strong>{a.detail && <p>{a.detail}</p>}{a.xp_bonus > 0 && <span className="hol-xp">+{a.xp_bonus} XP</span>}</li>))}
          </ul>) : <p className="hol-empty">No weekly awards yet. Corporate is watching. Supportively. Mostly.</p>}
        {shelf.work.length > 0 && <p className="hol-k">Approved showcase work: {shelf.work.map(w => w.title).join(' · ')}</p>}
        <PrivacyToggles initial={prefs} ready={hall.ready} />
      </section>

      {!hall.ready && <p className="notice warn" role="status">The Hall of Legends is being installed. Your teacher can turn it on once the recognition update is approved.</p>}
      {hall.ready && !hall.enabled && <p className="hol-empty" role="status">The Hall is closed for polishing. Your teacher decides when it opens for this class.</p>}

      {hall.enabled && <>
        <section className="hol-panel" aria-labelledby="week-h">
          <div className="hol-head"><h2 id="week-h">Weekly awards</h2>{thisWeek[0] && <span className="hol-k">{thisWeek[0].week}</span>}</div>
          {thisWeek.length ? <ul className="hol-plaques">{thisWeek.map(a => (
            <li key={a.id} className={`hol-plaque cat-${a.category}`}><span className="hol-k">{a.categoryLabel}</span><strong>{a.title}</strong><span className="hol-tag">{a.tag}</span></li>))}</ul>
            : <p className="hol-empty">No plaques this week yet. The engraver is on standby.</p>}
        </section>

        {(hall.discoveries.length > 0 || hall.accomplishments.length > 0) && (
          <section className="hol-panel" aria-labelledby="disc-h">
            <div className="hol-head"><h2 id="disc-h">Legendary discoveries and notable feats</h2></div>
            <ul className="hol-cases">
              {hall.discoveries.map(d => (
                <li key={d.tag + d.id} className="hol-case" style={{ ['--rc' as string]: rc(d.rarity).color, ['--rg' as string]: rc(d.rarity).glow }}>
                  <ContentArt item={d} size={64} /><div><span className="hol-k">{rc(d.rarity).label} {d.kind}</span><strong>{d.name}</strong><span className="hol-tag">{d.tag}</span></div></li>))}
              {hall.accomplishments.map(d => (
                <li key={d.tag + d.id} className="hol-case" style={{ ['--rc' as string]: rc(d.rarity).color, ['--rg' as string]: rc(d.rarity).glow }}>
                  <ContentArt item={{ ...d, kind: 'achievement' }} size={64} /><div><span className="hol-k">{rc(d.rarity).label} achievement</span><strong>{d.name}</strong><span className="hol-tag">{d.tag}</span></div></li>))}
            </ul>
          </section>)}

        <section className="hol-panel" aria-labelledby="world-h">
          <div className="hol-head"><h2 id="world-h">Worlds conquered</h2><span className="hol-k">Whole campaign achievements</span></div>
          <ol className="hol-worlds">{WORLDS.map((w, i) => {
            const done = hall.worlds.filter(x => Math.ceil(x.floor / 3) === i + 1)
            return <li key={w.name} className={done.length ? 'won' : ''}><strong>{w.name}</strong><span>{done.length ? done.map(d => d.boss ?? 'Boss').join(', ') + ' defeated' : 'Uncleared'}</span></li>
          })}</ol>
        </section>

        {hall.showcase.length > 0 && (
          <section className="hol-panel" aria-labelledby="show-h">
            <div className="hol-head"><h2 id="show-h">Featured creations</h2><Link className="btn sm ghost" href="/crawler/showcase">Open the Showcase</Link></div>
            <ul className="hol-plaques">{hall.showcase.map(s => (
              <li key={s.id} className="hol-plaque"><span className="hol-k">{s.lesson || 'Project'}</span><strong>{s.title}</strong><span className="hol-tag">{s.tag}</span></li>))}</ul>
          </section>)}

        {earlier.length > 0 && (
          <section className="hol-panel" aria-labelledby="hist-h">
            <div className="hol-head"><h2 id="hist-h">Earlier this season</h2></div>
            <ul className="hol-roll">{earlier.map(a => <li key={a.id}><span className="hol-k">{a.week}</span> {a.title} · <span className="hol-tag">{a.tag}</span></li>)}</ul>
          </section>)}

        {hall.seasons.map(s => (
          <section key={s.season} className="hol-panel" aria-label={`${s.season} legends`}>
            <div className="hol-head"><h2>{s.season} · Season legends</h2></div>
            <ul className="hol-roll">{s.awards.map((a, i) => <li key={i}>{a.title} · <span className="hol-tag">{a.tag}</span></li>)}</ul>
          </section>))}
      </>}
    </div>
  )
}
