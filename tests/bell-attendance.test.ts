import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshDb} from './helpers.ts'
import {attendanceAction,undoAttendanceAction,nonBellAttendanceAction,undoNonBellAttendanceAction,checkIn,finalizeRecap} from '../src/lib/bell-work/attendance.ts'
import {schoolDate} from '../src/lib/season/calendar.ts'
import {submitBell} from '../src/lib/bell-work/server.ts'
import type {SessionUser} from '../src/lib/auth.ts'
test('live attendance, bulk correction, self-report privacy, accommodations, discrepancy, recap and makeup',async()=>{
 const db=await freshDb();try{
 const [cls]=await db.query('select * from classrooms order by name limit 1');const teacher={id:cls.teacher_id,role:'teacher'} as SessionUser
 const [season]=await db.query("select id from seasons where status='active'")
 const [s]=await db.query(`insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,'2026-12-14','{"body":{"bellWork":"Original question"}}',now()-interval '1 hour',now()-interval '1 minute',now()+interval '1 hour',$3) returning *`,[cls.id,season.id,teacher.id])
 const roster=await db.query('select user_id from students where classroom_id=$1 limit 3',[cls.id]);const ids=roster.map(r=>r.user_id)
 await db.query(`insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,user_id,classroom_id,now()-interval '1 minute',now()+interval '1 hour' from students where classroom_id=$2`,[s.id,cls.id])
 const apply=(kind:string,value:string,list=ids,extra={})=>db.tx(q=>attendanceAction(q,teacher,{sessionId:s.id,ids:list,kind,value,...extra}))
 // Batch selection preserves notes and changes only explicitly selected students.
 await apply('attendance','present',[ids[0]],{note:'Existing private note'})
 const savedBatch=await apply('attendance','absent',[ids[0],ids[1]],{preserveNote:true})
 const batch=await db.query('select student_id,status,note from bell_attendance where session_id=$1',[s.id])
 assert.equal(batch.length,2)
 assert.ok(batch.every(r=>r.status==='absent'))
 assert.equal(batch.find(r=>r.student_id===ids[0])?.note,'Existing private note')
 assert.ok(!batch.some(r=>r.student_id===ids[2]))
 await apply('attendance','late arrival',[ids[1]])
 await assert.rejects(()=>db.tx(q=>undoAttendanceAction(q,teacher,{sessionId:s.id,changes:savedBatch.changes})),/changed in another tab/)
 assert.equal((await db.query('select status from bell_attendance where session_id=$1 and student_id=$2',[s.id,ids[0]]))[0].status,'absent','stale batch undo rolls back every student')
 // Undo must use the server's previous state and revision, including after an ABA change.
 const first=await apply('attendance','present',[ids[0]])
 await apply('attendance','late arrival',[ids[0]])
 await apply('attendance','present',[ids[0]])
 await assert.rejects(()=>apply('attendance',first.changes[0].before.status,[ids[0]],{note:first.changes[0].before.note,expectedVersion:first.changes[0].version}),/changed in another tab/)
 const latest=await apply('attendance','late arrival',[ids[0]])
 await apply('attendance',latest.changes[0].before.status,[ids[0]],{note:latest.changes[0].before.note,expectedVersion:latest.changes[0].version})
 assert.equal((await db.query('select status from bell_attendance where session_id=$1 and student_id=$2',[s.id,ids[0]]))[0].status,'present')
 const [requirement]=await db.query('select disposition from bell_roster where session_id=$1 and student_id=$2',[s.id,ids[0]])
 assert.equal(requirement.disposition,'required')
 // Teachers can mark absence before any response; no timer or submission condition.
 await apply('attendance','absent');let rows=await db.query('select * from bell_attendance where session_id=$1',[s.id]);assert.equal(rows.length,3);assert.ok(rows.every(r=>r.status==='absent'))
 const student={id:ids[0],role:'student'} as SessionUser
 await db.tx(q=>submitBell(q,student,s.id,'I arrived after the bell',0));const [a]=await db.query('select status from bell_attendance where session_id=$1 and student_id=$2',[s.id,ids[0]]);assert.equal(a.status,'absent','submission does not overwrite a teacher absence')
 await apply('attendance','late arrival',[ids[0]],{note:'Corrected after visual confirmation'})
 await apply('attendance','unconfirmed',[ids[1]])
 const second={...student,id:ids[1]};await db.tx(q=>checkIn(q,second,s.id,'technical problem'));await db.tx(q=>checkIn(q,second,s.id,'need help'))
 const [ci]=await db.query('select reason from bell_checkins where session_id=$1 and student_id=$2',[s.id,ids[1]]);assert.equal(ci.reason,'technical problem')
 const [b]=await db.query('select status from bell_attendance where session_id=$1 and student_id=$2',[s.id,ids[1]]);assert.equal(b.status,'unconfirmed')
 await apply('attendance','late arrival',[ids[2]],{note:'Approved pass'})
 const [xpBeforeExcuse]=await db.query('select xp from students where user_id=$1',[ids[2]])
 await apply('disposition','excused',[ids[2]])
 const [afterExcuse]=await db.query('select status,note from bell_attendance where session_id=$1 and student_id=$2',[s.id,ids[2]])
 const [xpAfterExcuse]=await db.query('select xp from students where user_id=$1',[ids[2]])
 assert.equal(afterExcuse.status,'late arrival');assert.equal(afterExcuse.note,'Approved pass');assert.equal(xpAfterExcuse.xp,xpBeforeExcuse.xp)
 await apply('attendance','absent',[ids[2]])
 await assert.rejects(()=>db.tx(q=>submitBell(q,{...student,id:ids[2]},s.id,'excused',0)))
 const [now]=await db.query('select clock_timestamp() as now');const deadline=new Date(new Date(now.now).getTime()+60000).toISOString(),closesAt=new Date(new Date(now.now).getTime()+120000).toISOString()
 await apply('timing','',[ids[1]],{deadline,closesAt,note:'Approved timing exception'})
 const accommodated=await db.tx(q=>submitBell(q,second,s.id,'Now submitted within my exception',0));assert.equal(accommodated.status,'on time')
 await db.tx(q=>finalizeRecap(q,teacher,s.id,true));await db.tx(q=>finalizeRecap(q,teacher,s.id,false));const [recap]=await db.query('select recap_finalized_at from bell_sessions where id=$1',[s.id]);assert.equal(recap.recap_finalized_at,null)
 await apply('makeup','',[ids[2]],{deadline,closesAt,note:'Teacher-approved makeup for original activity'})
 const makeup=await db.tx(q=>submitBell(q,{...student,id:ids[2]},s.id,'Makeup response',0));assert.equal(makeup.status,'makeup submitted')
 const [absence]=await db.query('select status from bell_attendance where session_id=$1 and student_id=$2',[s.id,ids[2]]);assert.equal(absence.status,'absent')
 const [outsider]=await db.query('select user_id from students where classroom_id<>$1 limit 1',[cls.id]);await assert.rejects(()=>apply('attendance','absent',[outsider.user_id]))
 await assert.rejects(()=>db.tx(q=>attendanceAction(q,student,{sessionId:s.id,ids,kind:'attendance',value:'present'})))
 const [other]=await db.query("insert into app_users(role,username,display_name) values('teacher','attendance-other','Other') returning id");await assert.rejects(()=>db.tx(q=>finalizeRecap(q,{id:other.id,role:'teacher'} as SessionUser,s.id,true)))
 const [audits]=await db.query("select count(*)::int as n from audit_log where action='bell.attendance'");assert.ok(audits.n>=5)
 }finally{await db.close()}
})

test('sixth-grade attendance stays period-specific without a Bell Work session and rejects stale undo',async()=>{
 const db=await freshDb();try{
  const [cls]=await db.query("select * from classrooms where campaign_grade='6th' order by id limit 1")
  const [student]=await db.query('select user_id from students where classroom_id=$1 limit 1',[cls.id])
  const teacher={id:cls.teacher_id,role:'teacher'} as SessionUser,day=schoolDate(new Date()),ids=[student.user_id]
  const apply=(value:string,extra={})=>db.tx(q=>nonBellAttendanceAction(q,teacher,{classroomId:cls.id,day,ids,value,...extra}))
  const first=await apply('absent');await apply('present');await apply('absent')
  await assert.rejects(()=>apply(first.changes[0].before.status,{expectedVersion:first.changes[0].version}),/changed in another tab/)
  const latest=await apply('late arrival');await apply(latest.changes[0].before.status,{expectedVersion:latest.changes[0].version})
  assert.equal((await db.query('select status from classroom_non_bell_attendance where classroom_id=$1 and instructional_date=$2 and student_id=$3',[cls.id,day,student.user_id]))[0].status,'absent')
  assert.equal((await db.query('select count(*)::int n from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,day]))[0].n,0)
  const [other]=await db.query("insert into app_users(role,username,display_name) values('teacher','sixth-attendance-other','Other') returning id")
  await assert.rejects(()=>db.tx(q=>nonBellAttendanceAction(q,{id:other.id,role:'teacher'} as SessionUser,{classroomId:cls.id,day,ids,value:'present'})))
 }finally{await db.close()}
})


test('sixth-grade batch rejects stale selections and restores atomically',async()=>{
 const db=await freshDb();try{
  const [cls]=await db.query("select * from classrooms where campaign_grade='6th' order by id limit 1")
  const students=await db.query('select user_id from students where classroom_id=$1 order by user_id limit 2',[cls.id]);assert.equal(students.length,2)
  const teacher={id:cls.teacher_id,role:'teacher'} as SessionUser,day=schoolDate(new Date()),ids=students.map(s=>s.user_id),expectedVersions=Object.fromEntries(ids.map(id=>[id,null]))
  await db.tx(q=>nonBellAttendanceAction(q,teacher,{classroomId:cls.id,day,ids:[ids[1]],value:'present'}))
  await assert.rejects(()=>db.tx(q=>nonBellAttendanceAction(q,teacher,{classroomId:cls.id,day,ids,value:'absent',expectedVersions})),/changed in another tab/)
  assert.equal((await db.query('select count(*)::int n from classroom_non_bell_attendance where classroom_id=$1 and student_id=$2',[cls.id,ids[0]]))[0].n,0)
  const [one]=await db.query('select updated_at::text version from classroom_non_bell_attendance where classroom_id=$1 and student_id=$2',[cls.id,ids[1]])
  const batch=await db.tx(q=>nonBellAttendanceAction(q,teacher,{classroomId:cls.id,day,ids,value:'absent',expectedVersions:{[ids[0]]:null,[ids[1]]:one.version}}))
  await db.tx(q=>nonBellAttendanceAction(q,teacher,{classroomId:cls.id,day,ids:[ids[1]],value:'late arrival'}))
  await assert.rejects(()=>db.tx(q=>undoNonBellAttendanceAction(q,teacher,{classroomId:cls.id,day,changes:batch.changes})),/changed in another tab/)
  assert.equal((await db.query('select status from classroom_non_bell_attendance where classroom_id=$1 and student_id=$2',[cls.id,ids[0]]))[0].status,'absent')
  assert.equal((await db.query('select count(*)::int n from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,day]))[0].n,0)
 }finally{await db.close()}
})

test('simultaneous sixth-grade batch attendance admits only one stale baseline',async()=>{
 const db=await freshDb();try{
  const [cls]=await db.query("select * from classrooms where campaign_grade='6th' order by id limit 1")
  const students=await db.query('select user_id from students where classroom_id=$1 order by user_id limit 2',[cls.id]);const ids=students.map(s=>s.user_id),expectedVersions=Object.fromEntries(ids.map(id=>[id,null]))
  const teacher={id:cls.teacher_id,role:'teacher'} as SessionUser,day=schoolDate(new Date())
  const result=await Promise.allSettled(['absent','present'].map(value=>db.tx(q=>nonBellAttendanceAction(q,teacher,{classroomId:cls.id,day,ids,value,expectedVersions}))))
  assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal(result.filter(r=>r.status==='rejected').length,1)
  const rows=await db.query('select status from classroom_non_bell_attendance where classroom_id=$1 and instructional_date=$2',[cls.id,day]);assert.equal(rows.length,2);assert.equal(new Set(rows.map(r=>r.status)).size,1)
 }finally{await db.close()}
})
