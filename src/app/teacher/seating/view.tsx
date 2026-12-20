import { campaignProjects, helpRoster } from '@/lib/game/help'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor, SEAT_LAYOUT } from '@/lib/teacher-data'
import { Seating, type SeatInfo } from './seating'
import { bellReady } from '@/lib/bell-work/server'
import { attendanceReady } from '@/lib/bell-work/attendance'
import { schoolDate } from '@/lib/season/calendar'
import { BellCountdown } from '@/components/bell-countdown'
import { AutoRefresh } from '@/app/display/refresh'
import './room.css'

export async function SeatingView({searchParams, embedded = false, live = false}:{searchParams:Promise<{ c?: string; mode?: string; p?: string }>; embedded?: boolean; live?:boolean}) {
 const user=await requireStaff(), {c,mode,p}=await searchParams, db=await getDb()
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
 const [rows,helps]=await Promise.all([
  session?db.query(`select r.student_id,r.disposition,r.exception_note,r.technical_problem,r.deadline,r.closes_at,a.status,a.response,a.submitted_at,a.revised_at,a.revision ${att?',at.status as attendance,at.note as attendance_note,ci.reason as checkin':''} from bell_roster r left join bell_responses a on a.session_id=r.session_id and a.student_id=r.student_id ${att?'left join bell_attendance at on at.session_id=r.session_id and at.student_id=r.student_id left join bell_checkins ci on ci.session_id=r.session_id and ci.student_id=r.student_id':''} where r.session_id=$1`,[session.id]):[],
  project?helpRoster(db,cls.id,project.id):[]
 ])
 const info:Record<string,SeatInfo>={}
 for(const r of roster)info[String(r.user_id)]={bell:null,attendance:null,help:null}
 for(const r of rows)if(info[r.student_id])info[r.student_id]={...info[r.student_id],bell:r.disposition!=='required'?r.disposition:(r.status??'not yet submitted'),disposition:r.disposition,exceptionNote:r.exception_note??'',responseStatus:r.status??null,response:r.response??null,submittedAt:r.submitted_at?new Date(r.submitted_at).toISOString():null,revisedAt:r.revised_at?new Date(r.revised_at).toISOString():null,revision:r.revision??null,deadline:new Date(r.deadline).toISOString(),closesAt:new Date(r.closes_at).toISOString(),checkin:att?(r.checkin??null):null,technical:Boolean(r.technical_problem),attendance:att?(r.attendance??'unconfirmed'):null,attendanceNote:att?(r.attendance_note??''):''}
 for(const h of helps)if(info[h.id])info[h.id]={...info[h.id],help:{counted:h.counted,freeLeft:h.freeLeft,deduction:h.deduction,overridden:h.overridden,lastId:h.lastId,exemptAll:h.exemptAll}}
 return <div className="stack">
 {!embedded&&<div className="page-head"><div><div className="kicker">Private teacher controls</div><h1>Seating Chart</h1></div></div>}
 {live&&<><AutoRefresh seconds={15}/><section className="panel stack"><h2>Today’s Bell Work</h2>{session?<><p>{session.snapshot?.body?.bellWork??'See today’s lesson.'}</p><BellCountdown deadline={new Date(session.deadline).toISOString()} opensAt={new Date(session.opens_at).toISOString()} closesAt={new Date(session.closes_at).toISOString()} serverNow={new Date().toISOString()}/><p className="small muted">On time: {rows.filter(r=>r.status==='on time').length} · Late: {rows.filter(r=>r.status==='late').length} · Missing: {rows.filter(r=>r.disposition==='required'&&!r.status).length} · Excused: {rows.filter(r=>r.disposition==='excused').length} · Absent: {rows.filter(r=>r.attendance==='absent').length} · Check-ins: {rows.filter(r=>r.checkin).length} · Technical: {rows.filter(r=>r.technical_problem).length} · Unconfirmed: {rows.filter(r=>!r.attendance||r.attendance==='unconfirmed').length}</p></>:<p>{cls.campaign_grade==='6th'?'Sixth grade has no Bell Work.':'No Bell Work session is scheduled for this period.'}</p>}</section></>}
 <Seating key={cls.id} classroomId={cls.id} className={String(cls.name)} roster={roster as never} cells={cells} version={chart?.version??0} layout={SEAT_LAYOUT} quick={cfg.quickXp} maxCustom={cfg.maxCustomXp} reasons={cfg.xpReasons} info={info} sessionId={session?.id??null} project={project?{id:project.id,title:project.title}:null} projects={projects.map(p=>({id:p.id,title:p.title}))} freeHelps={cfg.freeHelps} initialMode={mode==='help'?'help':mode==='attendance'?'attendance':'xp'} live={live}/>
 </div>
}
