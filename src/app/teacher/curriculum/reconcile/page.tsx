import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { curriculumReady } from '@/lib/curriculum/import'
import { reconcileOverview } from '@/lib/curriculum/reconcile'
import { ReconcileClient } from './client'
import '../curriculum.css'

export const dynamic = 'force-dynamic'
export default async function Page({ searchParams }: { searchParams: Promise<{ grade?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await curriculumReady(db))) return <div className="stack"><h1>Update class plans</h1>
    <p className="notice warn">Unavailable · migration 011_curriculum_engine.sql requires approval and application.</p></div>
  const grade = ['6th', '7th', '8th'].includes(sp.grade ?? '') ? sp.grade : undefined
  const classes = await reconcileOverview(db, user, { grade })
  return <div className="stack curriculum reconcile">
    <header><div className="kicker">Pacing Guide &amp; Curriculum · after a revised workbook</div><h1>Update class plans from the curriculum</h1>
      <p className="muted">Each class period keeps its own plan. Choose which changes to apply to which class, preview the new dates, then confirm.
        Completed, skipped and published lessons, published displays, Bell Work questions, student responses, grades and deadlines are never changed.</p></header>
    <nav className="row" aria-label="Grade">{[undefined, '6th', '7th', '8th'].map(g => <Link key={g ?? 'all'} className={'btn' + (g === grade ? ' primary' : ' ghost')} href={g ? `/teacher/curriculum/reconcile?grade=${g}` : '/teacher/curriculum/reconcile'}>{g ? `${g} grade` : 'All grades'}</Link>)}</nav>
    {!classes.length ? <p className="panel">No class has a pacing plan yet. <Link href="/teacher/pacing">Create one on the pacing page</Link>.</p>
      : <ReconcileClient classes={JSON.parse(JSON.stringify(classes))} />}
    <p><Link href="/teacher/curriculum">← Pacing Guide &amp; Curriculum</Link></p>
  </div>
}
