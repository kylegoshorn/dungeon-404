import {lessonInput,publicLesson,rowLesson} from './lesson-model.ts'
export {lessonInput,lessonBody,publicLesson,rowLesson} from './lesson-model.ts'
export type {LessonInput} from './lesson-model.ts'
import type {Queryable} from '../db.ts'
import type {SessionUser} from '../auth.ts'
import {assertClassroom,assertGrade} from '../access.ts'
import {audit} from '../game/engine.ts'
export async function lessonsReady(q:Queryable){const [r]=await q.query("select to_regclass('public.lesson_templates') is not null and to_regclass('public.classroom_lessons') is not null as ok");return Boolean(r.ok)}
export function staff(user:SessionUser){if(!['teacher','admin'].includes(user.role))throw Error('Staff authorization required')}
export async function saveLesson(q:Queryable,user:SessionUser,raw:unknown,id?:string,version?:number){
 staff(user);const l=lessonInput.parse(raw);await assertGrade(q,user,l.grade)
 if(l.cfuLessonId){const [cfu]=await q.query('select grade from cfu_lessons where id=$1 and not archived',[l.cfuLessonId]);if(!cfu||cfu.grade!==Number(l.grade[0]))throw Error('CFU lesson must match the grade')}
 const args=[l.grade,l.course,l.week,l.lessonNumber,l.instructionalDay,l.title,l.cfuLessonId,JSON.stringify(l.body)]
 const [row]=id?await q.query(`update lesson_templates set grade=$1,course=$2,week=$3,lesson_number=$4,instructional_day=$5,title=$6,cfu_lesson_id=$7,body=$8::jsonb,version=version+1,updated_at=now() where id=$9 and owner_id=$10 and version=$11 returning *`,[...args,id,user.id,version]):await q.query(`insert into lesson_templates(grade,course,week,lesson_number,instructional_day,title,cfu_lesson_id,body,owner_id) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) returning *`,[...args,user.id])
 if(!row)throw Error('Template changed or is not yours. Reload before saving.')
 await audit(q,user.id,'lesson.save','lesson',row.id,{version:row.version});return row
}
/** `schedule` (Sprint 18): the week a paced lesson actually falls in for this class, which may differ from the template's. */
export async function saveDisplay(q:Queryable,user:SessionUser,classroomId:string,mode:string,raw:unknown,templateId:string|null,version:number,schedule?:{week?:number}){
 staff(user);const cls=await assertClassroom(q,user,classroomId)
 if(!['automatic','customized','manual'].includes(mode))throw Error('Invalid display mode')
 let l=lessonInput.parse(raw)
 if(mode!=='manual'){
  const [t]=await q.query('select * from lesson_templates where id=$1 and owner_id=$2',[templateId,user.id]);if(!t)throw Error('Template unavailable')
  if(mode==='automatic')l=rowLesson(t)
  if(schedule?.week&&schedule.week>=1&&schedule.week<=9)l={...l,week:schedule.week}
 }
 if(l.grade!==cls.campaign_grade)throw Error('Lesson grade must match the enrolled classroom')
 await q.query("select pg_advisory_xact_lock(hashtextextended('lesson-display:'||$1,0))",[classroomId])
 const [old]=await q.query('select version from classroom_lessons where classroom_id=$1',[classroomId])
 if((old?.version??0)!==version)throw Error('Display changed. Reload before saving.')
 const [saved]=await q.query(`insert into classroom_lessons(classroom_id,template_id,mode,draft,updated_by) values($1,$2,$3,$4::jsonb,$5) on conflict(classroom_id) do update set template_id=excluded.template_id,mode=excluded.mode,draft=excluded.draft,updated_by=excluded.updated_by,version=classroom_lessons.version+1 returning version`,[classroomId,mode==='manual'?null:templateId,mode,JSON.stringify(l),user.id])
 await audit(q,user.id,'lesson.display-draft','classroom',classroomId,{mode});return {version:saved.version,draft:l}
}
export async function publishDisplay(q:Queryable,user:SessionUser,classroomId:string,version:number){
 staff(user);await assertClassroom(q,user,classroomId)
 await q.query("select pg_advisory_xact_lock(hashtextextended('lesson-display:'||$1,0))",[classroomId])
 const [r]=await q.query('select * from classroom_lessons where classroom_id=$1 for update',[classroomId])
 if(!r||r.version!==version)throw Error('Display changed. Preview the latest saved draft.')
 await q.query('update classroom_lessons set published=$2::jsonb,published_source=$3::jsonb,published_at=now(),version=version+1 where classroom_id=$1',[classroomId,JSON.stringify(publicLesson(lessonInput.parse(r.draft))),JSON.stringify(lessonInput.parse(r.draft))])
 await audit(q,user.id,'lesson.publish','classroom',classroomId,{version})
}
