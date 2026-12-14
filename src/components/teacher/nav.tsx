'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'

const LINKS: [string, string, string?][] = [
  ['/teacher', 'Command Deck', 'Classroom'],
  ['/teacher/seating', 'Seating Chart'],
  ['/teacher/help', 'Project Help'],
  ['/teacher/cfu', 'Check for Understanding'],
  ['/teacher/broadcast', 'Broadcast Room'],
  ['/teacher/xp-import', 'Weekly XP Import'],
  ['/teacher/objectives', 'Objectives'],
  ['/teacher/campaign', 'Dungeon Campaign', 'Game'],
  ['/teacher/events', 'Classroom Events'],
  ['/teacher/rewards', 'Achievements & Loot'],
  ['/teacher/studio', 'Content Studio', 'Content'],
  ['/teacher/settings', 'Settings', 'System'],
  ['/teacher/audit', 'Audit History'],
]

export function TeacherNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname()
  const sp = useSearchParams()
  const c = sp.get('c')
  const q = c ? `?c=${encodeURIComponent(c)}` : ''
  return (
    <>
      {LINKS.map(([href, label, sect]) => (
        <span key={href} style={{ display: 'contents' }}>
          {sect && <div className="sect">{sect}</div>}
          <Link href={href + q} aria-current={(href === '/teacher' ? path === href : path.startsWith(href)) ? 'page' : undefined}>{label}</Link>
        </span>
      ))}
      <div className="sect">Presentation</div>
      <Link href={`/display${q}`} target="_blank">Projector Display ↗</Link>
      <Link href={`/display/checkpoint${q}`} target="_blank">Checkpoint Projector ↗</Link>
      {isAdmin && <><div className="sect">Admin</div><Link href="/teacher/admin" aria-current={path.startsWith('/teacher/admin') ? 'page' : undefined}>Demo Controls</Link></>}
    </>
  )
}

export function ClassTabs({ classes, current, base, query }: { classes: { id: string; name: string; student_count: number }[]; current: string | null; base: string; query?: Record<string, string> }) {
  return (
    <nav className="class-tabs" aria-label="Classes">
      {classes.map(c => <Link key={c.id} href={{ pathname: base, query: { ...query, c: c.id } }} className={`btn sm ${c.id === current ? '' : 'ghost'}`} aria-current={c.id === current ? 'page' : undefined}>{c.name} <span className="dim">({c.student_count})</span></Link>)}
    </nav>
  )
}
