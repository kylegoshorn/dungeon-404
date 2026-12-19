import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { teacherBoard, PERIODS, type Period } from '@/lib/recognition/leaderboards'
import { recognitionSettings } from '@/lib/recognition/hall'
import { ClassSwitch } from '@/components/recognition/class-switch'

export const metadata = { title: 'Leaderboards' }
const LABEL: Record<Period, string> = { week: 'This week', season: 'Season', lifetime: 'Lifetime' }

export default async function TeacherLeaderboards({ searchParams }: { searchParams: Promise<{ grade?: string; c?: string; period?: string }> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, sp.c, sp.grade)
  if (!cls) return <p className="notice">No authorized classroom.</p>
  const period = (PERIODS.includes(sp.period as Period) ? sp.period : 'week') as Period
  const [rows, set] = await Promise.all([teacherBoard(db, user, cls.id, period), recognitionSettings(db, cls.id)])
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">{String(cls.name)} · Teacher view (not for projection)</div><h1>Leaderboards</h1></div><Link className="btn sm" href={`/teacher/legends?c=${cls.id}`}>Board settings</Link></div>
      <ClassSwitch classes={classes.map(c => ({ id: c.id as string, name: c.name as string }))} current={cls.id} path="/teacher/leaderboards" />
      <nav className="row" aria-label="Period">{PERIODS.map(p => <Link key={p} className={`btn sm${p === period ? ' primary' : ' ghost'}`} href={`/teacher/leaderboards?c=${cls.id}&period=${p}`}>{LABEL[p]}</Link>)}</nav>
      <p className="dim">Students see: class board {cls.rankings_enabled ? 'on' : 'off'} · grade board {set.grade_board ? 'on' : 'off'} · schoolwide {set.school_board ? 'on' : 'off'} · top {set.board_size} only, gamer tags only. XP is never a grade; this list is for your eyes.</p>
      <section className="panel"><div style={{ overflowX: 'auto' }}><table><thead><tr><th>#</th><th>Student</th><th>Gamer tag</th><th>Level</th><th>{LABEL[period]} XP</th><th>Public boards</th></tr></thead><tbody>
        {rows.map((r, i) => <tr key={r.user_id}><td>{i + 1}</td><td>{r.real_name}</td><td>{r.crawler_name}</td><td>{r.level}</td><td>{r.xp}</td><td>{r.hidden ? 'Opted out' : i < set.board_size && r.xp > 0 ? 'Shown' : '—'}</td></tr>)}
      </tbody></table></div></section>
    </div>
  )
}
