import {AttendanceWorkspace} from './attendance-client'
import {punctualitySql} from '@/lib/bell-work/punctuality'
import {attendanceReady} from '@/lib/bell-work/attendance'
import {SEAT_LAYOUT} from '@/lib/access'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms,pickClass} from '@/lib/teacher-data'
import {bellReady} from '@/lib/bell-work/server'
import {schoolDate,defaultSchedule} from '@/lib/bell-work/schedule'
import {validDate} from '@/lib/season/calendar'
import {AutoRefresh} from '@/app/display/refresh'
import {BellCountdown} from '@/components/bell-countdown'
import {BellControls} from './client'
import {EnrollmentReview} from './enrollment-review'
import {enrollmentReview} from '@/lib/bell-work/enrollment-review'
export async function BellWorkView({searchParams, embedded = false}:{searchParams:Promise<{c?:string;day?:string}>; embedded?: boolean}){
 const user=await requireStaff(),db=await getDb(),params=await searchParams,cls=await pickClass(await staffClassrooms(db,user),params.c)
 if(!cls)return <p>No authorized classroom.</p>
 if(!await bellReady(db))return <div className="stack"><h1>Live Bell Work</h1><p className="notice warn">Unavailable · migration 008_bell_work.sql requires approval.</p></div>
 const day=params.day&&validDate(params.day)?params.day:schoolDate(new Date())
 const [[session],[schedule]]=await Promise.all([db.query('select * from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,day]),db.query('select config from classroom_schedules where classroom_id=$1',[cls.id])])
 const hasAttendance=await attendanceReady(db)
 const [chart]=await db.query('select cells from seating_charts where classroom_id=$1',[cls.id])
 const rows=session?await db.query(`select r.*,s.real_name,a.original_response,a.response,a.submitted_at,a.revised_at,${punctualitySql()} as status,a.revision,(select jsonb_agg(jsonb_build_object('revision',v.revision,'submitted_at',v.submitted_at,'response',v.response,'status',v.status) order by v.revision) from bell_response_revisions v where v.response_id=a.id) as revisions ${hasAttendance?",at.status as attendance_status,at.note as attendance_note,ci.reason as checkin_reason":''} from bell_roster r join students s on s.user_id=r.student_id left join bell_responses a on a.session_id=r.session_id and a.student_id=r.student_id ${hasAttendance?'left join bell_attendance at on at.session_id=r.session_id and at.student_id=r.student_id left join bell_checkins ci on ci.session_id=r.session_id and ci.student_id=r.student_id':''} where r.session_id=$1 order by s.real_name`,[session.id]):[]
 const review=session?await enrollmentReview(db,user,session.id):null
 const submitted=rows.filter(r=>r.status).length
 return <div className="stack"><AutoRefresh seconds={15}/>{!embedded&&<header><div className="kicker">{cls.name} · private classroom workspace</div><h1>Live Bell Work</h1></header>}<form className="row"><input type="hidden" name="c" value={cls.id}/><label>Instructional date <input type="date" name="day" defaultValue={day}/></label><button className="btn">View date</button></form><BellControls key={cls.id} classroomId={cls.id} day={day} config={schedule?.config??defaultSchedule(cls.campaign_grade,cls.period)} exists={Boolean(session)}/>{session?<><section className="panel"><h2>{session.snapshot.title}</h2><p>{session.snapshot.body.bellWork}</p><BellCountdown deadline={String(session.deadline)} serverNow={new Date().toISOString()}/><p>{rows.length} enrolled · {submitted} submitted · {rows.length-submitted} awaiting · {rows.filter(r=>r.status==='late').length} late</p></section>{review&&<EnrollmentReview sessionId={session.id} joined={review.joined} departed={review.departed}/>}{hasAttendance?<AttendanceWorkspace session={JSON.parse(JSON.stringify(session))} rows={JSON.parse(JSON.stringify(rows))} cells={chart?.cells??Array(32).fill(null)} seats={SEAT_LAYOUT.seats}/>:<div style={{overflowX:'auto'}}><table><thead><tr><th>Student</th><th>Submission status</th><th>First submitted</th><th>Deadline</th><th>Response</th></tr></thead><tbody>{rows.map(r=><tr key={r.student_id}><td>{r.real_name}</td><td>{r.disposition!=='required'?r.disposition:r.status??(new Date()>new Date(r.closes_at)?'missing':'not yet submitted')}</td><td>{r.submitted_at?new Date(r.submitted_at).toLocaleTimeString('en-US',{timeZone:'America/Indiana/Indianapolis'}):'—'}</td><td>{new Date(r.deadline).toLocaleTimeString('en-US',{timeZone:'America/Indiana/Indianapolis'})}</td><td style={{whiteSpace:'pre-wrap',maxWidth:450}}>{r.response??'No response'}</td></tr>)}</tbody></table></div>}</>:<p className="notice">No session prepared for this classroom and date. Publish your lesson, check the schedule, then prepare Bell Work.</p>}</div>
}
