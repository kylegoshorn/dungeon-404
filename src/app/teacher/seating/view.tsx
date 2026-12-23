import { campaignProjects, helpRoster } from '@/lib/game/help'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor, SEAT_LAYOUT } from '@/lib/teacher-data'
import { Seating, type SeatInfo } from './seating'
import { bellReady } from '@/lib/bell-work/server'
import { attendanceReady } from '@/lib/bell-work/attendance'
import { schoolDate } from '@/lib/season/calendar'
import { punctualitySql, revisionPunctualitySql } from '@/lib/bell-work/punctuality'
import { BellCountdown } from '@/components/bell-countdown'
import { AutoRefresh } from '@/app/display/refresh'
import {classSecurity,securityReady} from '@/lib/security/accounts'
import Link from 'next/link'
import './room.css'

export async function SeatingView({searchParams, embedded = false, live = false, picker = null}:{searchParams:Promise<{ c?: string; mode?: string; p?: string; student?: string }>; embedded?: boolean; live?:boolean; picker?:React.ReactNode}) {
 const user=await requireStaff(), {c,mode,p,student}=await searchParams, db=await getDb()
 const cls=await pickClass(await staffClassrooms(db,user),c)
 if(!cls)return <p>No authorized classrooms.</p>
 const [cfg,roster,[chart],bell,att,projects]=await Promise.all([
  getConfig(db),rosterFor(db,cls.id),db.query<{cells:(string|null)[];version:number}>('select cells, version from seating_charts where classroom_id=$1',[cls.id]),
  bellReady(db),attendanceReady(db),campaignProjects(db,cls.campaign_grade)
 ])
 const size=SEAT_LAYOUT.rows*SEAT_LAYOUT.cols,valid=new Set(roster.map(r=>String(r.user_id)))
 const cells=chart?.cells?.length===size?chart.cells.map((x,i)=>x&&valid.has(x)&&SEAT_LAYOUT.seats.includes(i)?x:null):Array(size).fill(null)
 const project=projects.find(row=>row.id===p)??projects[0]??null
 const session=bell?(await db.query<{id:string;snapshot:{body?:{bellWork?:string}};opens_at:Date;deadline:Date;closes_at:Date}>('select id,snapshot,opens_at,deadline,closes_at from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,schoolDate(new Date())]))[0]??null:null
 const [nonBellTable]=cls.campaign_grade==='6th'?await db.query("select to_regclass('public.classroom_non_bell_attendance') is not null as ok"):[]
 const noBellAttendance=Boolean(nonBellTable?.ok&&!session)
 const [rows,helps,xpActivity,noBellRows]=await Promise.all([
  session?db.query(`select r.student_id,r.disposition,r.exception_note,r.technical_problem,r.deadline,r.closes_at,${punctualitySql()} as status,a.response,a.submitted_at,a.revised_at,a.revision,${revisionPunctualitySql()} as revision_status ${att?',at.status as attendance,at.note as attendance_note,ci.reason as checkin':''} from bell_roster r left join bell_responses a on a.session_id=r.session_id and a.student_id=r.student_id ${att?'left join bell_attendance at on at.session_id=r.session_id and at.student_id=r.student_id left join bell_checkins ci on ci.session_id=r.session_id and ci.student_id=r.student_id':''} where r.session_id=$1`,[session.id]):[],
  project?helpRoster(db,cls.id,project.id):[],
  live?db.query(`select x.student_id,x.delta,x.reason,x.created_at from xp_events x join students s on s.user_id=x.student_id where s.classroom_id=$1 and x.created_at >= date_trunc('day',now() at time zone 'America/Indiana/Indianapolis') at time zone 'America/Indiana/Indianapolis' order by x.created_at desc limit 30`,[cls.id]):[],
  noBellAttendance?db.query('select student_id,status,note,updated_at::text as version from classroom_non_bell_attendance where classroom_id=$1 and instructional_date=$2',[cls.id,schoolDate(new Date())]):[]
 ])
 const sixth=cls.campaign_grade==='6th'
 // Teach Live (7th/8th): check-ins, technical problems and assistance requests in one place (replaces the Attention workspace).
 const lockouts=live&&!sixth&&await securityReady(db)?(await classSecurity(db,user,cls.id)).filter(s=>s.locked).map(s=>String(s.id)):[]
 const nowMs=Date.now(),nameOf=(id:string)=>String(roster.find(s=>s.user_id===id)?.real_name??'Student')
 const attention=live&&!sixth?[
  {name:'Asking for help',ids:rows.filter(r=>r.checkin==='need help'&&!r.status).map(r=>r.student_id)},
  {name:'Unresolved check-ins',ids:rows.filter(r=>r.checkin&&r.checkin!=='need help'&&!r.status&&!r.technical_problem&&r.disposition==='required').map(r=>r.student_id)},
  {name:'Technical problems',ids:rows.filter(r=>r.technical_problem).map(r=>r.student_id)},
  {name:'Missing Bell Work',ids:rows.filter(r=>r.disposition==='required'&&!r.status&&nowMs>new Date(r.closes_at).getTime()).map(r=>r.student_id)},
  {name:'Sign-in lockouts',ids:lockouts},
 ]:[]
 const info:Record<string,SeatInfo>={}
 for(const r of roster)info[String(r.user_id)]={bell:null,attendance:null,help:null}
 if(noBellAttendance)for(const r of roster){const a=noBellRows.find(x=>x.student_id===r.user_id);info[String(r.user_id)]={...info[String(r.user_id)],attendance:a?.status??'unconfirmed',attendanceNote:a?.note??'',attendanceVersion:a?.version??null}}
 const now=Date.now()
 for(const r of rows)if(info[r.student_id])info[r.student_id]={...info[r.student_id],bell:r.disposition!=='required'?r.disposition:(r.status??(now>new Date(r.closes_at).getTime()?'missing':'not yet submitted')),disposition:r.disposition,exceptionNote:r.exception_note??'',responseStatus:r.status??null,response:r.response??null,submittedAt:r.submitted_at?new Date(r.submitted_at).toISOString():null,revisedAt:r.revised_at?new Date(r.revised_at).toISOString():null,revision:r.revision??null,revisionStatus:r.revision_status??null,deadline:new Date(r.deadline).toISOString(),closesAt:new Date(r.closes_at).toISOString(),checkin:att?(r.checkin??null):null,technical:Boolean(r.technical_problem),attendance:att?(r.attendance??'unconfirmed'):null,attendanceNote:att?(r.attendance_note??''):''}
 for(const h of helps)if(info[h.id])info[h.id]={...info[h.id],help:{counted:h.counted,freeLeft:h.freeLeft,deduction:h.deduction,overridden:h.overridden,lastId:h.lastId,exemptAll:h.exemptAll}}
 if(live)for(const r of roster)info[String(r.user_id)]={...info[String(r.user_id)],recentXp:xpActivity.filter(x=>x.student_id===r.user_id).slice(0,5).map(x=>({delta:Number(x.delta),reason:String(x.reason??'XP activity')}))}
 // Bell Work information appears in Bell Work mode only (Teach Live shows one kind of information at a time).
 const bellPanels=live&&!sixth?<>
  <section className="panel stack teach-attention" aria-label="Needs attention"><h2>Needs attention</h2><div className="row wrap">{attention.map(a=><div key={a.name} className="teach-attention-group"><strong>{a.name} · {a.ids.length}</strong>{a.ids.length?<div className="row wrap">{a.ids.map(id=><Link key={id} className="btn sm ghost" href={`/teacher/teach-live?c=${cls.id}&mode=bell&student=${id}`}>{nameOf(id)}</Link>)}</div>:<span className="small muted">None</span>}</div>)}</div><p className="small muted">Missing work never marks a student absent. Tap a name for private student tools.</p></section>
  <section className="panel stack"><h2>Today’s Bell Work</h2>{session?<><p>{session.snapshot?.body?.bellWork??'See today’s lesson.'}</p><BellCountdown deadline={new Date(session.deadline).toISOString()} opensAt={new Date(session.opens_at).toISOString()} closesAt={new Date(session.closes_at).toISOString()} serverNow={new Date().toISOString()}/><p className="small muted">On time: {rows.filter(r=>r.status==='on time').length} · Late: {rows.filter(r=>r.status==='late').length} · Awaiting: {rows.filter(r=>r.disposition==='required'&&!r.status&&now<=new Date(r.closes_at).getTime()).length} · Missing: {rows.filter(r=>r.disposition==='required'&&!r.status&&now>new Date(r.closes_at).getTime()).length} · Excused: {rows.filter(r=>r.disposition==='excused').length} · Absent: {rows.filter(r=>r.attendance==='absent').length} · Check-ins: {rows.filter(r=>r.checkin).length} · Unresolved check-ins: {rows.filter(r=>r.checkin&&!r.status&&(!r.attendance||r.attendance==='unconfirmed')&&!r.technical_problem).length} · Technical: {rows.filter(r=>r.technical_problem).length} · Unconfirmed: {rows.filter(r=>!r.attendance||r.attendance==='unconfirmed').length}</p></>:<p>{cls.campaign_grade==='6th'?'Sixth grade has no Bell Work.':'No Bell Work session is scheduled for this period.'}</p>}</section>
  <details className="panel"><summary>Classroom recap</summary><div className="stack"><p>{session?`${rows.filter(r=>r.disposition==='required'&&r.status).length} of ${rows.filter(r=>r.disposition==='required').length} required responses received.`:'No written Bell Work for this period.'}</p>{noBellRows.filter(r=>r.status==='absent'||r.status==='late arrival').map(r=><p key={r.student_id}><strong>{roster.find(s=>s.user_id===r.student_id)?.real_name??'Student'}</strong> · {r.status}</p>)}{rows.filter(r=>r.checkin||r.technical_problem||r.exception_note||r.attendance==='absent'||r.disposition==='excused').map(r=><p key={r.student_id}><strong>{roster.find(s=>s.user_id===r.student_id)?.real_name??'Student'}</strong> · {[r.attendance==='absent'?'confirmed absent':null,r.disposition==='excused'?'excused':null,r.checkin?`check-in${!r.status&&(!r.attendance||r.attendance==='unconfirmed')&&!r.technical_problem?' (unresolved)':''}: ${r.checkin}`:null,r.technical_problem?'technical issue':null,r.exception_note?`exception: ${r.exception_note}`:null].filter(Boolean).join(' · ')}</p>)}<h3>Recent XP</h3>{xpActivity.length?xpActivity.map((x,i)=><p key={i}>{roster.find(s=>s.user_id===x.student_id)?.real_name??'Student'} · {Number(x.delta)>0?'+':''}{x.delta} XP · {x.reason??'XP activity'}</p>):<p>No XP activity today.</p>}</div></details>
 </>:null
 return <div className="stack">
 {!embedded&&<div className="page-head"><div><div className="kicker">Private teacher controls</div><h1>Seating Chart</h1></div></div>}
 {live&&sixth&&<><AutoRefresh seconds={15}/><section className="panel stack" aria-label="Typing.com"><h2>Opening: Typing.com</h2><p className="typing-reminder">6th grade opens with <strong>Typing.com</strong>. There is no written Bell Work and no Bell Work XP; Typing.com grading stays outside Dungeon 404.</p></section></>}
 {live&&!sixth&&<AutoRefresh seconds={15}/>}
 <Seating key={cls.id} classroomId={cls.id} className={String(cls.name)} roster={roster as never} cells={cells} version={chart?.version??0} layout={SEAT_LAYOUT} quick={cfg.quickXp} maxCustom={cfg.maxCustomXp} reasons={cfg.xpReasons} info={info} sessionId={session?.id??null} nonBellDay={noBellAttendance?schoolDate(new Date()):null} project={project?{id:project.id,title:project.title}:null} projects={projects.map(p=>({id:p.id,title:p.title}))} freeHelps={cfg.freeHelps} focusStudent={student} initialMode={mode==='help'?'help':(mode==='excuse'||mode==='bell')&&!sixth?'excuse':mode==='attendance'&&!live?'attendance':'xp'} live={live} grade={String(cls.campaign_grade)} picker={picker} bellPanels={bellPanels} bellAlerts={new Set(attention.slice(0,3).flatMap(a=>a.ids)).size+lockouts.length}/>
 </div>
}
