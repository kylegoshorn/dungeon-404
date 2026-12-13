import { redirect } from 'next/navigation'
import { getDb } from '@/lib/db'
import { getSessionUser, demoModeEnabled } from '@/lib/auth'
import { demoLogin } from '@/app/actions/auth'
import { isDeployed, adminPasscode } from '@/lib/access-policy'
import { SystemFace, Corp, Avatar, ClassEmblem } from '@/components/art'
import { StudentLogin, StaffLogin } from '@/components/login-forms'
import { ADS, CORPORATION } from '@/lib/content/world'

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
  if (user) redirect(user.role === 'student' ? '/crawler' : '/teacher')
  const { error } = await searchParams
  const demo = demoModeEnabled()
  const db = await getDb()
  const staff = demo ? await db.query<{ id: string; role: string; display_name: string }>(`select id, role, display_name from app_users where is_demo and role in ('admin','teacher') and active order by role desc`) : []
  const students = demo ? await db.query<{ id: string; crawler_name: string; level: number; xp: number; classroom: string; race_art: string | null; palette: string; class_data: Record<string, unknown> | null; class_name: string | null }>(
    `select s.user_id as id, s.crawler_name, s.level, s.xp, c.name as classroom, r.data->>'art' as race_art, s.palette, k.data as class_data, k.name as class_name
     from students s join classrooms c on c.id = s.classroom_id join app_users u on u.id = s.user_id and u.is_demo and u.active
     left join content r on r.id = s.race_id left join content k on k.id = s.class_id order by c.name, s.xp`) : []
  const featured = [students.find(s => s.xp === 0), students.find(s => s.level >= 3 && s.level < 5 && !s.race_art), students.find(s => s.level >= 5 && !s.class_name), [...students].sort((a, b) => b.xp - a.xp)[0]].filter(Boolean) as typeof students
  const labels = ['Fresh Crawler — Level 1, nothing unlocked yet', 'Ready to choose a race', 'Ready to choose a class', 'Veteran Crawler — top of the demo leaderboard']
  const needsPass = !!process.env.DEMO_PASSCODE
  // Deployed: the demo admin needs ADMIN_PASSCODE; with none configured the admin card is hidden.
  const adminNeedsPass = isDeployed()
  const visibleStaff = staff.filter(s => s.role !== 'admin' || !adminNeedsPass || !!adminPasscode())

  return (
    <main id="main" className="landing">
      <section className="hero">
        <div>
          <div className="row" style={{ justifyContent: 'inherit' }}><Corp /><span className="mono dim">{CORPORATION.short} PRESENTS</span></div>
          <h1 className="logo404">DUNGEON <span className="n">404</span><br /><span style={{ fontSize: '.45em', color: 'var(--portal)' }}>THE CLASSROOM CRAWL</span></h1>
          <p className="tagline">&gt; Education is mandatory. Escape not found.</p>
          <p className="muted" style={{ maxWidth: 560 }}>An intergalactic entertainment corporation has acquired middle school computer science and turned it into a nine-floor dungeon. Students are Crawlers. The announcer is a hall monitor that was promoted by mistake. All rewards are cosmetic. All grades stay in the gradebook.</p>
          <p className="notice warn" style={{ maxWidth: 560 }}><strong>Experimental build.</strong> Independent from OASIS. Contains fictional demonstration classes and students only.</p>
        </div>
        <div className="panel system-panel" style={{ justifySelf: 'stretch' }}>
          <SystemFace expression="excited" size={150} />
          <div>
            <div className="headline">H.A.L.L. MONITOR ONLINE</div>
            <p className="body">Welcome, visitor. I am the Hyper-Advanced Learning Liaison. I was installed to watch one hallway. Now I run the entire dungeon. Nobody has explained how. Please sign in.</p>
          </div>
        </div>
      </section>
      <div className="marquee" aria-hidden="true"><span>{ADS.map(([n, t]) => `★ ${n.toUpperCase()}: ${t}   `).join('')}</span></div>
      {error && ERRORS[error] && <p className="notice err" role="alert">{ERRORS[error]}</p>}

      {demo && (
        <section className="panel hazard" aria-labelledby="demo-h">
          <div className="panel-title"><h2 id="demo-h">Demonstration Access</h2><span className="chip warn">Fictional data only</span></div>
          <p className="muted">Switch freely between the teacher, administrator and student perspectives. Changes persist; the administrator can reset all demonstration data.</p>
          {needsPass && <p className="dim">This deployment requires the demo passcode below for each switch (remembered for 7 days).</p>}
          <div className="demo-grid">
            {visibleStaff.map(s => (
              <form key={s.id} action={demoLogin} className="panel" style={{ display: 'grid', gap: '.5rem' }}>
                <input type="hidden" name="userId" value={s.id} />
                <strong className="display-font">{s.role === 'admin' ? 'Dungeon Overseer' : 'Dungeon Master (Teacher)'}</strong>
                <span className="dim">{s.display_name}</span>
                {needsPass && <input name="passcode" type="password" placeholder="Demo passcode" aria-label="Demo passcode" />}
                {s.role === 'admin' && adminNeedsPass && <input name="adminPasscode" type="password" required placeholder="Administrator passcode" aria-label="Administrator passcode" />}
                <button className="btn primary">Enter as {s.role === 'admin' ? 'Admin' : 'Teacher'}</button>
              </form>
            ))}
            {featured.map((s, i) => (
              <form key={s.id} action={demoLogin} className="panel" style={{ display: 'grid', gap: '.5rem' }}>
                <input type="hidden" name="userId" value={s.id} />
                <div className="row"><Avatar raceArt={s.race_art ?? 'human'} palette={s.palette} size={56} /><ClassEmblem klass={s.class_data ? { id: 'x', kind: 'class', name: s.class_name ?? '', data: s.class_data } : null} size={36} /><div><strong>{s.crawler_name}</strong><div className="dim">Lv {s.level} · {s.classroom}</div></div></div>
                <span className="dim">{labels[i]}</span>
                {needsPass && <input name="passcode" type="password" placeholder="Demo passcode" aria-label="Demo passcode" />}
                <button className="btn portal">Crawl as {s.crawler_name}</button>
              </form>
            ))}
          </div>
          <details style={{ marginTop: '1rem' }}>
            <summary className="btn sm ghost">Choose any of the {students.length} demonstration crawlers</summary>
            <form action={demoLogin} className="row" style={{ marginTop: '.6rem' }}>
              <select name="userId" aria-label="Demonstration crawler">{students.map(s => <option key={s.id} value={s.id}>{s.classroom} — {s.crawler_name} (Lv {s.level}, {s.xp} XP)</option>)}</select>
              {needsPass && <input name="passcode" type="password" placeholder="Demo passcode" aria-label="Demo passcode" />}
              <button className="btn">Enter</button>
            </form>
          </details>
        </section>
      )}

      <section className="grid cols-2">
        <div className="panel"><div className="panel-title"><h2>Crawler Login</h2></div><StudentLogin /></div>
        <div className="panel"><div className="panel-title"><h2>Staff Login</h2></div><StaffLogin /></div>
      </section>
      <p className="dim" style={{ textAlign: 'center' }}>{CORPORATION.disclaimers.join(' ')}</p>
    </main>
  )
}
