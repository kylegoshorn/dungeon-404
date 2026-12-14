// Fictional local-only browser fixture. Never run with a hosted DATABASE_URL.
import {openDb,migrate} from '../../src/lib/db.ts'
import {seedAll} from '../../src/lib/seed.ts'
import {lessonInput,saveLesson,saveDisplay,publishDisplay} from '../../src/lib/classroom/lessons.ts'
import {openBell} from '../../src/lib/bell-work/server.ts'
import {attendanceAction} from '../../src/lib/bell-work/attendance.ts'
import {schoolDate} from '../../src/lib/bell-work/schedule.ts'
import type {SessionUser} from '../../src/lib/auth.ts'
if(process.env.DATABASE_URL)throw Error('Local fictional fixture only')
const db=await openDb();await migrate(db);await db.tx(q=>seedAll(q))
const [cls]=await db.query("select * from classrooms where campaign_grade='8th' and period='1'");const teacher={id:cls.teacher_id,role:'teacher'} as SessionUser
const lesson=lessonInput.parse({grade:'8th',course:'Computing Foundations · fictional demo',week:2,lessonNumber:3,instructionalDay:1,title:'Fictional classroom demonstration',body:{bellWork:'Explain one way you would break a large task into smaller steps. (Fictional demonstration content.)',gradingGuidance:'PRIVATE-GUIDANCE-DO-NOT-PROJECT',objectives:'Demo: explain a step-by-step approach.',successCriteria:'Demo: describe a clear sequence of steps.',agenda:'Bell Work → lesson discussion → independent practice',teacherNotes:'PRIVATE-NOTES-DO-NOT-PROJECT',resources:'Teacher-selected resources appear here.'}})
const t=await db.tx(q=>saveLesson(q,teacher,lesson));const d=await db.tx(q=>saveDisplay(q,teacher,cls.id,'automatic',lesson,t.id,0));await db.tx(q=>publishDisplay(q,teacher,cls.id,d.version))
const day=schoolDate(new Date());const session=await db.tx(q=>openBell(q,teacher,cls.id,day));await db.query("update bell_sessions set opens_at=now()-interval '30 minutes',deadline=now()-interval '1 minute',closes_at=now()+interval '45 minutes' where id=$1",[session.id]);await db.query("update bell_roster set deadline=now()-interval '1 minute',closes_at=now()+interval '45 minutes' where session_id=$1",[session.id])
const students=await db.query('select user_id,crawler_name from students where classroom_id=$1 order by crawler_name',[cls.id]);await db.tx(q=>attendanceAction(q,teacher,{sessionId:session.id,ids:[students[1].user_id],kind:'attendance',value:'absent'}))
console.log(JSON.stringify({classroomId:cls.id,sessionId:session.id,crawlerName:students[0].crawler_name}));await db.close()
