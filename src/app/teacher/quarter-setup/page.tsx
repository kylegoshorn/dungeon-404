import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { quarterPlans, emptyConfig, type QuarterConfig } from '@/lib/intake/quarter'
import { quarterAuthority } from '@/lib/season/authority'
import { QuarterWizard } from './client'

export const metadata = { title: 'Quarterly Setup' }

export default async function QuarterSetupPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const user = await requireStaff()
  const head = (
    <div className="page-head"><div><div className="kicker">My Classes · New quarter</div><h1>Quarterly Setup</h1></div>
      <p className="muted" style={{ maxWidth: 600 }}>Plan the next quarter in nine short steps. Drafts change nothing. The current season keeps running until you review the preview and explicitly activate the plan.</p></div>
  )
  const db = await getDb()
  const refused = await quarterAuthority(db, user).then(() => null, e => (e as Error).message)
  if (refused) return <div className="stack">{head}<p className="notice warn">{refused} You can still prepare classes in <Link href="/teacher/classrooms">Classroom Management</Link> and rosters in <Link href="/teacher/roster-import">Roster Import</Link>.</p></div>
  const [ready] = await db.query<{ ok: boolean }>(`select to_regclass('public.quarter_plans') is not null as ok`)
  if (!ready?.ok) return <div className="stack">{head}<p className="notice warn">The wizard needs migration <code>060_crawler_intake.sql</code>, which is waiting for review (see docs/MIGRATION_REHEARSAL.md).</p></div>
  const plans = await quarterPlans(db, user)
  const wanted = (await searchParams).plan
  const draft = plans.find(p => p.id === wanted && p.status === 'draft') ?? null
  const classes = await db.query<{ id: string; name: string; grade: string; period: string; teacher: string; students: number }>(`select c.id, c.name, c.grade, c.period, u.display_name as teacher,
      (select count(*)::int from students s join app_users su on su.id = s.user_id and su.active where s.classroom_id = c.id) as students
    from classrooms c join app_users u on u.id = c.teacher_id where c.active order by c.grade, c.period`)
  // A teacher plans their own classes only; an administrator may assign new classes to any active staff account.
  const teachers = await db.query<{ id: string; display_name: string }>(`select id, display_name from app_users where role in ('teacher','admin') and active and ($1 = 'admin' or id = $2) order by display_name`, [user.role, user.id])
  const [season] = await db.query<{ name: string; starts_on: string; ends_on: string }>(`select name, starts_on::text, ends_on::text from seasons where status = 'active' limit 1`)
  const initial: QuarterConfig = draft ? { ...emptyConfig(), ...(draft.config as QuarterConfig) } : { ...emptyConfig(), keepClassrooms: classes.map(c => c.id) }
  return (
    <div className="stack">
      {head}
      {season && <p className="muted">Current season: <strong>{season.name}</strong> ({season.starts_on} → {season.ends_on}). It stays active until a plan is activated.</p>}
      <QuarterWizard key={draft?.id ?? 'new'} planId={draft?.id ?? null} initial={initial} classes={classes} teachers={teachers} />
      <section className="panel" aria-labelledby="qp-h">
        <div className="panel-title"><h2 id="qp-h">Plans</h2><Link className="btn sm" href="/teacher/quarter-setup">New plan</Link></div>
        <ul className="list">
          {plans.map(p => <li key={p.id} className="row">
            <span className="grow"><strong>{p.name}</strong> <span className={`chip ${p.status === 'activated' ? 'on' : ''}`}>{p.status}</span></span>
            <span className="muted">{p.status === 'activated' ? `started ${p.season_name ?? ''} · ${new Date(p.activated_at).toLocaleDateString()}` : `updated ${new Date(p.updated_at).toLocaleDateString()}`}</span>
            {p.status === 'draft' && <Link className="btn sm" href={`/teacher/quarter-setup?plan=${p.id}`}>Open</Link>}
          </li>)}
          {!plans.length && <li className="muted">No plans yet.</li>}
        </ul>
      </section>
    </div>
  )
}
