import {classroomQuiet,presentationReady} from '@/lib/classroom-presentation'
import {quietAction} from '@/app/actions/presentation'
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { calendarReady } from '@/lib/season/server'
import { calendarState, type Calendar } from '@/lib/season/calendar'
import { WORLDS } from '@/lib/worlds'
import { ClassroomDeck } from './classroom-deck'
import './command-center.css'
import './lessons/lessons.css'
import { curriculumReady } from '@/lib/curriculum/import'
import { schoolDate } from '@/lib/season/calendar'

export async function CommandCenter({searchParams}:{searchParams:Promise<{c?:string}>}) {
  const user=await requireStaff(), db=await getDb()
  const cls=await pickClass(await staffClassrooms(db,user),(await searchParams).c)
  if(!cls)return <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>
  const quietReady=await presentationReady(db), quiet=await classroomQuiet(db,cls.id)
  const scope=[cls.id]
  const [[weekly],cfu,rewards,achievements,[pending],[season]]=await Promise.all([
    db.query(`select coalesce(sum(x.delta),0)::int as xp,count(*)::int as events from xp_events x join students s on s.user_id=x.student_id where s.classroom_id=$1 and x.category<>'seed' and x.created_at >= date_trunc('week',now() at time zone 'America/Indiana/Indianapolis') at time zone 'America/Indiana/Indianapolis'`,scope),
    db.query(`select id,status from live_questions where classroom_id=$1 and status='open' and (expires_at is null or expires_at>now())`,scope),
    db.query(`select b.id,b.source,b.granted_at,s.real_name from loot_boxes b join students s on s.user_id=b.student_id where s.classroom_id=$1 order by b.granted_at desc limit 5`,scope),
    db.query(`select a.achievement_id,a.earned_at,s.real_name,c.name from achievements_earned a join students s on s.user_id=a.student_id join content c on c.id=a.achievement_id where s.classroom_id=$1 order by a.earned_at desc limit 5`,scope),
    db.query(`select count(*)::int as n from objectives o join seasons z on z.id=o.season_id and z.status='active' cross join students s join app_users u on u.id=s.user_id and u.active where s.classroom_id=$1 and o.grade=$2 and not o.optional and not exists(select 1 from objective_progress p where p.objective_id=o.id and p.student_id=s.user_id)`,[cls.id,cls.campaign_grade]),
    db.query(`select id from seasons where status='active'`),
  ])
  const ready=await calendarReady(db)
  const [cal]=ready&&season?await db.query<{config:Calendar}>('select config from season_calendars where season_id=$1 and grade=$2',[season.id,cls.campaign_grade]):[]
  const state=cal?calendarState(cal.config,new Date()):null
  // Sprint 18: today's paced lesson and its classroom location, when the curriculum engine is installed.
  const paced=await curriculumReady(db)?await db.query(`select e.label,e.status,e.published_at,i.content->>'location' as location from pacing_entries e left join curriculum_items i on i.id=e.item_id where e.classroom_id=$1 and e.planned_date=$2 and e.status<>'skipped' order by e.position`,[cls.id,schoolDate(new Date())]):[]
  const href=(path:string)=>path+(path.includes('?')?'&':'?')+'c='+cls.id
  const actions=[['Live Bell Work & recap','/teacher/bell-work'],['Today’s lesson','/teacher/pacing'],['Lesson Library','/teacher/lessons'],['Lesson projector','/display/lesson'],['Seating workspace','/teacher/seating'],['Start CFU','/teacher/cfu'],['Project assistance','/teacher/seating?mode=help'],['Verify objectives','/teacher/objectives'],['Import weekly XP','/teacher/xp-import'],['Broadcast Room','/teacher/broadcast'],['Projector controls','/display'],['Automation Center','/teacher/season-control']]
  return <div className="command-center stack">
    <header className="page-head"><div><div className="kicker">OASIS · CLASSROOM OPERATIONS</div><h1>Command Center</h1><p className="muted">{cls.name} · Grade {cls.campaign_grade} · Period {cls.period}</p></div><Link className="btn primary" href={href('/teacher/seating')}>Open seating workspace</Link></header>
    {paced.length>0&&<section className="panel" aria-label="Today’s paced lesson"><h2>Today’s lesson</h2>{paced.map((p,i)=><p key={i}><strong>{p.label}</strong>{p.location&&<span className="lesson-location" style={{marginLeft:12,fontSize:'1.1rem'}}>📍 {p.location}</span>} <span className="muted">· {p.published_at?'published':p.status}</span></p>)}<Link href={href('/teacher/pacing')}>Open class pacing</Link></section>}
    <div className="command-metrics">
      <section className="panel"><h2>Instruction</h2><strong>{state?.week?`Week ${state.week} · ${WORLDS[state.world-1].name}`:'Calendar not configured'}</strong><p>Upcoming encounter: {state&&!state.finished?`Week ${[3,6,9].find(w=>w>=state.week)??9}`:'View Season Control'}</p></section>
      <section className="panel"><h2>Live classroom</h2><strong>{cls.student_count} active students</strong><p>{cfu.length?`${cfu.length} active CFU question(s)`:'No active CFU'}</p><Link href={href('/teacher/cfu')}>Open CFU controls</Link></section>
      <section className="panel"><h2>This week’s XP</h2><strong>{Number(weekly.xp).toLocaleString()} net XP</strong><p>{weekly.events} ledger entries · since Monday ET</p></section>
      <section className="panel"><h2>Automation</h2><strong>{!ready?'Migration 005 required':!cal?'Available · not configured':cal.config.paused?'Paused':'Enabled · teacher-triggered'}</strong><p>External scheduler: execution unverified</p><Link href={href('/teacher/season-control')}>Review automation</Link></section>
    </div>
    <section className="panel"><h2>Classroom quiet mode</h2>{quietReady?<form action={quietAction}><input type="hidden" name="classroom" value={cls.id}/><input type="hidden" name="quiet" value={String(!quiet)}/><button className="btn" aria-pressed={quiet}>{quiet?'End quiet mode':'Enable quiet mode'}</button><span> Rewards continue; narration, sound and celebrations are suppressed.</span></form>:<p>Unavailable · migration 006 requires approval.</p>}</section>
    <nav className="command-actions" aria-label="Quick classroom actions">{actions.map(([label,path])=><Link className="btn ghost" key={path} href={href(path)}>{label}</Link>)}</nav>
    <div className="command-columns"><section className="panel"><h2>Academic review</h2><strong>{pending.n} required student-objective records unverified</strong><p className="muted">Includes missing records; this is a review queue, not a claim that students submitted work. Excused records are excluded.</p><Link href={href('/teacher/objectives')}>Review and verify</Link></section>
    <section className="panel"><h2>Recent loot distribution</h2>{rewards.length?<ul className="command-list">{rewards.map(r=><li key={r.id}><strong>{r.real_name}</strong><span>{r.source}</span></li>)}</ul>:<p>No loot distributed in this classroom.</p>}<Link href={href('/teacher/rewards')}>Reward controls</Link></section>
    <section className="panel"><h2>Recently earned achievements</h2>{achievements.length?<ul className="command-list">{achievements.map(a=><li key={a.achievement_id+a.real_name}><strong>{a.real_name}</strong><span>{a.name}</span></li>)}</ul>:<p>No achievements earned yet.</p>}</section></div>
    <details><summary>Roster, bulk XP, keycards and recent activity</summary><ClassroomDeck searchParams={Promise.resolve({c:cls.id})} view="Command Deck"/></details>
  </div>
}
