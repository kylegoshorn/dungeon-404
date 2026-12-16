// XP workspace (daily toolbar): Weekly Upload · Classes · Seating Chart. Reuses the weekly CSV import,
// the class roster deck (search, individual and bulk XP, undo, recent XP) and the interactive seating chart.
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { XpImportView } from '../xp-import/view'
import { ClassroomDeck } from '../classroom-deck'
import { SeatingView } from '../seating/view'
import { WorkspaceTabs, ClassBar, WorkspaceHead } from '../workspace-ui'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'XP' }
const TABS = [['upload', 'Weekly Upload'], ['classes', 'Classes'], ['seating', 'Seating Chart']] as const

export default async function XpWorkspace({ searchParams }: { searchParams: Promise<{ c?: string; tab?: string; mode?: string; p?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const classes = await staffClassrooms(db, user), cls = await pickClass(classes, sp.c)
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'upload'
  const id = cls ? String(cls.id) : ''
  const at = (t: string, c = id, extra = '') => `/teacher/xp?${c ? `c=${c}&` : ''}tab=${t}${extra}`
  return <div className="stack ws">
    <WorkspaceHead kicker="XP" title={tab === 'upload' ? 'Weekly XP Upload' : String(cls?.name ?? 'XP')}>
      <Link className="btn ghost" href={`/teacher/activity?c=${id}#recent-xp`}>XP history</Link>
    </WorkspaceHead>
    {tab !== 'upload' && cls && <ClassBar classes={classes as never} current={id} href={c => at(tab, c, tab === 'seating' && sp.mode === 'help' ? '&mode=help' : '')} />}
    <WorkspaceTabs label="XP" current={tab} tabs={TABS.map(([k, l]) => [k, l, at(k)])} />
    {tab === 'upload' && <XpImportView searchParams={Promise.resolve({ p: sp.p })} embedded />}
    {tab === 'classes' && (cls ? <ClassroomDeck searchParams={Promise.resolve({ c: id })} view="Command Deck" embedded /> : <p className="notice">No authorized classrooms.</p>)}
    {tab === 'seating' && (cls ? <>
      <nav className="subnav sub2" aria-label="Seating chart mode">
        <Link href={at('seating')} aria-current={sp.mode !== 'help' ? 'page' : undefined}>Award or deduct XP</Link>
        <Link href={at('seating', id, '&mode=help')} aria-current={sp.mode === 'help' ? 'page' : undefined}>Project help</Link>
      </nav>
      {sp.mode === 'help' && <p className="small muted">Three free help requests per project; each additional request is a one-point project grade deduction.</p>}
      <SeatingView searchParams={Promise.resolve({ c: id, mode: sp.mode === 'help' ? 'help' : undefined, p: sp.p })} embedded /></> : <p className="notice">No authorized classrooms.</p>)}
  </div>
}
