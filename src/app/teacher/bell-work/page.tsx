import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms,pickClass} from '@/lib/teacher-data'
import {bellReady} from '@/lib/bell-work/server'
import {schoolDate,defaultSchedule} from '@/lib/bell-work/schedule'
import {validDate} from '@/lib/season/calendar'
import {AutoRefresh} from '@/app/display/refresh'
import {BellCountdown} from '@/components/bell-countdown'
import {BellControls} from './client'
export default async function Page({searchParams}:{searchParams:Promise<{c?:string;day?:string}>}){
 const user=await requireStaff(),db=await getDb(),params=await searchParams,cls=await pickClass(await staffClassrooms(db,user),params.c)
 if(!cls)return <p>No authorized classroom.</p>
 if(!await bellReady(db))return <div className="stack"><h1>Live Bell Work</h1><p className="notice warn">Unavailable · migration 008_bell_work.sql requires approval.</p></div>
 const day=params.day&&validDate(params.day)?params.day:schoolDate(new Date())
 const [[session],[schedule]]=await Promise.all([db.query('select * from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,day]),db.query('select config from classroom_schedules where classroom_id=$1',[cls.id])])
 const rows=session?await db.query(`select r.*,s.real_name,a.response,a.submitted_at,a.revised_at,a.status,a.revision from bell_roster r join students s on s.user_id=r.student_id left join bell_responses a on a.session_id=r.session_id and a.student_id=r.student_id where r.session_id=$1 order by s.real_name`,[session.id]):[]
 const submitted=rows.filter(r=>r.status).length
 return <div className="stack"><AutoRefresh seconds={5}/><header><div className="kicker">{cls.name} · private classroom workspace</div><h1>Live Bell Work</h1></header><form className="row"><input type="hidden" name="c" value={cls.id}/><label>Instructional date <input type="date" name="day" defaultValue={day}/></label><button className="btn">View date</button></form><BellControls key={cls.id} classroomId={cls.id} day={day} config={schedule?.config??defaultSchedule(cls.campaign_grade,cls.period)} exists={Boolean(session)}/>{session?<><section className="panel"><h2>{session.snapshot.title}</h2><p>{session.snapshot.body.bellWork}</p><BellCountdown deadline={String(session.deadline)} serverNow={new Date().toISOString()}/><p>{rows.length} enrolled · {submitted} submitted · {rows.length-submitted} awaiting · {rows.filter(r=>r.status==='late').length} late</p></section><div style={{overflowX:'auto'}}><table><thead><tr><th>Student</th><th>Submission status</th><th>First submitted</th><th>Deadline</th><th>Response</th></tr></thead><tbody>{rows.map(r=><tr key={r.student_id}><td>{r.real_name}</td><td>{r.disposition!=='required'?r.disposition:r.status??(new Date()>new Date(r.closes_at)?'missing':'not yet submitted')}</td><td>{r.submitted_at?new Date(r.submitted_at).toLocaleTimeString('en-US',{timeZone:'America/Indiana/Indianapolis'}):'—'}</td><td>{new Date(r.deadline).toLocaleTimeString('en-US',{timeZone:'America/Indiana/Indianapolis'})}</td><td style={{whiteSpace:'pre-wrap',maxWidth:450}}>{r.response??'No response'}</td></tr>)}</tbody></table></div></>:<p className="notice">No session prepared for this classroom and date. Publish your lesson, check the schedule, then prepare Bell Work.</p>}</div>
}
