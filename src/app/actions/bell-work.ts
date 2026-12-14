'use server'
import {assertRole} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {openBell,saveSchedule,submitBell} from '@/lib/bell-work/server'
import {revalidatePath} from 'next/cache'
export async function bellAction(action:string,payload:any){try{
 const user=await assertRole(action==='submit'?'student':'teacher',...(action==='submit'?[]:['admin'] as ('admin')[])),db=await getDb()
 const result=await db.tx(async q=>{
 if(action==='open')return openBell(q,user,payload.classroomId,payload.day)
 if(action==='schedule')return saveSchedule(q,user,payload.classroomId,payload.config)
 if(action==='submit')return submitBell(q,user,payload.sessionId,payload.response,payload.revision)
 throw Error('Unknown Bell Work action')})
 revalidatePath('/teacher/bell-work');return {ok:true as const,result:JSON.parse(JSON.stringify(result??null))}
 }catch(e){return {ok:false as const,error:e instanceof Error?e.message:'Unable to save'}}}
