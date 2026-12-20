import Link from 'next/link'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms} from '@/lib/access'
import {schoolDate} from '@/lib/season/calendar'
import {bellReady} from '@/lib/bell-work/server'
import {attendanceReady} from '@/lib/bell-work/attendance'
import {classSecurity,securityReady} from '@/lib/security/accounts'
import {classGate} from '../gate'

export const dynamic='force-dynamic'
export const metadata={title:'Attention'}
export default async function Attention({searchParams}:{searchParams:Promise<{c?:string;grade?:string}>}){
 const sp=await searchParams,gate=await classGate('Attention',sp,id=>`/teacher/attention?c=${id}`)
 if(gate.el)return gate.el
 const user=await requireStaff(),db=await getDb(),classes=await staffClassrooms(db,user),cls=classes.find(c=>c.id===gate.id)
 if(!cls)return <p className="notice">No authorized classroom.</p>
 const day=schoolDate(new Date()),[bell,att,security,[chart]]=await Promise.all([bellReady(db),attendanceReady(db),securityReady(db),db.query<{cells:(string|null)[]}>('select cells from seating_charts where classroom_id=$1',[cls.id])])
 const [session]=bell?await db.query('select id,deadline from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,day]):[]
 const [sixthTable]=cls.campaign_grade==='6th'?await db.query("select to_regclass('public.classroom_non_bell_attendance') is not null as ok"):[]
 const rows=await db.query(`select s.user_id,s.real_name ${session?`,r.disposition,r.deadline,r.closes_at,r.exception_note,r.technical_problem,b.status as response_status ${att?',a.status as attendance,ci.reason as checkin':",null::text as attendance,null::text as checkin"}`:sixthTable?.ok?`,a.status as attendance`:`,null::text as attendance`} from students s join app_users u on u.id=s.user_id and u.active ${session?`join bell_roster r on r.student_id=s.user_id and r.session_id=$2 left join bell_responses b on b.session_id=r.session_id and b.student_id=r.student_id ${att?'left join bell_attendance a on a.session_id=r.session_id and a.student_id=r.student_id left join bell_checkins ci on ci.session_id=r.session_id and ci.student_id=r.student_id':''}`:sixthTable?.ok?'left join classroom_non_bell_attendance a on a.student_id=s.user_id and a.classroom_id=s.classroom_id and a.instructional_date=$2':''} where s.classroom_id=$1 order by s.real_name`,session?[cls.id,session.id]:sixthTable?.ok?[cls.id,day]:[cls.id])
 const securityRows=security?await classSecurity(db,user,cls.id):[],now=Date.now()
 const categories=[
  {name:'Missing Bell Work',rows:rows.filter(r=>session&&r.disposition==='required'&&!r.response_status&&r.closes_at&&now>new Date(r.closes_at).getTime())},
  {name:'Unresolved check-ins',rows:rows.filter(r=>r.checkin&&!r.response_status&&(!r.attendance||r.attendance==='unconfirmed')&&!r.technical_problem)},
  {name:'Technical problems',rows:rows.filter(r=>r.technical_problem)},
  {name:'Attendance unconfirmed',rows:rows.filter(r=>(session||sixthTable?.ok)&&(!r.attendance||r.attendance==='unconfirmed'))},
  {name:'Late arrivals',rows:rows.filter(r=>r.attendance==='late arrival')},
  {name:'Timing exceptions',rows:rows.filter(r=>session&&r.deadline&&new Date(r.deadline).getTime()!==new Date(session.deadline).getTime())},
  {name:'Students requesting help',rows:rows.filter(r=>r.checkin==='need help'&&!r.response_status)},
  {name:'Sign-in lockouts',rows:rows.filter(r=>securityRows.some(s=>s.id===r.user_id&&s.locked))},
 ]
 return <div className="stack"><header className="page-head"><div><div className="kicker">Private classroom follow-up</div><h1>Attention</h1><p>{cls.name} · {day} · Missing work never marks a student absent.</p></div></header><div className="row wrap"><Link className="btn primary" href={'/teacher/teach-live?c='+cls.id}>Teach Live</Link><Link className="btn ghost" href={'/teacher/security?c='+cls.id}>Sign-in recovery</Link></div><div className="grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))'}}>{categories.map(category=><section className="panel stack" key={category.name}><h2>{category.name} · {category.rows.length}</h2>{category.rows.length?category.rows.map(r=><Link className="btn ghost" key={r.user_id} href={chart?.cells?.includes(r.user_id)?`/teacher/teach-live?c=${cls.id}&student=${r.user_id}`:`/teacher/student/${r.user_id}?c=${cls.id}`}>{r.real_name}{r.checkin?' · '+r.checkin:''}</Link>):<p className="muted">Nothing to review.</p>}</section>)}</div></div>
}
