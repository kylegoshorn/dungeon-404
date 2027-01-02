import { campaignProjects, helpRoster } from '@/lib/game/help'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { staffClassrooms, pickClass, rosterFor, SEAT_LAYOUT } from '@/lib/teacher-data'
import { Seating, type SeatInfo } from './seating'
import { bellReady } from '@/lib/bell-work/server'
import { attendanceReady } from '@/lib/bell-work/attendance'
import { schoolDate } from '@/lib/season/calendar'
import './room.css'

export async function SeatingView({searchParams, embedded = false}:{searchParams:Promise<{ c?: string; mode?: string; p?: string }>; embedded?: boolean}) {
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
 const session=bell?(await db.query<{id:string}>('select id from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,schoolDate(new Date())]))[0]??null:null
 const [rows,helps]=await Promise.all([
  session?db.query(`select r.student_id,r.disposition,r.exception_note,r.technical_problem,a.status ${att?',at.status as attendance,at.note as attendance_note,ci.reason as checkin':''} from bell_roster r left join bell_responses a on a.session_id=r.session_id and a.student_id=r.student_id ${att?'left join bell_attendance at on at.session_id=r.session_id and at.student_id=r.student_id left join bell_checkins ci on ci.session_id=r.session_id and ci.student_id=r.student_id':''} where r.session_id=$1`,[session.id]):[],
  project?helpRoster(db,cls.id,project.id):[]
 ])
 const info:Record<string,SeatInfo>={}
 for(const r of roster)info[String(r.user_id)]={bell:null,attendance:null,help:null}
 for(const r of rows)if(info[r.student_id])info[r.student_id]={...info[r.student_id],bell:r.disposition!=='required'?r.disposition:(r.status??'not yet submitted'),disposition:r.disposition,exceptionNote:r.exception_note??'',responseStatus:r.status??null,checkin:att?(r.checkin??null):null,technical:Boolean(r.technical_problem),attendance:att?(r.attendance??'unconfirmed'):null,attendanceNote:att?(r.attendance_note??''):''}
 for(const h of helps)if(info[h.id])info[h.id]={...info[h.id],help:{counted:h.counted,freeLeft:h.freeLeft,deduction:h.deduction,overridden:h.overridden,lastId:h.lastId,exemptAll:h.exemptAll}}
 return <div className="stack">
 {!embedded&&<div className="page-head"><div><div className="kicker">Private teacher controls</div><h1>Seating Chart</h1></div></div>}
 <Seating key={cls.id} classroomId={cls.id} className={String(cls.name)} roster={roster as never} cells={cells} version={chart?.version??0} layout={SEAT_LAYOUT} quick={cfg.quickXp} maxCustom={cfg.maxCustomXp} reasons={cfg.xpReasons} info={info} sessionId={session?.id??null} project={project?{id:project.id,title:project.title}:null} projects={projects.map(p=>({id:p.id,title:p.title}))} freeHelps={cfg.freeHelps} initialMode={mode==='help'?'help':mode==='attendance'?'attendance':'xp'}/>
 </div>
}
