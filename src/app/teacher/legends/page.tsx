import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { recognitionReady, MIGRATION_NOTICE } from '@/lib/recognition/awards'
import { recognitionSettings, hallFor } from '@/lib/recognition/hall'
import { ClassSwitch } from '@/components/recognition/class-switch'
import { HallControls } from './controls'

export const metadata = { title: 'Hall of Legends' }

export default async function TeacherLegends({ searchParams }: { searchParams: Promise<{ grade?: string; c?: string }> }) {
  const user = await requireStaff()
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, (await searchParams).c, (await searchParams).grade)
  if (!cls) return <p className="notice">No authorized classroom.</p>
  const head = <div className="page-head"><div><div className="kicker">{String(cls.name)} · Recognition</div><h1>Hall of Legends</h1></div><Link className="btn sm" href={`/teacher/awards?c=${cls.id}`}>Weekly Awards</Link></div>
  if (!(await recognitionReady(db))) return <div className="stack">{head}<p className="notice warn" role="status">{MIGRATION_NOTICE}</p></div>
  const [settings, roster, hall, prefs] = await Promise.all([
    recognitionSettings(db, cls.id), rosterFor(db, cls.id), hallFor(db, cls.id),
    db.query<{ student_id: string; hide_from_boards: boolean; hide_from_hall: boolean }>('select p.* from recognition_prefs p join students s on s.user_id=p.student_id where s.classroom_id=$1', [cls.id]),
  ])
  const pm = new Map(prefs.map(p => [p.student_id, p]))
  return (
    <div className="stack">
      {head}
      <ClassSwitch classes={classes.map(c => ({ id: c.id as string, name: c.name as string }))} current={cls.id} path="/teacher/legends" />
      <HallControls classroomId={cls.id} settings={settings} rankingsEnabled={!!cls.rankings_enabled}
        students={roster.map(r => ({ id: r.user_id as string, name: r.real_name as string, tag: r.crawler_name as string, hideBoards: !!pm.get(r.user_id as string)?.hide_from_boards, hideHall: !!pm.get(r.user_id as string)?.hide_from_hall }))} />
      <section className="panel">
        <div className="panel-title"><h2>What students see</h2><span className="dim">Gamer tags only · {hall.enabled ? 'Hall open' : 'Hall closed'}</span></div>
        {!hall.enabled ? <p className="empty-state">The Hall is closed. Students still see their own private trophy shelf.</p> : <ul className="list">
          {hall.awards.slice(0, 12).map(a => <li key={a.id}><div><strong>{a.title}</strong> · {a.tag} <span className="dim">{a.week} · {a.categoryLabel}</span></div></li>)}
          {hall.discoveries.map(d => <li key={d.tag + d.id}><div>{d.rarity} {d.kind}: <strong>{d.name}</strong> · {d.tag}</div></li>)}
          {hall.accomplishments.map(d => <li key={d.tag + d.id}><div>Achievement: <strong>{d.name}</strong> · {d.tag}</div></li>)}
          {hall.showcase.map(s => <li key={s.id}><div>Featured: <strong>{s.title}</strong> · {s.tag}</div></li>)}
          {!hall.awards.length && !hall.discoveries.length && !hall.accomplishments.length && <li className="dim">Nothing public yet.</li>}
        </ul>}
        <p className="dim">Never shown: real names, grades, missing work, attendance, help requests, discipline, improvement or academic awards, academic achievements, classified achievements. Hide an individual award from the Weekly Awards history.</p>
      </section>
    </div>
  )
}
