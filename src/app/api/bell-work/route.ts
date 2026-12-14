import {getSessionUser} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {bellReady} from '@/lib/bell-work/server'
import {schoolDate} from '@/lib/bell-work/schedule'
export const dynamic='force-dynamic'
export async function GET(){
 const user=await getSessionUser();if(user?.role!=='student')return Response.json({error:'Not authorized'},{status:401})
 const db=await getDb();if(!await bellReady(db))return Response.json({unavailable:true},{headers:{'Cache-Control':'no-store'}})
 const [r]=await db.query(`select s.id,s.snapshot,s.opens_at,r.deadline,r.closes_at,r.disposition,a.response,a.revision,a.status,a.submitted_at from bell_sessions s join bell_roster r on r.session_id=s.id and r.student_id=$1 join students st on st.user_id=r.student_id and st.classroom_id=r.classroom_id join app_users u on u.id=st.user_id and u.active left join bell_responses a on a.session_id=s.id and a.student_id=r.student_id where s.instructional_date=$2 and s.classroom_id=st.classroom_id`,[user.id,schoolDate(new Date())])
 return Response.json({now:new Date().toISOString(),session:r?{id:r.id,question:r.snapshot.body.bellWork,title:r.snapshot.title,opensAt:r.opens_at,deadline:r.deadline,closesAt:r.closes_at,disposition:r.disposition,response:r.response??'',revision:r.revision??0,status:r.status??'not yet submitted',submittedAt:r.submitted_at}:null},{headers:{'Cache-Control':'no-store'}})
}
