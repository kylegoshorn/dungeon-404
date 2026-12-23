// Phase F3 · Teach Live "Bell Work Excused": only the selected students change; nobody is marked present; notes
// (accommodations) are kept; a student who already submitted is protected; undo is all-or-nothing; finalized recaps
// refuse; another teacher cannot excuse. Fictional data.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {freshDb} from './helpers.ts'
import {excuseBatch,undoExcuseBatch,attendanceAction} from '../src/lib/bell-work/attendance.ts'
import {submitBell} from '../src/lib/bell-work/server.ts'
import type {SessionUser} from '../src/lib/auth.ts'

test('excuse batch changes only the selected, keeps notes, protects submissions, undoes atomically',async()=>{
 const db=await freshDb();try{
 const [cls]=await db.query("select * from classrooms where campaign_grade='8th' order by name limit 1");const teacher={id:cls.teacher_id,role:'teacher'} as SessionUser
 const [season]=await db.query("select id from seasons where status='active'")
 const [s]=await db.query(`insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,'2026-12-14','{"body":{"bellWork":"Fictional question"}}',now()-interval '1 hour',now()+interval '10 minute',now()+interval '1 hour',$3) returning id`,[cls.id,season.id,teacher.id])
 await db.query(`insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,user_id,classroom_id,now()+interval '10 minute',now()+interval '1 hour' from students where classroom_id=$2`,[s.id,cls.id])
 const ids=(await db.query('select student_id from bell_roster where session_id=$1 order by student_id limit 4',[s.id])).map(r=>r.student_id)
 assert.ok(ids.length>=4)
 await db.query("update bell_roster set exception_note='Fictional accommodation: extended time' where session_id=$1 and student_id=$2",[s.id,ids[0]])
 await db.tx(q=>submitBell(q,{id:ids[2],role:'student'} as SessionUser,s.id,'Fictional answer',0))
 const before=await db.query('select student_id,disposition from bell_roster where session_id=$1 order by student_id',[s.id])
 const r=await db.tx(q=>excuseBatch(q,teacher,{sessionId:s.id,ids:[ids[0],ids[1],ids[2]]}))
 assert.deepEqual(r.changes.map(c=>c.studentId).sort(),[ids[0],ids[1]].sort())
 assert.deepEqual(r.skipped,[{studentId:ids[2],reason:'already submitted'}])
 const after=await db.query('select student_id,disposition,exception_note from bell_roster where session_id=$1 order by student_id',[s.id])
 for(const row of after){const was=before.find(b=>b.student_id===row.student_id)!.disposition;assert.equal(row.disposition,[ids[0],ids[1]].includes(row.student_id)?'excused':was)}
 assert.equal(after.find(x=>x.student_id===ids[0])!.exception_note,'Fictional accommodation: extended time')
 assert.equal((await db.query('select count(*)::int n from bell_attendance where session_id=$1',[s.id]))[0].n,0,'nobody is marked present or absent')
 // A stale undo (one student changed elsewhere) restores nobody.
 await db.tx(q=>attendanceAction(q,teacher,{sessionId:s.id,ids:[ids[1]],kind:'disposition',value:'required'}))
 await assert.rejects(()=>db.tx(q=>undoExcuseBatch(q,teacher,{sessionId:s.id,changes:r.changes})),/changed in another tab/)
 assert.equal((await db.query('select disposition from bell_roster where session_id=$1 and student_id=$2',[s.id,ids[0]]))[0].disposition,'excused')
 await db.tx(q=>attendanceAction(q,teacher,{sessionId:s.id,ids:[ids[1]],kind:'disposition',value:'excused'}))
 await db.tx(q=>undoExcuseBatch(q,teacher,{sessionId:s.id,changes:r.changes}))
 const restored=await db.query('select student_id,disposition,exception_note from bell_roster where session_id=$1 and student_id = any($2)',[s.id,[ids[0],ids[1]]])
 assert.ok(restored.every(x=>x.disposition==='required'));assert.equal(restored.find(x=>x.student_id===ids[0])!.exception_note,'Fictional accommodation: extended time')
 // Another teacher's class is refused; a finalized recap is refused.
 const [other]=await db.query("insert into app_users(role,username,display_name) values('teacher','fictional.other.teacher','Other Teacher') returning id")
 await assert.rejects(()=>db.tx(q=>excuseBatch(q,{id:other.id,role:'teacher'} as SessionUser,{sessionId:s.id,ids:[ids[3]]})))
 await db.query('update bell_sessions set recap_finalized_at=now() where id=$1',[s.id])
 await assert.rejects(()=>db.tx(q=>excuseBatch(q,teacher,{sessionId:s.id,ids:[ids[3]]})),/finalized/)
 }finally{await db.close()}
})

test('Teach Live modes: 7th/8th Award XP, Bell Work, Project Help; 6th Award XP and Project Help; no Mark Attendance',()=>{
 const src=readFileSync(new URL('../src/app/teacher/seating/seating.tsx',import.meta.url),'utf8')
 assert.ok(!src.includes("'Mark Attendance'"))
 assert.match(src,/live\?\(sixth\?\[\{id:'xp',name:'Award XP'[^\]]*\{id:'help',name:'Project Help'[^\]]*\]:\[\{id:'xp',name:'Award XP'[^\]]*\{id:'excuse',name:'Bell Work'[^\]]*\{id:'help',name:'Project Help'[^\]]*\]\)/)
 const view=readFileSync(new URL('../src/app/teacher/seating/view.tsx',import.meta.url),'utf8')
 assert.match(view,/6th grade opens with <strong>Typing\.com<\/strong>/)
 assert.match(view,/aria-label="Needs attention"/)
})

test('Teach Live: Student Tools start off, a tap acts, and each mode shows only its own information',()=>{
 const src=readFileSync(new URL('../src/app/teacher/seating/seating.tsx',import.meta.url),'utf8')
 assert.match(src,/\[inspect,setInspect\]=useState\(false\)/)
 const act=src.slice(src.indexOf('const act=(sid:string)'),src.indexOf('const seatAction='))
 assert.match(act,/if\(inspect\|\|mode==='attendance'\)\{setSeatStudent\(sid\);return\}/,'the private menu opens only with Student Tools on')
 assert.ok(act.indexOf('inspect')<act.indexOf("award(sid)"));assert.doesNotMatch(act,/if\(live\|\|/)
 assert.match(src,/\{mode==='excuse'&&!sixth&&<div className="cockpit-bell-filters"/,'Bell Work filters belong to Bell Work mode')
 assert.match(src,/live&&mode==='excuse'&&!arrange&&bellPanels/);assert.match(src,/live&&mode==='xp'&&!arrange&&<LiveBulk/)
 assert.match(src,/unseated\.map\(s => arrange[\s\S]*onClick=\{\(\)=>act\(s\.user_id\)\}/,'students without a seat act the same way')
 assert.match(src,/freeHelps-help\.counted/)
})
