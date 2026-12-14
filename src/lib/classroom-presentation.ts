import type { Queryable } from './db.ts'
import type { SessionUser } from './auth.ts'
import { assertClassroom } from './access.ts'
import { audit } from './game/engine.ts'
export async function presentationReady(q:Queryable){
 const [r]=await q.query("select to_regclass('public.classroom_presentation') is not null as ok")
 return Boolean(r.ok)
}
export async function classroomQuiet(q:Queryable,classroomId:string){
 if(!await presentationReady(q))return false
 const [r]=await q.query('select quiet from classroom_presentation where classroom_id=$1',[classroomId])
 return Boolean(r?.quiet)
}
export async function setClassroomQuiet(q:Queryable,user:SessionUser,classroomId:string,quiet:boolean){
 if(!['teacher','admin'].includes(user.role))throw Error('Staff authorization required')
 await assertClassroom(q,user,classroomId)
 if(typeof quiet!=='boolean')throw Error('Invalid quiet setting')
 if(!await presentationReady(q))throw Error('Migration 006_classroom_quiet.sql required')
 await q.query(`insert into classroom_presentation(classroom_id,quiet,updated_by) values($1,$2,$3) on conflict(classroom_id) do update set quiet=excluded.quiet,updated_by=excluded.updated_by,updated_at=now()`,[classroomId,quiet,user.id])
 await audit(q,user.id,'classroom.quiet','classroom',classroomId,{quiet})
}
