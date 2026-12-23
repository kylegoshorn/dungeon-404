import {attendanceReady} from '@/lib/bell-work/attendance'
import {getSessionUser} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {bellReady} from '@/lib/bell-work/server'
import {schoolDate} from '@/lib/bell-work/schedule'
import {punctualitySql,revisionPunctualitySql} from '@/lib/bell-work/punctuality'
import {joinOpenBellWork} from '@/lib/bell-work/roster'
export const dynamic='force-dynamic'
export async function GET(){
 const user=await getSessionUser();if(user?.role!=='student')return Response.json({error:'Not authorized'},{status:401})
 const db=await getDb();if(!await bellReady(db))return Response.json({unavailable:true},{headers:{'Cache-Control':'no-store'}})
 const hasAttendance=await attendanceReady(db)
 // A student who joined before this was automatic may still lack a roster row for open work: add only their own.
 const [unjoined]=await db.query('select 1 from bell_sessions s join students st on st.classroom_id=s.classroom_id where st.user_id=$1 and s.closes_at>=clock_timestamp() and not exists(select 1 from bell_roster r where r.session_id=s.id and r.student_id=st.user_id) limit 1',[user.id])
 if(unjoined)await db.tx(q=>joinOpenBellWork(q,user.id,null))
 const rows=await db.query(`select s.id,s.instructional_date::text,s.snapshot,s.opens_at,r.deadline,r.closes_at,r.disposition,a.response,a.revision,${punctualitySql()} as status,${revisionPunctualitySql()} as revision_status,a.revised_at,a.submitted_at ${hasAttendance?",ci.reason as checkin_reason,at.status as attendance_status,r.technical_problem,r.makeup_id":''} from bell_sessions s join bell_roster r on r.session_id=s.id and r.student_id=$1 join students st on st.user_id=r.student_id and st.classroom_id=r.classroom_id join app_users u on u.id=st.user_id and u.active left join bell_responses a on a.session_id=s.id and a.student_id=r.student_id ${hasAttendance?'left join bell_attendance at on at.session_id=r.session_id and at.student_id=r.student_id left join bell_checkins ci on ci.session_id=r.session_id and ci.student_id=r.student_id':''} where (s.instructional_date=$2 ${hasAttendance?"or exists(select 1 from bell_makeups m where m.id=r.makeup_id and m.opens_at<=now() and m.closes_at>=now())":''}) and s.classroom_id=st.classroom_id order by s.instructional_date desc`,[user.id,schoolDate(new Date())])
 const now=new Date()
 const sessions=rows.map(r=>({id:r.id,date:r.instructional_date,question:r.snapshot.body.bellWork,title:r.snapshot.title,optional:r.snapshot.body.openingMode==='written-optional'&&r.disposition==='not required',location:typeof r.snapshot.body.location==='string'?r.snapshot.body.location:'',opensAt:r.opens_at,deadline:r.deadline,closesAt:r.closes_at,disposition:r.disposition,technicalProblem:!!r.technical_problem,response:r.response??'',revision:r.revision??0,status:r.status??'not yet submitted',submittedAt:r.submitted_at,revisedAt:r.revised_at??null,revisionStatus:r.revision_status??null,checkinReason:r.checkin_reason??null,needsCheckin:hasAttendance&&!r.response&&r.disposition==='required'&&new Date(r.deadline)<now&&new Date(r.closes_at)>=now&&!r.checkin_reason&&!r.technical_problem&&(!r.attendance_status||r.attendance_status==='unconfirmed')}))
 return Response.json({studentId:user.id,now:now.toISOString(),sessions,session:sessions[0]??null},{headers:{'Cache-Control':'no-store'}})
}
