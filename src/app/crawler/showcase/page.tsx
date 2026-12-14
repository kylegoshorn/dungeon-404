import { requireStudent } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getCrawler } from '@/lib/crawler-data'
import { publicShowcase, myShowcase } from '@/lib/recognition/showcase'
import { SafeLink } from '@/components/recognition/safe-link'
import { SubmitForm } from './submit'
import '../legends/legends.css'

export const metadata = { title: 'Student Showcase' }
const STATUS: Record<string, string> = { submitted: 'Waiting for review', approved: 'In the Showcase', featured: 'Featured in the Hall', archived: 'Archived' }

export default async function Showcase() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const db = await getDb()
  const [pub, mine] = await Promise.all([publicShowcase(db, c.s.classroom_id), myShowcase(db, user.id)])
  return (
    <div className="hol">
      <header className="hol-hero"><div className="hol-arch" aria-hidden="true" /><p className="hol-k">Exhibit wing · teacher-reviewed</p><h1>Student Showcase</h1>
        <p className="hol-sub">Work your teacher approved for the class to see. Gamer tags only. Nothing appears here until it passes review.</p></header>
      {!pub.ready && <p className="notice warn" role="status">The Showcase is being installed. Check back after your teacher turns it on.</p>}
      {pub.ready && !pub.enabled && <p className="hol-empty" role="status">The exhibit wing is closed for this class right now.</p>}
      {pub.enabled && <>
        <section className="hol-panel" aria-labelledby="sub-h">
          <div className="hol-head"><h2 id="sub-h">Submit your work</h2><span className="hol-k">Up to 3 waiting at a time</span></div>
          <SubmitForm />
        </section>
        {mine.length > 0 && <section className="hol-panel" aria-labelledby="mine-h"><div className="hol-head"><h2 id="mine-h">Your submissions</h2><span className="hol-k">Only you see status and feedback</span></div>
          <ul className="hol-roll">{mine.map(m => <li key={m.id}><strong>{m.title}</strong> · {STATUS[m.status] ?? m.status}{m.teacher_feedback && <p className="dim">Teacher: {m.teacher_feedback}</p>}</li>)}</ul></section>}
        <section className="hol-panel" aria-labelledby="gal-h">
          <div className="hol-head"><h2 id="gal-h">Exhibits</h2></div>
          {!pub.entries.length ? <p className="hol-empty">The exhibit hall is empty. Corporate calls this minimalism.</p> :
            <ul className="hol-plaques">{pub.entries.map(e => (
              <li key={e.id} className={`hol-plaque${e.featured ? '' : ' plain'}`}>
                <span className="hol-k">{e.featured ? 'Featured · ' : ''}{e.grade} grade{e.lesson ? ` · ${e.lesson}` : ''}</span>
                <strong>{e.title}</strong><span className="hol-tag">{e.tag}</span>
                {e.description && <p>{e.description}</p>}
                {e.teacher_feedback && <p><em>Teacher note: {e.teacher_feedback}</em></p>}
                {e.project_url && <SafeLink href={e.project_url}>Open project</SafeLink>}
                {e.screenshot_url && <SafeLink href={e.screenshot_url}>View screenshot</SafeLink>}
              </li>))}</ul>}
        </section>
      </>}
    </div>
  )
}
