import type {Queryable} from '../db.ts'
import type {SessionUser} from '../auth.ts'
import {assertClassroom} from '../access.ts'
import {staff} from '../classroom/lessons.ts'
import {audit} from '../game/engine.ts'
import {z} from 'zod'
export async function attendanceReady(q:Queryable){const [r]=await q.query("select to_regclass('public.bell_attendance') is not null as ok");return Boolean(r.ok)}
export async function sessionStaff(q:Queryable,user:SessionUser,id:string){staff(user);const [s]=await q.query('select * from bell_sessions where id=$1',[id]);if(!s)throw Error('Session unavailable');await assertClassroom(q,user,s.classroom_id);return s}
const input=z.object({sessionId:z.uuid(),ids:z.array(z.uuid()).min(1).max(200),kind:z.enum(['attendance','disposition','technical','timing','makeup']),value:z.string().max(40).default(''),note:z.string().trim().max(500).default(''),preserveNote:z.boolean().optional(),deadline:z.iso.datetime({offset:true}).optional(),closesAt:z.iso.datetime({offset:true}).optional(),expectedVersion:z.string().max(80).optional()})
export async function attendanceAction(q:Queryable,user:SessionUser,raw:unknown){
 const p=input.parse(raw);const s=await sessionStaff(q,user,p.sessionId);const ids=[...new Set(p.ids)].sort()
 if(p.expectedVersion&&(p.kind!=='attendance'||ids.length!==1))throw Error('Invalid attendance correction')
 const changes:{studentId:string;before:{status:string;note:string};version:string}[]=[]
 for(const id of ids){
 const [r]=await q.query('select * from bell_roster where session_id=$1 and student_id=$2 for update',[s.id,id]);if(!r)throw Error('Student is not in this session roster')
 const [before]=await q.query('select * from bell_attendance where session_id=$1 and student_id=$2',[s.id,id])
 if(p.kind==='attendance'){
 if(!['unconfirmed','present','absent','late arrival'].includes(p.value))throw Error('Invalid attendance status')
 if(p.expectedVersion){const [match]=await q.query('select updated_at=$3::timestamptz as matches from bell_attendance where session_id=$1 and student_id=$2',[s.id,id,p.expectedVersion]);if(!match?.matches)throw Error('Attendance changed in another tab. Refresh before correcting it.')}
 const [saved]=await q.query(`insert into bell_attendance(session_id,student_id,status,note,updated_by) values($1,$2,$3,$4,$5) on conflict(session_id,student_id) do update set status=excluded.status,note=excluded.note,updated_by=excluded.updated_by,updated_at=greatest(clock_timestamp(),bell_attendance.updated_at + interval '1 microsecond') returning updated_at::text as version`,[s.id,id,p.value,p.preserveNote?(before?.note??''):p.note,user.id])
 changes.push({studentId:id,before:{status:before?.status??'unconfirmed',note:before?.note??''},version:saved.version})
 }else if(p.kind==='disposition'){
 if(!['required','excused','not required'].includes(p.value))throw Error('Invalid requirement')
 await q.query('update bell_roster set disposition=$3,exception_note=$4 where session_id=$1 and student_id=$2',[s.id,id,p.value,p.note])
 }else if(p.kind==='technical')await q.query('update bell_roster set technical_problem=$3 where session_id=$1 and student_id=$2',[s.id,id,p.value==='true'])
 else {
 // Read again now that the student's row is held: a school-day change may just have moved the opening time.
 const [{opens_at}]=await q.query('select opens_at from bell_sessions where id=$1',[s.id])
 if(!p.note||!p.deadline||!p.closesAt||Date.parse(p.deadline)>Date.parse(p.closesAt)||Date.parse(p.deadline)<new Date(opens_at).getTime())throw Error('Enter an exception reason and valid deadline/end timestamps')
 if(p.kind==='makeup'){
 const [now]=await q.query('select clock_timestamp() as now');if(new Date(p.deadline)<=new Date(now.now))throw Error('Makeup deadline must be in the future')
 const [m]=await q.query('insert into bell_makeups(session_id,student_id,opens_at,deadline,closes_at,reason,created_by) values($1,$2,$3,$4,$5,$6,$7) returning id',[s.id,id,now.now,p.deadline,p.closesAt,p.note,user.id])
 await q.query("update bell_roster set deadline=$3,closes_at=$4,exception_note=$5,makeup_id=$6,disposition='required' where session_id=$1 and student_id=$2",[s.id,id,p.deadline,p.closesAt,p.note,m.id])
 }else await q.query('update bell_roster set deadline=$3,closes_at=$4,exception_note=$5 where session_id=$1 and student_id=$2',[s.id,id,p.deadline,p.closesAt,p.note])
 }
 await audit(q,user.id,'bell.'+p.kind,'bell-session',s.id,{studentId:id,before:p.kind==='attendance'?before??{status:'unconfirmed'}:r,change:p})
 }
 return {changes}
}
/** Undo a set together: any stale student aborts the enclosing transaction. */
export async function undoAttendanceAction(q:Queryable,user:SessionUser,raw:unknown){
 const p=z.object({sessionId:z.uuid(),changes:z.array(z.object({studentId:z.uuid(),before:z.object({status:z.enum(['unconfirmed','present','absent','late arrival']),note:z.string().max(500)}),version:z.string().max(80)})).min(1).max(200)}).parse(raw)
 const ids=p.changes.map(c=>c.studentId);if(new Set(ids).size!==ids.length)throw Error('Invalid attendance correction')
 for(const c of [...p.changes].sort((a,b)=>a.studentId.localeCompare(b.studentId)))await attendanceAction(q,user,{sessionId:p.sessionId,ids:[c.studentId],kind:'attendance',value:c.before.status,note:c.before.note,expectedVersion:c.version})
}
export async function checkIn(q:Queryable,user:SessionUser,sessionId:string,reason:string){
 if(user.role!=='student')throw Error('Student authorization required')
 if(!['still working','forgot to submit','just arrived','technical problem','need help'].includes(reason))throw Error('Invalid check-in reason')
 const [r]=await q.query(`select r.*,s.opens_at from bell_roster r join bell_sessions s on s.id=r.session_id join students st on st.user_id=r.student_id and st.classroom_id=r.classroom_id join app_users u on u.id=st.user_id and u.active where r.session_id=$1 and r.student_id=$2 for update of r`,[sessionId,user.id]);if(!r)throw Error('Session unavailable')
 const [{now}]=await q.query('select clock_timestamp() as now')
 if(new Date(now)<=new Date(r.deadline)||new Date(now)>new Date(r.closes_at)||r.disposition!=='required')throw Error('Check-in unavailable')
 const [submitted]=await q.query('select id from bell_responses where session_id=$1 and student_id=$2',[sessionId,user.id]);const [attendance]=await q.query('select status from bell_attendance where session_id=$1 and student_id=$2',[sessionId,user.id]);if(submitted||attendance&&attendance.status!=='unconfirmed'||r.technical_problem)throw Error('Already resolved; ask your teacher about corrections')
 await q.query('insert into bell_checkins(session_id,student_id,reason) values($1,$2,$3) on conflict do nothing',[sessionId,user.id,reason])
}
export async function finalizeRecap(q:Queryable,user:SessionUser,sessionId:string,finalize:boolean){if(typeof finalize!=='boolean')throw Error('Invalid recap state');await sessionStaff(q,user,sessionId);await q.query('update bell_sessions set recap_finalized_at=case when $2 then clock_timestamp() else null end where id=$1',[sessionId,finalize]);await audit(q,user.id,'bell.recap','bell-session',sessionId,{finalize})}

/** Classroom attendance for sixth-grade periods, without creating a Bell Work session. */
export async function nonBellAttendanceAction(q:Queryable,user:SessionUser,raw:unknown){
 const p=z.object({classroomId:z.uuid(),day:z.iso.date(),ids:z.array(z.uuid()).min(1).max(200),value:z.enum(['unconfirmed','present','absent','late arrival']),note:z.string().trim().max(500).default(''),preserveNote:z.boolean().optional(),expectedVersion:z.string().max(80).optional(),expectedVersions:z.record(z.string(),z.string().max(80).nullable()).optional()}).parse(raw)
 staff(user);const cls=await assertClassroom(q,user,p.classroomId)
 if(cls.campaign_grade!=='6th')throw Error('Use the Bell Work attendance record for this class.')
 const {schoolDate}=await import('../season/calendar.ts')
 if(p.day!==schoolDate(new Date()))throw Error('The school date changed. Refresh before saving attendance.')
 const ids=[...new Set(p.ids)].sort();if(p.expectedVersion&&ids.length!==1)throw Error('Invalid attendance correction')
 if(ids.length>1&&(!p.expectedVersions||Object.keys(p.expectedVersions).length!==ids.length||ids.some(id=>!Object.hasOwn(p.expectedVersions!,id))))throw Error('Refresh attendance before saving this selection.')
 const changes:{studentId:string;before:{status:string;note:string};version:string}[]=[]
 for(const id of ids){
  const expected=p.expectedVersions? p.expectedVersions[id] : p.expectedVersion
  const [student]=await q.query('select s.user_id from students s join app_users u on u.id=s.user_id and u.active where s.user_id=$1 and s.classroom_id=$2 for update of s',[id,cls.id]);if(!student)throw Error('Student is not in this classroom')
  const [before]=await q.query('select status,note,updated_at=$4::timestamptz as matches from classroom_non_bell_attendance where classroom_id=$1 and instructional_date=$2 and student_id=$3',[cls.id,p.day,id,expected??null])
  if((p.expectedVersions&&((expected===null&&before)||(expected!==null&&!before?.matches)))||(!p.expectedVersions&&p.expectedVersion&&!before?.matches))throw Error('Attendance changed in another tab. Refresh before correcting it.')
  const [saved]=await q.query(`insert into classroom_non_bell_attendance(classroom_id,instructional_date,student_id,status,note,updated_by) values($1,$2,$3,$4,$5,$6) on conflict(classroom_id,instructional_date,student_id) do update set status=excluded.status,note=excluded.note,updated_by=excluded.updated_by,updated_at=greatest(clock_timestamp(),classroom_non_bell_attendance.updated_at + interval '1 microsecond') returning updated_at::text as version`,[cls.id,p.day,id,p.value,p.preserveNote?(before?.note??''):p.note,user.id])
  changes.push({studentId:id,before:{status:before?.status??'unconfirmed',note:before?.note??''},version:saved.version})
  await audit(q,user.id,'classroom.attendance','classroom',cls.id,{studentId:id,day:p.day,before:before??{status:'unconfirmed'},value:p.value})
 }
 return {changes}
}

/** Restore a non-Bell Work attendance batch atomically. */
export async function undoNonBellAttendanceAction(q:Queryable,user:SessionUser,raw:unknown){
 const p=z.object({classroomId:z.uuid(),day:z.iso.date(),changes:z.array(z.object({studentId:z.uuid(),before:z.object({status:z.enum(['unconfirmed','present','absent','late arrival']),note:z.string().max(500)}),version:z.string().max(80)})).min(1).max(200)}).parse(raw)
 if(new Set(p.changes.map(c=>c.studentId)).size!==p.changes.length)throw Error('Invalid attendance correction')
 for(const c of [...p.changes].sort((a,b)=>a.studentId.localeCompare(b.studentId)))await nonBellAttendanceAction(q,user,{classroomId:p.classroomId,day:p.day,ids:[c.studentId],value:c.before.status,note:c.before.note,expectedVersion:c.version})
}

/** Teach Live "Bell Work Excused": excuse only the selected students. Nobody else changes (no one is marked present),
 *  accommodation/exception notes are kept, and a student who already submitted is never excused (grading protection).
 *  Returns the previous requirement of each changed student so the batch can be undone together. */
export async function excuseBatch(q:Queryable,user:SessionUser,raw:unknown){
 const p=z.object({sessionId:z.uuid(),ids:z.array(z.uuid()).min(1).max(200)}).parse(raw)
 const s=await sessionStaff(q,user,p.sessionId)
 if(s.recap_finalized_at)throw Error('This Bell Work recap is finalized. Reopen it on the Bell Work page before excusing students.')
 const changes:{studentId:string;before:{disposition:string;note:string}}[]=[],skipped:{studentId:string;reason:string}[]=[]
 for(const id of [...new Set(p.ids)].sort()){
  const [r]=await q.query('select r.disposition,r.exception_note,b.status from bell_roster r left join bell_responses b on b.session_id=r.session_id and b.student_id=r.student_id where r.session_id=$1 and r.student_id=$2 for update of r',[s.id,id])
  if(!r)throw Error('Student is not in this session roster')
  if(r.status){skipped.push({studentId:id,reason:'already submitted'});continue}
  if(r.disposition!=='required'){skipped.push({studentId:id,reason:'already '+r.disposition});continue}
  await q.query("update bell_roster set disposition='excused' where session_id=$1 and student_id=$2",[s.id,id])
  changes.push({studentId:id,before:{disposition:String(r.disposition),note:String(r.exception_note??'')}})
  await audit(q,user.id,'bell.disposition','bell-session',s.id,{studentId:id,before:r,change:{kind:'disposition',value:'excused',batch:true}})
 }
 return {changes,skipped}
}
/** Undo an excuse batch together; a student changed since (another tab or device) aborts the whole undo. */
export async function undoExcuseBatch(q:Queryable,user:SessionUser,raw:unknown){
 const p=z.object({sessionId:z.uuid(),changes:z.array(z.object({studentId:z.uuid(),before:z.object({disposition:z.enum(['required','not required']),note:z.string().max(500)})})).min(1).max(200)}).parse(raw)
 const s=await sessionStaff(q,user,p.sessionId)
 if(s.recap_finalized_at)throw Error('This Bell Work recap is finalized.')
 for(const c of [...p.changes].sort((a,b)=>a.studentId.localeCompare(b.studentId))){ // same row order as every other roster change
  const [r]=await q.query('select disposition from bell_roster where session_id=$1 and student_id=$2 for update',[s.id,c.studentId])
  if(r?.disposition!=='excused')throw Error('A student changed in another tab. Refresh before undoing.')
  await q.query('update bell_roster set disposition=$3,exception_note=$4 where session_id=$1 and student_id=$2',[s.id,c.studentId,c.before.disposition,c.before.note])
  await audit(q,user.id,'bell.disposition','bell-session',s.id,{studentId:c.studentId,change:{kind:'disposition',value:c.before.disposition,undo:true}})
 }
 return {restored:p.changes.length}
}
