'use server'
import { actionError, BELL_SIGNED_OUT } from '@/lib/action-error'
import {excuseBatch,undoExcuseBatch,attendanceAction,undoAttendanceAction,nonBellAttendanceAction,undoNonBellAttendanceAction,checkIn,finalizeRecap} from '@/lib/bell-work/attendance'
import {assertRole} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {openBell,saveSchedule,submitBell} from '@/lib/bell-work/server'
import {revalidatePath} from 'next/cache'
import {schoolDate} from '@/lib/season/calendar'
import {setSchoolDay} from '@/lib/bell-work/school-day'
import {applyEnrollmentReview} from '@/lib/bell-work/enrollment-review'
export async function bellAction(action:string,payload:any){try{
 const user=await assertRole(['submit','checkin'].includes(action)?'student':'teacher',...(['submit','checkin'].includes(action)?[]:['admin'] as ('admin')[])),db=await getDb()
 const result=await db.tx(async q=>{
 if(action==='open')return openBell(q,user,payload.classroomId,payload.day)
 if(action==='school-day'){if(payload.todayOnly===true&&payload.day!==schoolDate(new Date()))throw Error('The school date changed. Refresh before saving today’s schedule.');if(!Array.isArray(payload.expected))throw Error('Refresh the schedule before saving.');return setSchoolDay(q,user,payload.classroomIds,payload.day,payload.kind,payload.expected)}
 if(action==='schedule')return saveSchedule(q,user,payload.classroomId,payload.config,payload.expected)
 if(action==='attendance')return attendanceAction(q,user,payload)
 if(action==='attendance-undo')return undoAttendanceAction(q,user,payload)
 if(action==='excuse-batch')return excuseBatch(q,user,payload)
 if(action==='excuse-batch-undo')return undoExcuseBatch(q,user,payload)
 if(action==='non-bell-attendance')return nonBellAttendanceAction(q,user,payload)
 if(action==='non-bell-attendance-undo')return undoNonBellAttendanceAction(q,user,payload)
 if(action==='enrollment')return applyEnrollmentReview(q,user,payload)
 if(action==='recap')return finalizeRecap(q,user,payload.sessionId,payload.finalize)
 if(action==='checkin')return checkIn(q,user,payload.sessionId,payload.reason)
 if(action==='submit'){if(typeof payload.question!=='string')throw Error('Refresh the page before submitting Bell Work.');return submitBell(q,user,payload.sessionId,payload.response,payload.revision,payload.question)}
 throw Error('Unknown Bell Work action')})
 revalidatePath('/teacher/bell-work');if(action==='school-day'){revalidatePath('/teacher');revalidatePath('/teacher/display');revalidatePath('/teacher/bell-display')}return {ok:true as const,result:JSON.parse(JSON.stringify(result??null))}
 }catch(e){return {ok:false as const,error:actionError(e,'Unable to save',action==='submit'?BELL_SIGNED_OUT:undefined)}}}
