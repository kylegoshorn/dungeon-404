import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms,pickClass} from '@/lib/teacher-data'
import {lessonsReady} from '@/lib/classroom/lessons'
import {LessonsClient} from './client'
import './lessons.css'
export async function LessonsView({searchParams, embedded = false}:{searchParams:Promise<{c?:string;grade?:string}>; embedded?: boolean}){
 const user=await requireStaff(),db=await getDb(),params=await searchParams,classes=await staffClassrooms(db,user)
 const byGrade=params.grade && !params.c ? classes.filter(c=>c.campaign_grade===params.grade) : classes
 const cls=await pickClass(byGrade,params.c)
 if(!cls)return <p>No authorized classroom.</p>
 if(!await lessonsReady(db))return <div className="stack"><h1>Lesson Library</h1><p className="notice warn">Unavailable · migration 007_lesson_library.sql requires approval and application. Existing classroom tools remain available.</p></div>
 const [templates,cfu,[current]]=await Promise.all([db.query('select * from lesson_templates where owner_id=$1 and grade=$2 order by week,lesson_number,instructional_day',[user.id,cls.campaign_grade]),db.query('select id,lesson_number,lesson_title from cfu_lessons where grade=$1 and not archived order by lesson_number',[Number(cls.campaign_grade[0])]),db.query('select * from classroom_lessons where classroom_id=$1',[cls.id])])
 return <div className="stack">{embedded?<p className="muted">Edits here change <strong>{cls.name}</strong>’s display only. The curriculum and lesson templates stay unchanged unless you choose “Save template changes” or “Save as new template”.</p>:<header><div className="kicker">{cls.name} · classroom-specific pacing</div><h1>Lesson Library &amp; Today’s Lesson</h1><p className="muted">Reusable teaching plans, one classroom draft, one explicit publish. <a href={'/teacher/pacing?c='+cls.id}>Today’s paced lesson for this class →</a></p></header>}<LessonsClient key={cls.id} classroomId={cls.id} grade={cls.campaign_grade} templates={templates} cfu={cfu} current={current??null}/></div>
}
