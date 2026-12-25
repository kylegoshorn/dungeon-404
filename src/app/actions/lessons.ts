'use server'
import { actionError } from '@/lib/action-error'
import {assertRole} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {saveLesson,saveDisplay,publishDisplay} from '@/lib/classroom/lessons'
import {revalidatePath} from 'next/cache'
import {publishLesson} from '@/lib/bell-work/server'
import {saveQuickDisplay,markWritten} from '@/lib/classroom/quick-display'
import {schoolDate} from '@/lib/season/calendar'
export async function lessonAction(action:string,payload:any){
 try{const user=await assertRole('teacher','admin'),db=await getDb();const result=await db.tx(async q=>{
 if(action==='template')return saveLesson(q,user,payload.lesson,payload.id,payload.version)
 if(action==='import'){if(!Array.isArray(payload)||!payload.length||payload.length>100)throw Error('Import 1–100 templates');const rows=[];for(const l of payload)rows.push(await saveLesson(q,user,l));return {count:rows.length}}
 if(action==='draft')return saveDisplay(q,user,payload.classroomId,payload.mode,payload.lesson,payload.templateId,payload.version)
 if(action==='publish')return publishDisplay(q,user,payload.classroomId,payload.version)
 // Customize Display: save + show on the projector for each chosen class. Never opens Bell Work.
 if(action==='quick')return saveQuickDisplay(q,user,payload.targets,payload.fields)
 // Separate and explicit: save, then open today's written Bell Work session for each chosen class (server date).
 if(action==='quick-bell'){const saved=await saveQuickDisplay(q,user,payload.targets,payload.fields),day=schoolDate(new Date()),out=[];for(const s of saved){const m=await markWritten(q,user,s.classroomId,s.version);out.push({...s,...await publishLesson(q,user,s.classroomId,m.version,day)})}return out}
 if(action==='publish-bell')return publishLesson(q,user,payload.classroomId,payload.version,payload.day)
 throw Error('Unknown action')});revalidatePath('/teacher/lessons');revalidatePath('/display/lesson');revalidatePath('/teacher/bell-work');revalidatePath('/teacher/bell-display');return {ok:true as const,result:JSON.parse(JSON.stringify(result??null))}
 }catch(e){return {ok:false as const,error:actionError(e, 'Unable to save')}}
}
