'use server'
import {assertRole} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {saveLesson,saveDisplay,publishDisplay} from '@/lib/classroom/lessons'
import {revalidatePath} from 'next/cache'
import {publishWithBell} from '@/lib/bell-work/server'
export async function lessonAction(action:string,payload:any){
 try{const user=await assertRole('teacher','admin'),db=await getDb();const result=await db.tx(async q=>{
 if(action==='template')return saveLesson(q,user,payload.lesson,payload.id,payload.version)
 if(action==='import'){if(!Array.isArray(payload)||!payload.length||payload.length>100)throw Error('Import 1–100 templates');const rows=[];for(const l of payload)rows.push(await saveLesson(q,user,l));return {count:rows.length}}
 if(action==='draft')return saveDisplay(q,user,payload.classroomId,payload.mode,payload.lesson,payload.templateId,payload.version)
 if(action==='publish')return publishDisplay(q,user,payload.classroomId,payload.version)
 if(action==='publish-bell')return publishWithBell(q,user,payload.classroomId,payload.version,payload.day)
 throw Error('Unknown action')});revalidatePath('/teacher/lessons');revalidatePath('/display/lesson');revalidatePath('/teacher/bell-work');return {ok:true as const,result:JSON.parse(JSON.stringify(result??null))}
 }catch(e){return {ok:false as const,error:e instanceof Error?e.message:'Unable to save'}}
}
