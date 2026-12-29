import {attendanceReady} from './attendance.ts'
import type {Queryable} from '../db.ts'
import type {SessionUser} from '../auth.ts'
import {assertClassroom} from '../access.ts'
import {staff,publishDisplay} from '../classroom/lessons.ts'
import {announce,audit,awardXp} from '../game/engine.ts'
import {createHash} from 'node:crypto'
import {schoolDate,defaultSchedule,scheduleInput,sessionWindow,sameSchedule,SCHEDULE_CONFLICT} from './schedule.ts'
import {calendarReady} from '../season/server.ts'
import {isWritten,openingModeOf} from '../curriculum/opening.ts'
import {punctualityAfter,type Punctuality} from './punctuality.ts'
import {lockClassRoster,lockClassSchedule} from './roster.ts'
import {carryApprovedTimes,closePreparedDays,closuresReady,reopenPreparedDays} from './day-closure.ts'
import {confirmUnopened,holdPreparedDays,moveUnopenedSession} from './school-day.ts'
import {saveQuickDisplay,markWritten,type QuickTarget} from '../classroom/quick-display.ts'
export async function bellReady(q:Queryable){const [r]=await q.query("select to_regclass('public.bell_sessions') is not null as ok");return Boolean(r.ok)}
export async function saveSchedule(q:Queryable,user:SessionUser,classroomId:string,raw:unknown,expected:unknown){
 staff(user);const cls=await assertClassroom(q,user,classroomId);if(expected===undefined)throw Error(SCHEDULE_CONFLICT)
 await lockClassSchedule(q,[classroomId])
 const [saved]=await q.query('select config from classroom_schedules where classroom_id=$1',[classroomId]);const current=saved?.config??defaultSchedule(cls.campaign_grade,cls.period);if(!sameSchedule(current,expected))throw Error(SCHEDULE_CONFLICT)
 const c=scheduleInput.parse(raw)
 // A date set to "No instruction" here follows the same rule as everywhere else: unopened Bell Work of that day is taken back, and
 // returns when the date opens again. Prepared Bell Work of other days keeps its times, as before.
 const own={id:classroomId,name:String(cls.name),campaign_grade:String(cls.campaign_grade),period:cls.period},today=schoolDate(new Date())
 const days=await closuresReady(q)?(await q.query<{d:string}>("select instructional_date::text as d from bell_sessions where classroom_id=$1 and instructional_date>=$2 union select day::text from bell_day_closures where classroom_id=$1 and day>=$2 and reopened_at is null and superseded_at is null union select $2::text order by 1",[classroomId,today])).map(r=>r.d):[]
 const meets=(config:unknown,day:string)=>{try{sessionWindow(config,day);return true}catch{return false}}
 const closing=days.filter(d=>!meets(c,d)&&(!current||meets(current,d))),opening=days.filter(d=>meets(c,d)&&current&&!meets(current,d))
 const held=closing.length||opening.length?await holdPreparedDays(q,[classroomId],[...closing,...opening]):[]
 await q.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3) on conflict(classroom_id) do update set config=excluded.config,updated_by=excluded.updated_by,updated_at=now()',[classroomId,JSON.stringify(c),user.id])
 await closePreparedDays(q,user,[own],closing)
 for(const r of await reopenPreparedDays(q,user,[own],opening))if(r.restored)await moveUnopenedSession(q,user,classroomId,c,r.day)
 await audit(q,user.id,'bell.schedule','classroom',classroomId)
 await confirmUnopened(q,held)
}
export async function openBell(q:Queryable,user:SessionUser,classroomId:string,day:string){
 staff(user);await assertClassroom(q,user,classroomId)
 // Both locks come before anything is read: a schedule, calendar or closure being saved at this moment is finished and seen, and a
 // student approved at this moment is either in the copy below or adds themselves right after it (roster.ts).
 await lockClassSchedule(q,[classroomId]);await lockClassRoster(q,classroomId)
 const cls=await assertClassroom(q,user,classroomId)
 const [season]=await q.query("select id,starts_on::text,ends_on::text from seasons where status='active'");if(!season)throw Error('An active season is required')
 if(day<season.starts_on||day>season.ends_on)throw Error('Instructional date is outside the active season')
 const [display]=await q.query('select * from classroom_lessons where classroom_id=$1',[classroomId]);if(!display?.published_source?.body?.bellWork?.trim())throw Error('Publish a lesson with a Bell Work question first')
 // Sprint 18: optional written Bell Work is offered to everyone but required of no one, so it never counts as missing.
 const optional=openingModeOf(display.published_source.body)==='written-optional'
 const [saved]=await q.query('select config from classroom_schedules where classroom_id=$1',[classroomId]);const config=saved?.config??defaultSchedule(cls.campaign_grade,cls.period);if(!config)throw Error('This classroom needs a configured schedule; sixth-grade times are not supplied')
 const [cal]=await calendarReady(q)?await q.query('select config from season_calendars where season_id=$1 and grade=$2',[season.id,cls.campaign_grade]):[]
 const [hasPacing]=await q.query("select to_regclass('public.pacing_plans') is not null as ok")
 const [quarter]=hasPacing?.ok?await q.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1',[classroomId]):[]
 const w=sessionWindow(config,day,[...(cal?.config.holidays??[]),...(quarter?.days_off??[])])
 const [s]=await q.query(`insert into bell_sessions(classroom_id,season_id,instructional_date,template_id,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9) on conflict(classroom_id,instructional_date) do nothing returning *`,[classroomId,season.id,day,display.template_id,JSON.stringify(display.published_source),w.opensAt,w.deadline,w.closesAt,user.id]);if(!s)throw Error('A Bell Work session already exists on this date. Its question snapshot is preserved.')
 await q.query(`insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at,disposition,exception_note) select $1,s.user_id,s.classroom_id,$2,$3,$5,$6 from students s join app_users u on u.id=s.user_id and u.active where s.classroom_id=$4`,[s.id,w.deadline,w.closesAt,classroomId,optional?'not required':'required',optional?'Optional Bell Work':'']);await carryApprovedTimes(q,user,classroomId,day,s.id);await audit(q,user.id,'bell.open','bell-session',s.id,{day,schedule:w.type,optional});return s
}
export async function submitBell(q:Queryable,user:SessionUser,sessionId:string,response:string,expectedRevision:number,expectedQuestion?:string){
 if(user.role!=='student')throw Error('Student authorization required')
 if(typeof response!=='string'||!response.trim()||response.length>10000)throw Error('Enter a response of 1–10,000 characters')
 // A question correction and a student submission must never interleave.
 await q.query('select id from bell_sessions where id=$1 for share',[sessionId])
 const [r]=await q.query(`select r.*,s.opens_at,s.snapshot,s.instructional_date::text as reward_day,c.campaign_grade from bell_roster r join bell_sessions s on s.id=r.session_id join students st on st.user_id=r.student_id and st.classroom_id=r.classroom_id join classrooms c on c.id=r.classroom_id join app_users u on u.id=st.user_id and u.active where r.session_id=$1 and r.student_id=$2 for update of r`,[sessionId,user.id]);if(!r)throw Error('Bell Work unavailable for your enrolled classroom')
 if(expectedQuestion!==undefined&&expectedQuestion!==r.snapshot?.body?.bellWork)throw Error('The Bell Work question changed. Read the updated question before submitting.')
 const [{now}]=await q.query('select clock_timestamp() as now');const instant=new Date(now)
 if(instant<new Date(r.opens_at)||instant>new Date(r.closes_at))throw Error('Submission window is closed')
 const optional=r.disposition==='not required'&&openingModeOf(r.snapshot?.body??{})==='written-optional'
 if(r.disposition!=='required'&&!optional)throw Error('This activity is excused or not required')
 const [old]=await q.query('select * from bell_responses where session_id=$1 and student_id=$2',[sessionId,user.id]);if((old?.revision??0)!==expectedRevision)throw Error('A newer response exists. Reload before revising.')
 const isMakeup=await attendanceReady(q)&&Boolean(r.makeup_id)
 // This submission's own timing. It is stored with its revision; the response keeps the FIRST submission's punctuality.
 const status:Punctuality=isMakeup?'makeup submitted':instant<=new Date(r.deadline)?'on time':'late'
 const [first]=old?await q.query<{status:string}>('select status from bell_response_revisions where response_id=$1 and revision=1',[old.id]):[]
 const kept=old?punctualityAfter(first?.status??old.status,old.status,status):status
 const [saved]=old?await q.query(`update bell_responses set response=$2,revised_at=$3,revision=revision+1,status=$4 where id=$1 returning *`,[old.id,response,instant,kept]):await q.query(`insert into bell_responses(session_id,student_id,original_response,response,submitted_at,deadline,status) values($1,$2,$3,$3,$4,$5,$6) returning *`,[sessionId,user.id,response,instant,r.deadline,status])
 await q.query('insert into bell_response_revisions(response_id,revision,response,submitted_at,status,deadline) values($1,$2,$3,$4,$5,$6)',[saved.id,saved.revision,response,instant,status,r.deadline]);
 // First on-time written submission only. The roster lock serializes revisions;
 // a stable per-student/day UUID also prevents double awards after a class transfer.
 // Award and response commit together. A teacher reversal never makes it earnable again.
 let xpAwarded=0
 if(!old&&status==='on time'&&['7th','8th'].includes(r.campaign_grade)){
  const h=createHash('sha256').update(`d404:bell-work-on-time:v1:${user.id}:${r.reward_day}`).digest('hex')
  const requestId=`${h.slice(0,8)}-${h.slice(8,12)}-8${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`
  const award=await awardXp(q,{studentId:user.id,delta:5,reason:'On-Time Bell Work',category:'bell-work',actorId:null,requestId,trigger:'bell-on-time'})
  if(!award.duplicate)xpAwarded=5
 }
 // First late submission: confirm it was saved. Revisions announce nothing.
 if(!old&&status==='late'&&!optional)await announce(q,'bell-late',{studentId:user.id})
 return Object.assign(saved,{xpAwarded,revisionStatus:old?status:null})
}
/** Publish the previewed classroom display and prepare that day's Bell Work from the same snapshot, in one transaction.
 *  If preparation fails (no question, outside the season, no schedule, already prepared) the publish is rolled back too. */
export async function publishWithBell(q:Queryable,user:SessionUser,classroomId:string,version:number,day:string){
 await assertClassroom(q,user,classroomId);await lockClassSchedule(q,[classroomId]) // before the display lock, as everywhere else
 await publishDisplay(q,user,classroomId,version)
 const session=await openBell(q,user,classroomId,day)
 return {sessionId:session.id as string,deadline:session.deadline}
}
/** Sprint 18 · “Publish Display + Bell Work” for any opening activity. An activity explicitly classified as having no
 *  written Bell Work (Typing.com, orientation, exams, flex) publishes the display only and creates no session, so it
 *  can never be missing. Lessons saved before Sprint 18 carry no classification and keep the original rule. */
export async function publishLesson(q:Queryable,user:SessionUser,classroomId:string,version:number,day:string):Promise<{sessionId:string|null;deadline:unknown;openingMode:string}>{
 const [draft]=await q.query('select draft from classroom_lessons where classroom_id=$1',[classroomId])
 const explicit=draft?.draft?.body?.openingMode
 if(explicit&&!isWritten(explicit)){await publishDisplay(q,user,classroomId,version);return {sessionId:null,deadline:null,openingMode:explicit}}
 const r=await publishWithBell(q,user,classroomId,version,day)
 return {...r,openingMode:openingModeOf(draft?.draft?.body??{})}
}
/** Customize Display · save the typed content for each chosen class, then open today's written Bell Work from it (server date). */
export async function publishQuickBell(q:Queryable,user:SessionUser,targets:QuickTarget[],fields:unknown){
 if(Array.isArray(targets)&&targets.length<=40){for(const t of targets)await assertClassroom(q,user,t.classroomId);await lockClassSchedule(q,targets.map(t=>t.classroomId))}
 const saved=await saveQuickDisplay(q,user,targets,fields),day=schoolDate(new Date()),out=[]
 for(const s of saved){const m=await markWritten(q,user,s.classroomId,s.version);out.push({...s,...await publishLesson(q,user,s.classroomId,m.version,day)})}
 return out
}
