import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { gradingReady, listPolicies } from '@/lib/grading/policy'
import { listBatches } from '@/lib/grading/gemini'
import { GeminiWorkflow } from './client'
import '../grading.css'

export const dynamic = 'force-dynamic'

export default async function GeminiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await gradingReady(db))) return <div className="stack"><h1>Gemini Grading Workflow</h1><p className="notice warn">Unavailable · migrations 008–010 require approval.</p></div>
  const classes = (await staffClassrooms(db, user)).map(c => ({ id: c.id as string, name: c.name as string, grade: c.campaign_grade as string, period: c.period as string }))
  const seasons = await db.query<{ id: string; name: string; status: string }>("select id, name, status from seasons order by (status='active') desc, created_at desc limit 12")
  const policies = (await listPolicies(db, user)).map(p => ({ id: p.id, label: `${p.name} · v${p.version}` }))
  const batches = JSON.parse(JSON.stringify(await listBatches(db, user)))
  return <div className="stack grading">
    <header className="page-head"><div><div className="kicker">Advanced alternative · pseudonymous Excel workflow</div><h1>Gemini Grading Workflow</h1>
      <p className="notice">The school’s nine-column <Link href="/teacher/grading/gemini">Gemini CSV</Link> is the primary weekly workflow. This older workbook uses random reference IDs instead of names.</p>
      <p className="muted">1 Export the weekly workbook → 2 upload it with the prompt to your school-approved Gemini account → 3 review Gemini's red flags → 4 import Gemini's CSV here → 5 approve or adjust grades in the <Link href="/teacher/grading">Grading Center</Link> → 6 download the <Link href="/teacher/grading/canvas">Canvas CSV</Link>.</p>
      <p className="muted small">Dungeon 404 never contacts Gemini or any AI service. The workbook uses random student reference IDs for this batch only; names, emails and IDs stay in Dungeon 404.</p></div></header>
    <GeminiWorkflow classes={classes} seasons={seasons} policies={policies} batches={batches} initial={{ c: sp.c, season: sp.season, week: sp.week, policy: sp.policy }} />
  </div>
}
