import type {Queryable,Row} from '../db.ts'
import {pickClass} from '../teacher-data.ts'
import {autoClass} from './current-period.ts'
/** Projector pages: an explicit `?c=` always wins (the projector remote sends it, so a running CFU or timer never
 *  moves); without one, the class in session from the authoritative schedule, else the teacher's last class. */
export async function displayClass(q:Queryable,classes:Row[],c?:string|null){
 if(c)return pickClass(classes,c)
 const a=await autoClass(q,classes)
 return a.state==='in session'&&a.row?a.row as Row&{id:string}:pickClass(classes,null)
}
