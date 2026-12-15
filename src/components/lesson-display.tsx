import type {publicLesson} from '@/lib/classroom/lesson-model'
import {WORLDS} from '@/lib/worlds'
import {OPENING_LABEL,type OpeningMode} from '@/lib/curriculum/opening'
// Renders only the public allowlist (publicLesson). Snapshots published before Sprint 18 lack the newer fields.
type Lesson=ReturnType<typeof publicLesson>
export function LessonDisplay({lesson}:{lesson:Partial<Lesson>&Pick<Lesson,'grade'|'world'|'week'|'lessonNumber'|'title'|'course'|'instructionalDay'|'bellWork'>}){
 const mode=lesson.openingMode as OpeningMode|undefined
 const written=!mode||mode==='written-required'||mode==='written-optional'
 const world=WORLDS[(lesson.world??1)-1]?.name
 const fields=([['Learning objectives','objectives'],['Today’s agenda','agenda'],['Success looks like','successCriteria'],['Assessments & assignments','assessments'],['What this means for me','standards'],['Materials','materials'],['Mini-Challenges','miniChallenges'],['Projects','projects'],['Exit tickets','exitTickets'],['Announcements','announcements'],['Resources','resources']] as const).filter(([,k])=>lesson[k])
 return <article className="stack lesson-display">
  <header><div className="kicker">OASIS · Grade {lesson.grade} · {world} · Week {lesson.week}{lesson.curriculumWorld?` · ${lesson.curriculumWorld}`:''}</div>
   <h1>{lesson.dayLabel||`Lesson ${lesson.lessonNumber}`}: {lesson.title}</h1><p>{lesson.course}{lesson.dayLabel?'':` · Day ${lesson.instructionalDay}`}</p></header>
  {lesson.location&&<p className="lesson-location" role="note">📍 Today we meet in: <strong>{lesson.location}</strong></p>}
  {written?<section className="panel"><h2>{mode==='written-optional'?'Bell Work · optional':'Bell Work'}</h2><p style={{whiteSpace:'pre-wrap',fontSize:'1.4em'}}>{lesson.bellWork||'No Bell Work question provided.'}</p></section>
   :<section className="panel"><h2>Opening</h2><p style={{whiteSpace:'pre-wrap',fontSize:'1.4em'}}>{mode==='typing'?(lesson.typingReminder||'Typing.com: three minutes today.'):(lesson.opening||OPENING_LABEL[mode])}</p>{mode!=='typing'&&<p className="muted">No written Bell Work today.</p>}</section>}
  <div className="lesson-grid">
   {written&&lesson.typingReminder&&<section className="panel"><h2>Typing.com</h2><p style={{whiteSpace:'pre-wrap'}}>{lesson.typingReminder}</p></section>}
   {fields.map(([label,k])=><section className="panel" key={k}><h2>{label}</h2><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{lesson[k]}</p></section>)}
  </div></article>
}
