// Workspace hubs (simplified teacher experience): the most-used tools first, everything else one click away.
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { teacherGroups } from '@/components/navigation/groups'
import { pacingSetup } from '@/lib/curriculum/setup'
import { PacingOnboarding } from '../../pacing-onboarding'

export const dynamic = 'force-dynamic'

const HUBS: Record<string, { intro: string; start: number; note?: string }> = {
  classes: { intro: 'Rosters, students and their accounts for each class period.', start: 3 },
  curriculum: { intro: 'Your pacing guide drives Today’s Classroom. Each class period keeps its own pace.', start: 3 },
  grading: { intro: 'Download each week’s 7th and 8th grade Bell Work, and look back at progress. Grading itself happens in Gemini and Canvas.', start: 3, note: 'Sixth-grade Typing.com grading stays entirely outside Dungeon 404.' },
  dungeon: { intro: 'The game world students explore: campaigns, encounters, rewards and recognition.', start: 0 },
  admin: { intro: 'Tools you need a few times a quarter.', start: 0 },
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const g = teacherGroups.find(x => x.hub === `/teacher/workspace/${slug}`)
  return { title: g?.name ?? 'Workspace' }
}

export default async function Hub({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ c?: string; grade?: string }> }) {
  const { slug } = await params
  const group = teacherGroups.find(x => x.hub === `/teacher/workspace/${slug}`), cfg = HUBS[slug]
  if (!group || !cfg) notFound()
  const user = await requireStaff(), db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, (await searchParams).c, (await searchParams).grade)
  const href = (h: string) => { const u = new URL(h, 'https://d.invalid'); if (cls && u.pathname.startsWith('/teacher')) u.searchParams.set('c', String(cls.id)); return u.pathname + u.search + u.hash }
  const setup = slug === 'curriculum' ? await pacingSetup(db, user, classes.map(c => ({ id: String(c.id), name: String(c.name) }))) : null
  const items = group.items.filter(([, h]) => h) as [string, string, string?][]
  const start = items.slice(0, cfg.start), rest = items.slice(cfg.start)
  return (
    <div className="stack hub">
      <header className="page-head"><div><div className="kicker">Workspace</div><h1>{group.name}</h1><p className="muted">{cfg.intro}</p></div></header>
      {setup && !setup.available && <p className="notice warn">Pacing needs migration 011, which is not applied on this database.</p>}
      {setup?.available && !setup.complete && <PacingOnboarding setup={setup} c={cls ? String(cls.id) : undefined} />}
      {start.length > 0 && <nav className="hub-start" aria-label="Most used">{start.map(([label, h, hint]) => <Link key={h} href={href(h)}><strong>{label}</strong><span>{hint}</span></Link>)}</nav>}
      {rest.length > 0 && <section className="panel stack" aria-label={start.length ? 'More tools' : 'Tools'}>
        {start.length > 0 && <h2>More tools</h2>}
        <ul className="hub-list">{rest.map(([label, h, hint]) => <li key={h}><Link href={href(h)}><strong>{label}</strong><span>{hint}</span></Link></li>)}
          {slug === 'admin' && user.role === 'admin' && <li><Link href={href('/teacher/admin')}><strong>Demo Controls</strong><span>Reset the demonstration data</span></Link></li>}</ul>
      </section>}
      {cfg.note && <p className="small muted">{cfg.note}</p>}
    </div>
  )
}
