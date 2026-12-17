import { redirect } from 'next/navigation'
import { getDb } from '@/lib/db'
import { getSessionUser, demoModeEnabled, homeFor } from '@/lib/auth'
import { demoLogin } from '@/app/actions/auth'
import { isDeployed, adminPasscode } from '@/lib/access-policy'
import './landing.css'
import { Corp } from '@/components/art'
import { HallAvatar } from '@/components/hall-avatar'
import { StudentLogin, StaffLogin } from '@/components/login-forms'
import { CORPORATION } from '@/lib/content/world'
import { paintedArt } from '@/lib/art/painted'
import { BRAND, WORLDS } from '@/lib/worlds'
import { DemoAccess, EntranceTabs, EntrySequence, HallWelcome, type DemoCrawler } from '@/components/landing/landing-client'

export const dynamic = 'force-dynamic'

const ERRORS: Record<string, string> = {
  passcode: 'That demonstration passcode was not correct.',
  demo: 'That demonstration account is not available.',
  'demo-off': 'Demonstration access is turned off on this deployment.',
  slow: 'Too many demo switches in a short time. Wait a moment.',
  'admin-passcode': 'Administrator passcode required or incorrect.',
  'admin-disabled': 'Administrator access is disabled on this deployment.',
}

export default async function Landing({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await getSessionUser()
  if (user) redirect(homeFor(user.role))
  const { error } = await searchParams
  const demo = demoModeEnabled()
  const db = await getDb()
  const staff = demo ? await db.query<{ id: string; role: string; display_name: string }>(`select id, role, display_name from app_users where is_demo and role in ('admin','teacher','team_teacher') and active order by case role when 'teacher' then 0 when 'admin' then 1 else 2 end, display_name`) : []
  const students = demo ? await db.query<{ id: string; crawler_name: string; level: number; xp: number; classroom: string; race_art: string | null; palette: string; class_id: string | null; class_data: Record<string, unknown> | null; class_name: string | null }>(
    `select s.user_id as id, s.crawler_name, s.level, s.xp, c.name as classroom, r.data->>'art' as race_art, s.palette, s.class_id, k.data as class_data, k.name as class_name
     from students s join classrooms c on c.id = s.classroom_id join app_users u on u.id = s.user_id and u.is_demo and u.active
     left join content r on r.id = s.race_id left join content k on k.id = s.class_id order by c.name, s.xp`) : []
  const featured = [students.find(s => s.xp === 0), students.find(s => s.level >= 3 && s.level < 5 && !s.race_art), students.find(s => s.level >= 5 && !s.class_name), [...students].sort((a, b) => b.xp - a.xp)[0]].filter(Boolean) as typeof students
  const labels = ['Fresh Crawler — Level 1, nothing unlocked yet', 'Ready to choose a race', 'Ready to choose a class', 'Veteran Crawler — top of the demo leaderboard']
  const needsPass = !!process.env.DEMO_PASSCODE
  // Deployed: the demo admin needs ADMIN_PASSCODE; with none configured the admin card is hidden.
  const adminNeedsPass = isDeployed()
  const visibleStaff = staff.filter(s => s.role !== 'admin' || !adminNeedsPass || !!adminPasscode())
  const card = (s: (typeof students)[number], label?: string): DemoCrawler => ({
    id: s.id, crawler_name: s.crawler_name, level: s.level, xp: s.xp, classroom: s.classroom, label,
    portrait: paintedArt('race-' + (s.race_art ?? 'human')) ?? '/art/crawl/race-human.webp',
    emblem: s.class_id ? paintedArt(s.class_id) ?? null : null,
  })
  const welcome = [
    'Welcome, visitor. I am H.A.L.L. Monitor, the Hyper-Advanced Learning Liaison. I was installed to watch one hallway. Now I run the entire dungeon. Nobody has explained how.',
    'Please sign in. The Department of Redundancy would like to remind you to please sign in.',
    'Crawlers to the left. Staff to the left as well, but on the other tab. Glimmerdyne designed this entrance. Glimmerdyne apologizes.',
    'All rewards are cosmetic. All grades stay in the gradebook. All snacks remain your own.',
  ]

  return (
    <main id="main" className="ld">
      <EntrySequence />
      <section className="ld-gate" aria-labelledby="ld-title">
        <div className="ld-backdrop" aria-hidden="true" />
        <div className="ld-lockup">
          <p className="ld-presents"><span aria-hidden="true" className="ld-rule" />{BRAND.presenter}</p>
          <h1 id="ld-title" className="ld-logo">DUNGEON <span>404</span><small>{BRAND.subtitle}</small></h1>
          <p className="ld-tagline">{BRAND.tagline}</p>
          <p className="ld-premise">{BRAND.premise}</p>
          <ol className="ld-worlds" aria-label="Three worlds">
            {WORLDS.map(w => <li key={w.id} style={{ ['--w' as string]: w.accent }}><b>World {w.number}</b><span>{w.name}</span><small>Weeks {w.weeks[0]}–{w.weeks[2]}</small></li>)}
          </ol>
          <p className="ld-corp"><Corp /><span>A {CORPORATION.name} production · {CORPORATION.legal}</span></p>
        </div>
        <div className="ld-entrance">
          {error && ERRORS[error] && <p className="notice err" role="alert">{ERRORS[error]}</p>}
          <EntranceTabs crawler={<StudentLogin demo={demo && needsPass} />} staff={<StaffLogin />} />
        </div>
      </section>

      <section className="ld-hall" aria-label="H.A.L.L. Monitor">
        <HallAvatar mood="amused" size={110} />
        <div>
          <p className="ld-k"><span className="ld-live" aria-hidden="true" />Incoming transmission · H.A.L.L. Monitor</p>
          <HallWelcome lines={welcome} />
        </div>
      </section>

      {demo && (
        <section className="ld-demo" aria-labelledby="demo-h">
          <header><h2 id="demo-h">Demonstration access</h2><span className="chip warn">Fictional classes and students only</span></header>
          <p className="muted">Switch between the teacher, administrator and student perspectives. Changes persist; the administrator can reset all demonstration data.</p>
          <DemoAccess needsPass={needsPass}
            staff={visibleStaff.map(s => ({ ...s, needsAdminPass: s.role === 'admin' && adminNeedsPass }))}
            featured={featured.map((s, i) => card(s, labels[i]))}
            all={students.map(s => card(s))} />
        </section>
      )}

      <footer className="ld-foot">
        <p><strong>Experimental preview.</strong> Dungeon 404 is a separate experiment set in the OASIS universe; it does not change the OASIS classroom platform. Fictional demonstration data only.</p>
        <p className="dim">{CORPORATION.disclaimers.join(' ')}</p>
      </footer>
    </main>
  )
}
