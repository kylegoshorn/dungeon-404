'use server'
import { actionError } from '@/lib/action-error'
import { assertRole } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { setClassroomQuiet } from '@/lib/classroom-presentation'
import { revalidatePath } from 'next/cache'
export async function quietAction(form:FormData){
 const user=await assertRole('teacher','admin'),db=await getDb()
 await db.tx(q=>setClassroomQuiet(q,user,String(form.get('classroom')),form.get('quiet')==='true'))
 revalidatePath('/teacher')
}

// Master sound control (toolbar). Read only when the teacher opens the control: no polling.
export async function audioStatusAction(){
 try{
  const user=await assertRole('teacher','admin'),db=await getDb()
  const {staffClassrooms}=await import('@/lib/teacher-data'),{classroomAudio}=await import('@/lib/classroom/audio'),{presentationReady}=await import('@/lib/classroom-presentation')
  if(!await presentationReady(db))return {ok:false as const,error:'Classroom sound control needs migration 006.'}
  const classes=await staffClassrooms(db,user)
  return {ok:true as const,classes:await Promise.all(classes.map(async c=>({id:String(c.id),mode:await classroomAudio(db,String(c.id))})))}
 }catch(e){return {ok:false as const,error:actionError(e, 'Unavailable')}}
}
export async function audioAction(classroomIds:string[],mode:string){
 try{
  const user=await assertRole('teacher','admin'),db=await getDb()
  const {setClassroomAudio}=await import('@/lib/classroom/audio')
  const r=await db.tx(q=>setClassroomAudio(q,user,classroomIds,mode))
  revalidatePath('/teacher')
  return {ok:true as const,...r}
 }catch(e){return {ok:false as const,error:actionError(e, 'Unable to save')}}
}
