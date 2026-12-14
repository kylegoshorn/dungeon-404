import Link from 'next/link'
import { notFound } from 'next/navigation'
import { RACES } from '@/lib/content/races'
import { CLASSES } from '@/lib/content/classes'
import { FLOORS } from '@/lib/content/world'
import { paintedArt } from '@/lib/art/painted'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { campaignProjects } from '@/lib/game/help'
import {
  PageHeader,
  Panel,
  StateMessage,
  DataTable,
} from '@/components/ui/core'
import { AddStudent } from '@/components/teacher/add-student'

const titles: Record<string, string> = {
  'quick-actions': 'Quick Actions',
  projects: 'Projects',
  progress: 'Student Progress',
  rankings: 'Rankings',
  accounts: 'Student Accounts',
  artwork: 'Artwork',
}
export default async function TeacherSection({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>
  searchParams: Promise<{ c?: string }>
}) {
  const user = await requireStaff(),
    { section } = await params
  if (!Object.hasOwn(titles, section)) notFound()
  const db = await getDb(),
    cls = await pickClass(
      await staffClassrooms(db, user),
      (await searchParams).c,
    )
  if (!cls) return <StateMessage>No classrooms assigned.</StateMessage>
  const href = (path: string) =>
    path + (path.includes('?') ? '&' : '?') + 'c=' + encodeURIComponent(cls.id)
  let content
  if (section === 'quick-actions') {
    const actions = [
      ['Award XP', '/teacher/seating'],
      ['Launch a check', '/teacher/cfu'],
      ['Record project help', '/teacher/seating?mode=help'],
      ['Import weekly XP', '/teacher/xp-import'],
    ]
    content = (
      <div className="row">
        {actions.map(([label, to]) => (
          <Link className="btn" key={to} href={href(to)}>
            {label}
          </Link>
        ))}
      </div>
    )
  } else if (section === 'artwork') {
    const entries = [...FLOORS, ...RACES, ...CLASSES]
    content = (
      <div className="art-grid">
        {entries.map((item) => (
          <figure key={item.id}>
            <img loading="lazy" alt="" width="144" src={paintedArt(item.id)} />
            <figcaption>{item.name}</figcaption>
          </figure>
        ))}
      </div>
    )
  } else if (section === 'projects') {
    const projects = await campaignProjects(db, cls.campaign_grade)
    content = (
      <Panel>
        {projects.length ? (
          <ul className="list">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={href('/teacher/help?p=' + p.id)}>{p.title}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <StateMessage>No projects in this campaign.</StateMessage>
        )}
        <Link href={href('/teacher/objectives')}>Manage objectives</Link>
      </Panel>
    )
  } else {
    const roster = await rosterFor(db, cls.id)
    if (section === 'rankings') roster.sort((a, b) => b.xp - a.xp)
    content = (
      <>
        {section === 'accounts' && <AddStudent classroomId={cls.id} />}
        <Panel>
          <DataTable label={titles[section]}>
            <thead>
              <tr>
                {section === 'rankings' && <th>Rank</th>}
                <th>Student</th>
                <th>Crawler</th>
                <th>Level</th>
                <th>XP</th>
              </tr>
            </thead>
            <tbody>
              {roster.map((s, i) => (
                <tr key={s.user_id}>
                  {section === 'rankings' && <td>{i + 1}</td>}
                  <td>
                    <Link href={href('/teacher/student/' + s.user_id)}>
                      {s.real_name}
                    </Link>
                  </td>
                  <td>{s.crawler_name}</td>
                  <td>{s.level}</td>
                  <td>{s.xp}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {!roster.length && (
            <StateMessage>This class has no active students.</StateMessage>
          )}
        </Panel>
      </>
    )
  }
  return (
    <div className="stack">
      <PageHeader
        title={titles[section]}
        context={section === 'artwork' ? 'Dungeon archive' : cls.name}
      />
      {content}
    </div>
  )
}
