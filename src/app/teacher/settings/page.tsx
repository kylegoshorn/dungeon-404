import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms } from '@/lib/teacher-data'
import { aiStatus, monthlyUsage } from '@/lib/studio/ai'
import { Settings } from './settings'

export const metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const user = await requireStaff()
  const db = await getDb()
  const [cfg, classes, used] = await Promise.all([getConfig(db), staffClassrooms(db, user), monthlyUsage(db)])
  const ai = aiStatus(cfg, used)
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">System configuration</div><h1>Settings</h1></div></div>
      <section className="panel">
        <div className="panel-title"><h2>Classroom expectations</h2><span className="dim">Canvas remains the official gradebook</span></div>
        <ul>{cfg.expectations.map(e => <li key={e}>{e}</li>)}</ul>
        <div className="row">{cfg.gradeCategories.map(g => <span key={g.name} className="chip">{g.name}: {g.weight}% ({g.gameLabel})</span>)}</div>
      </section>
      <Settings isAdmin={user.role === 'admin'} cfg={cfg} classes={classes.map(c => ({ id: c.id as string, name: c.name as string, rankings: c.rankings_enabled as boolean, celebrations: c.celebrations_enabled as boolean }))} ai={{ ...ai, hasKey: !!process.env.ANTHROPIC_API_KEY }} />
    </div>
  )
}
