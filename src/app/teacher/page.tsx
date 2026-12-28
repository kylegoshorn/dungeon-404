import Link from 'next/link'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms} from '@/lib/access'
import {schoolDate,SCHOOL_ZONE} from '@/lib/season/calendar'
import {calendarReady} from '@/lib/season/server'
import {curriculumReady} from '@/lib/curriculum/import'
import {lessonsReady} from '@/lib/classroom/lessons'
import {bellReady} from '@/lib/bell-work/server'
import {attendanceReady} from '@/lib/bell-work/attendance'
import {gradeClasses} from '@/lib/curriculum/grade-display'
import {classSchedule} from '@/lib/bell-work/school-day'
import {dayKindOf,DAY_LABEL} from '@/lib/bell-work/school-day-model'
import {HallAvatar} from '@/components/hall-avatar'
import {Icon,type IconName} from '@/components/navigation/icon'
import {TodayProjector} from './today-projector'
import {HomeSchedule,type HomeDayClass} from './home-schedule'
import {autoClass} from '@/lib/classroom/current-period'
import {typingToConfirm} from '@/lib/achievements/view'
import './home.css'

export const dynamic='force-dynamic'
export const metadata={title:'Teacher Command Center'}
const TOOLS:{title:string;href:string;icon:IconName;color:string}[]=[
 {title:'Award XP',href:'/teacher/xp?tab=seating',icon:'star',color:'#ffc478'},
 {title:'Seating Chart',href:'/teacher/seating',icon:'people',color:'#6fd8e6'},
 {title:'Bell Work',href:'/teacher/bell-display?tab=responses',icon:'book',color:'#7fd8a5'},
 {title:'CFU',href:'/teacher/cfu',icon:'check',color:'#b9a0f0'},
 {title:'East Time',href:'/teacher/east-time?tab=display',icon:'clock',color:'#f0a08f'},
 {title:'Curriculum',href:'/teacher/curriculum/dashboard',icon:'map',color:'#6fd8e6'},
]
export default async function Page(){
 const user=await requireStaff(),db=await getDb(),now=new Date(),day=schoolDate(now),classes=await staffClassrooms(db,user)
 const dow=new Date(day+'T12:00:00Z').getUTCDay()
 const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:SCHOOL_ZONE,hour:'numeric',hourCycle:'h23'}).format(now))
 const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening'
 const [curriculum,bell,lessons,attendance,calendar]=await Promise.all([curriculumReady(db),bellReady(db),lessonsReady(db),attendanceReady(db),calendarReady(db)])
 const available=curriculum&&bell&&lessons
 const groups=await Promise.all(['6th','7th','8th'].filter(grade=>classes.some(c=>c.campaign_grade===grade)).map(async grade=>{
  if(!available)return {grade,ready:false,partial:false,title:'Display setup required'}
  const periods=await gradeClasses(db,user,grade,day)
  const flags=await Promise.all(periods.map(async p=>{
   const [d]=await db.query("select published_source->'body'->>'dailyLockDate' as day from classroom_lessons where classroom_id=$1",[p.id])
   return p.publishedToday&&(p.sessionToday||d?.day===day)
  }))
  const ready=flags.length>0&&flags.every(Boolean)
  const partial=flags.some(Boolean)&&!ready
  const titles=[...new Set(periods.filter(p=>p.publishedToday).map(p=>p.publishedTitle).filter(Boolean))]
  const planned=[...new Set(periods.map(p=>p.plannedLabel).filter(Boolean))]
  const title=titles.length?titles.join(' / '):planned.length?'Planned: '+planned.join(' / '):'Select today’s lesson'
  return {grade,ready,partial,title,showable:periods.some(p=>p.publishedToday)}
 }))
 const dayClasses:HomeDayClass[]=bell?await Promise.all(classes.map(async c=>{
  const config=await classSchedule(db,c as never)
  const [cal]=calendar?await db.query("select c.config from season_calendars c join seasons s on s.id=c.season_id and s.status='active' where c.grade=$1",[c.campaign_grade]):[]
  const [session]=await db.query('select opens_at,deadline,closes_at from bell_sessions where classroom_id=$1 and instructional_date=$2',[c.id,day])
  return {id:String(c.id),label:String(c.name),config,holidays:cal?.config?.holidays??[],session:session?{opensAt:new Date(session.opens_at).toISOString(),deadline:new Date(session.deadline).toISOString(),closesAt:new Date(session.closes_at).toISOString()}:null}
 })):[]
 const schedules=dayClasses.map(c=>{
  const config=c.config
  if(!config)return null
  try{
   const kind=dayKindOf(config,day)
   if(c.holidays.includes(day)||(config as {holidays?:string[]}).holidays?.includes(day))return 'No school'
   if(kind!=='automatic')return DAY_LABEL[kind]
   return dow===0||dow===6?'No school':dow===3?'Wednesday late start':'Standard school day'
  }catch{return 'Check schedule'}
 })
 const dayTypes=[...new Set(schedules.filter((s):s is string=>typeof s==='string'))]
 const schedule=dayTypes.length===1?dayTypes[0]:dayTypes.length>1?'Schedule differs by class':'Schedule not configured'
 const schoolOff=schedule==='No school'
 const ids=classes.map(c=>String(c.id))
 const [review]=bell&&attendance&&ids.length?await db.query<{n:number}>(`select count(*)::int as n from bell_roster r join bell_sessions s on s.id=r.session_id left join bell_attendance a on a.session_id=r.session_id and a.student_id=r.student_id left join bell_checkins ci on ci.session_id=r.session_id and ci.student_id=r.student_id left join bell_responses b on b.session_id=r.session_id and b.student_id=r.student_id where s.classroom_id in (select (jsonb_array_elements_text($1::jsonb))::uuid) and s.instructional_date=$2 and r.disposition='required' and r.deadline<now() and b.id is null and (r.technical_problem or ci.reason is not null or coalesce(a.status,'unconfirmed')='unconfirmed') and s.recap_finalized_at is null`,[JSON.stringify(ids),day]):[]
 const attention:{label:string;href:string;icon:IconName}[]=[]
 if(!schoolOff)for(const g of groups.filter(g=>!g.ready))attention.push({label:g.grade+' grade '+(g.partial?'has partially prepared lessons':'lesson needs preparation'),href:'/teacher/display#prepare-'+g.grade,icon:'book'})
 if(review?.n)attention.push({label:review.n+' Bell Work '+(review.n===1?'response needs':'responses need')+' attendance or submission review',href:'/teacher/bell-display?tab=responses',icon:'check'})
 if(dow===5&&groups.some(g=>g.grade!=='6th'))attention.push({label:'Friday · Download this week’s Bell Work for grading',href:'/teacher/grading/export',icon:'clock'})
 // Grade 6 weekly typing for the automatic achievements. Empty while they are off.
 for(const t of await typingToConfirm(db,user,now).catch(()=>[]))attention.push({label:`${t.name}: ${t.weeks===1?'one week':t.weeks+' weeks'} of typing to confirm`,href:`/teacher/achievements?c=${t.classId}#typing`,icon:'check'})
 // Real, not fabricated: the class in session or next today (same rule as Teach Live), and the quarter containing today.
 const auto=classes.length&&!schoolOff?await autoClass(db,classes as never,now).catch(()=>null):null
 const et=(iso:string|null)=>iso?new Intl.DateTimeFormat('en-US',{timeZone:SCHOOL_ZONE,hour:'numeric',minute:'2-digit'}).format(new Date(iso)):''
 const classNow=schoolOff?'No classes today':!auto?'Class schedule unavailable':auto.state==='in session'?`${auto.row?.name} · in session ${et(auto.start)}–${et(auto.end)}`:auto.state==='next'?`Next: ${auto.row?.name} at ${et(auto.start)}`:auto.state==='overlap'?'Two classes overlap now':'No more classes today'
 const [quarterNow]=await db.query<{name:string;starts_on:string;ends_on:string}>('select name,starts_on::text as starts_on,ends_on::text as ends_on from curriculum_quarters where owner_id=$1 and starts_on<=$2::date and ends_on>=$2::date order by created_at desc limit 1',[user.id,day]).catch(()=>[])
 const dateLabel=now.toLocaleDateString('en-US',{timeZone:SCHOOL_ZONE,weekday:'long',month:'long',day:'numeric',year:'numeric'})
 const hall=schoolOff?'No school on the schedule. The dungeon can wait.':dow===5?'Friday protocol engaged. Finish strong, then review the week.':hour<11?'Another day of mandatory education. Your crawlers await.':hour<15?'The classroom crawl continues. All systems ready for your next lesson.':'Mission review: check your Bell Work recap before signing off.'
 return <main className="teacher-home" aria-label="Teacher Command Center">
  <header className="home-title"><div><div className="home-kicker">THE OASIS · DUNGEON 404</div><h1>Teacher Command Center</h1><p className="home-greeting">{greeting}, {user.displayName}.</p></div><HallAvatar mood="amused" decorative size={100}/></header>
  <div className="home-hall"><strong>H.A.L.L. MONITOR</strong><p>{hall}</p></div>
  <HomeSchedule key={day} day={day} dateLabel={dateLabel} schedule={schedule} classes={JSON.parse(JSON.stringify(dayClasses))}/>
  <div className="home-now" aria-label="Today at a glance"><Link href="/teacher/teach-live"><small>Class</small><strong>{classNow}</strong></Link><Link href="/teacher/curriculum/quarter-setup"><small>Academic calendar</small><strong>{quarterNow?`${quarterNow.name} · ${quarterNow.starts_on} to ${quarterNow.ends_on}`:'No quarter covers today'}</strong></Link><Link href="/teacher/cookbook"><small>Cookbook</small><strong>Open the Anarchist’s Cookbook →</strong></Link></div>
  {!classes.length&&<p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>}
  {!available&&classes.length>0&&<p className="notice">Lesson readiness is unavailable until the curriculum and Bell Work setup is complete.</p>}
  <TodayProjector storageKey={'d404.projector.v1:'+user.id} grades={groups.map(g=>({grade:g.grade,ready:Boolean(g.ready||g.showable)}))}/>
  <section className="home-section"><div className="home-section-head"><h2>Morning preparation</h2><Link href="/teacher/display">Prepare all lessons →</Link></div><div className="home-prep">{groups.map(g=><Link key={g.grade} href={'/teacher/display#prepare-'+g.grade} className="home-prep-card"><div><strong>{g.grade} Grade</strong><small>{g.title}</small></div><span className={'home-status'+(g.ready?' ready':'')}>{g.ready?'✓ Ready':g.partial?'◐ Review':'○ Prepare'}</span></Link>)}</div></section>
  {groups.some(g=>g.grade!=='6th')&&<section className="home-section" aria-labelledby="home-grading"><div className="home-section-head"><h2 id="home-grading">Weekly Bell Work Export</h2><Link href="/teacher/grading/export">Open →</Link></div><div className="home-grading">{groups.filter(g=>g.grade!=='6th').map(g=><Link key={g.grade} href={'/teacher/grading/export?grade='+g.grade}><strong>Grade {g.grade[0]}</strong><small>This week · all periods in one workbook</small></Link>)}</div></section>}
  <section className="home-section"><h2>Classroom tools</h2><div className="home-tools">{TOOLS.map(t=><Link key={t.title} className="home-tool" href={t.href} style={{'--tool-color':t.color} as React.CSSProperties}><Icon name={t.icon}/><span>{t.title}</span></Link>)}</div></section>
  <section className="home-section"><h2>Needs your attention</h2><div className="home-attention">{attention.length?attention.map(a=><Link key={a.label} href={a.href}><Icon name={a.icon}/><span>{a.label}</span></Link>):<p><Icon name="badge"/> {schoolOff?'No school scheduled for today.':'No outstanding items in today’s preparation and Bell Work review.'}</p>}</div></section>
  <footer className="home-footer"><Link href="/teacher/today">Period-specific classroom workspace →</Link><Link href="/teacher/display">Display settings →</Link><Link href="/teacher/grading/export">Weekly Bell Work Export →</Link></footer>
 </main>
}
