import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { gradingReady, listPolicies, policyConfig } from '@/lib/grading/policy'
import { ensureBellAchievements } from '@/lib/bell-work/recognition'
import { weeklyLedger, suggestedWeek, type LedgerFilter } from '@/lib/grading/ledger'
import { WORLDS } from '@/lib/worlds'
import { GradingClient, PolicyEditor } from './client'
import { SchoolGeminiCsv } from './school-csv'
import './grading.css'

export const dynamic = 'force-dynamic'
type SP = Record<string, string | undefined>
const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined)
const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined)
const int = (v: string | undefined, lo: number, hi: number) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : undefined }

export default async function GradingPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await gradingReady(db))) return <div className="stack"><h1>Weekly Grading Center</h1><p className="notice warn">Unavailable · migrations 008–010 (Bell Work and grading) require approval. Existing classroom tools remain available.</p></div>
  await db.tx(q => ensureBellAchievements(q)) // definitions only, in 'review' until an administrator publishes them
  const classes = await staffClassrooms(db, user)
  const seasons = await db.query<{ id: string; name: string; status: string }>("select id, name, status from seasons order by (status='active') desc, created_at desc limit 12")
  const active = seasons.find(s => s.status === 'active')
  const f: LedgerFilter = {
    classroomIds: uuid(sp.c) ? [sp.c!] : undefined, grade: ['6th', '7th', '8th'].includes(sp.grade ?? '') ? sp.grade : undefined,
    period: sp.period && /^[0-9A-Za-z]{1,4}$/.test(sp.period) ? sp.period : undefined, seasonId: uuid(sp.season) ?? active?.id,
    world: int(sp.world, 1, 3), week: int(sp.week, 1, 9), studentId: uuid(sp.student), from: date(sp.from), to: date(sp.to),
  }
  const policies = await listPolicies(db, user)
  const policy = policies.find(p => p.id === sp.policy) ?? policies[0] ?? null
  const ledger = f.week || f.world || f.from || f.studentId ? await weeklyLedger(db, user, f) : []
  const rows = ledger.map(g => ({ ...g, suggested: policy ? suggestedWeek(g, policyConfig.parse(policy.config)) : null }))
  const students = f.classroomIds ? await db.query<{ user_id: string; real_name: string }>('select user_id, real_name from students where classroom_id=$1 order by real_name', [f.classroomIds[0]]) : []
  const totals = rows.reduce((t, r) => ({ req: t.req + r.required, sub: t.sub + r.submitted, late: t.late + r.late, miss: t.miss + r.missing, flags: t.flags + r.flags }), { req: 0, sub: 0, late: 0, miss: 0, flags: 0 })
  const exportHref = `/teacher/grading/export?${new URLSearchParams(Object.entries({ c: sp.c, grade: sp.grade, season: f.seasonId, week: f.week ? String(f.week) : undefined, policy: policy?.id }).filter(([, v]) => v) as [string, string][])}`

  // School Gemini CSV (7th and 8th grade written Bell Work; sixth grade uses Typing.com outside Dungeon 404).
  const csvGrade = ['7th', '8th'].includes(sp.grade ?? '') ? sp.grade! : '8th'
  const csvPeriods = (g: string) => [...new Set(classes.filter(c => c.campaign_grade === g || c.grade === g).map(c => String(c.period)).filter(v => /^\d{1,3}$/.test(v)))].sort((x, y) => Number(x) - Number(y))

  return <div className="stack grading">
    <header className="page-head"><div><div className="kicker">Private teacher workspace · Bell Work</div><h1>Weekly Grading Center</h1>
      <p className="muted">Completion counts on-time and late work; quality is graded separately. Suggestions are never grades until you approve them. Nothing is sent anywhere.</p></div></header>
    <section className="panel"><h2>Friday workflow</h2><p>One workbook per grade with every period: review the week, download, grade with Gemini, import, approve here, then export to Canvas.</p><div className="row wrap">{['7th', '8th'].filter(g => classes.some(c => c.campaign_grade === g)).map(g => <Link key={g} className="btn primary" href={`/teacher/grading/export?grade=${g}`}>Grade {g[0]} · this week</Link>)}<Link className="btn ghost" href="/teacher/grading/canvas-mapping">Canvas grade file</Link></div></section>

    <form className="panel grading-filters" aria-label="Grading filters">
      <label>Grade<select name="grade" defaultValue={f.grade ?? ''}><option value="">All</option>{['6th', '7th', '8th'].map(g => <option key={g}>{g}</option>)}</select></label>
      <label>Class period<select name="c" defaultValue={sp.c ?? ''}><option value="">All my classes</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · P{c.period}</option>)}</select></label>
      <label>Season<select name="season" defaultValue={f.seasonId ?? ''}>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}{s.status === 'active' ? ' (active)' : ''}</option>)}</select></label>
      <label>World<select name="world" defaultValue={f.world ?? ''}><option value="">Any</option>{WORLDS.map((w, i) => <option key={w.name} value={i + 1}>{w.name}</option>)}</select></label>
      <label>Instructional week<select name="week" defaultValue={f.week ?? ''}><option value="">Any</option>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>Week {i + 1} · {WORLDS[Math.floor(i / 3)].name}</option>)}</select></label>
      {students.length > 0 && <label>Student<select name="student" defaultValue={f.studentId ?? ''}><option value="">All</option>{students.map(s => <option key={s.user_id} value={s.user_id}>{s.real_name}</option>)}</select></label>}
      <label>From<input type="date" name="from" defaultValue={f.from ?? ''} /></label>
      <label>To<input type="date" name="to" defaultValue={f.to ?? ''} /></label>
      <label>Grading policy<select name="policy" defaultValue={policy?.id ?? ''}>{policies.length ? policies.map(p => <option key={p.id} value={p.id}>{p.name} · v{p.version}</option>) : <option value="">No policy yet</option>}</select></label>
      <button className="btn primary">Show</button>
    </form>

    {!policy && <p className="notice warn">Create a grading policy below before approving grades. No point value or late penalty is assumed.</p>}
    {!rows.length ? <p className="notice">Choose an instructional week, world, date range or student to load Bell Work. Only lessons you published with Bell Work appear; unpublished lessons are never counted as missing.</p> : <>
      <section className="grading-totals" aria-label="Totals">
        <div><strong>{totals.sub}/{totals.req}</strong><span>submitted / required</span></div>
        <div><strong>{totals.late}</strong><span>late (counts as submitted)</span></div>
        <div><strong>{totals.miss}</strong><span>missing</span></div>
        <div><strong>{totals.flags}</strong><span>review flags</span></div>
        {f.week && policy && <div><Link className="btn" href={exportHref}>Gemini workbook ▸</Link></div>}
      </section>
      <GradingClient rows={JSON.parse(JSON.stringify(rows))} policy={policy ? { id: policy.id, name: policy.name, version: policy.version, dailyPoints: policyConfig.parse(policy.config).dailyPoints } : null} />
    </>}

    {f.seasonId && <details><summary>Other existing CSV export</summary><SchoolGeminiCsv seasonId={f.seasonId} periods={[...new Set([...csvPeriods('7th'), ...csvPeriods('8th')])].sort((x, y) => Number(x) - Number(y))} grade={csvGrade} week={f.week} from={f.from} to={f.to} /></details>}

    <PolicyEditor policies={JSON.parse(JSON.stringify(policies))} />
  </div>
}
