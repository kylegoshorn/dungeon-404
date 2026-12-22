import type {Queryable,Row} from '../db.ts'
import {autoClass,type AutoChoice} from './current-period.ts'

export type ClassChoice={cls:Row|null;mode:'auto'|'manual'|'fallback';auto:AutoChoice;changed:boolean}
/** Teach Live / CFU / Broadcast class selection.
 *  - `?c=X`            : manual override (the teacher chose X).
 *  - `?c=X&auto=1`     : automatic, pinned to X when the page opened. If the schedule has moved on, `changed` is true
 *                        and the page offers the switch; it never switches an open page by itself.
 *  - no `c`            : automatic now (the class in session, else the next class today), else `fallback`. */
export async function chooseClass(q:Queryable,classes:Row[],sp:{c?:string;auto?:string},fallback:()=>Promise<Row|null>,now=new Date()):Promise<ClassChoice>{
 const auto=await autoClass(q,classes,now)
 const wanted=sp.c?classes.find(c=>String(c.id)===sp.c)??null:null
 if(wanted&&sp.auto!=='1')return {cls:wanted,mode:'manual',auto,changed:false}
 if(wanted)return {cls:wanted,mode:'auto',auto,changed:!!auto.row&&String(auto.row.id)!==String(wanted.id)&&auto.state==='in session'}
 if(auto.row)return {cls:auto.row,mode:'auto',auto,changed:false}
 return {cls:await fallback(),mode:'fallback',auto,changed:false}
}
