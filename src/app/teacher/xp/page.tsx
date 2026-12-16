// XP workspace (daily toolbar): Weekly Upload · Students · Seating Chart. The grade / class-period choice lives once,
// in the toolbar. Students works on a whole grade (one roster, each student tagged with their period; XP reaching
// several periods is confirmed) or one period. The seating chart is per room, so it asks for a period.
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, teacherScope } from '@/lib/teacher-data'
import { gradeLabel, periodLabel } from '@/lib/scope'
import { XpImportView } from '../xp-import/view'
import { ClassroomDeck } from '../classroom-deck'
import { SeatingView } from '../seating/view'
import { WorkspaceTabs, WorkspaceHead, ChooseClass, Help } from '../workspace-ui'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'XP' }
const TABS = [['upload', 'Weekly Upload'], ['classes', 'Students'], ['seating', 'Seating Chart']] as const

export default async function XpWorkspace({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string; tab?: string; mode?: string; p?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  const classes = await staffClassrooms(db, user), scope = await teacherScope(classes, sp)
  if (!scope) return <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'upload'
  const cls = scope.all && scope.gradeClasses.length > 1 ? null : scope.cls
  const id = cls?.id ?? ''
  const where = cls ? `c=${id}` : `grade=${scope.grade}`
  const at = (t: string, extra = '') => `/teacher/xp?${where}&tab=${t}${extra}`
  const scopeText = tab === 'upload' ? 'all your classes' : cls ? `${gradeLabel(scope.grade)} · ${periodLabel(cls)}` : `All ${gradeLabel(scope.grade)} classes`
  return <div className="stack ws">
    <WorkspaceHead title="XP" scope={scopeText}>
      <Link className="btn ghost sm" href={`/teacher/activity${id ? '?c=' + id : ''}#recent-xp`}>XP history</Link>
    </WorkspaceHead>
    <WorkspaceTabs label="XP" current={tab} tabs={TABS.map(([k, l]) => [k, l, at(k)])} />
    {tab === 'upload' && <XpImportView searchParams={Promise.resolve({ p: sp.p })} embedded />}
    {tab === 'classes' && (cls
      ? <ClassroomDeck searchParams={Promise.resolve({ c: id })} view="Command Deck" embedded />
      : <ClassroomDeck searchParams={Promise.resolve({ c: scope.gradeClasses[0].id })} view="Command Deck" embedded
          grade={{ label: gradeLabel(scope.grade), classes: scope.gradeClasses }} />)}
    {tab === 'seating' && (!cls
      ? <ChooseClass what="The seating chart" classes={scope.gradeClasses} href={c => `/teacher/xp?c=${c}&tab=seating`} />
      : <>
        <nav className="subnav sub2" aria-label="Seating chart mode">
          <Link href={at('seating')} aria-current={sp.mode !== 'help' ? 'page' : undefined}>Award or deduct XP</Link>
          <Link href={at('seating', '&mode=help')} aria-current={sp.mode === 'help' ? 'page' : undefined}>Project help</Link>
        </nav>
        {sp.mode === 'help' && <Help label="Project help rules"><p>Three free help requests per project; each additional request is a one-point project grade deduction.</p></Help>}
        <SeatingView searchParams={Promise.resolve({ c: id, mode: sp.mode === 'help' ? 'help' : undefined, p: sp.p })} embedded /></>)}
  </div>
}
