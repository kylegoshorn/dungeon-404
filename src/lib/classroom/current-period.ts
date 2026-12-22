import type {Queryable,Row} from '../db.ts'
import {classSchedule} from '../bell-work/school-day.ts'
import {bellPreview} from '../bell-work/school-day-model.ts'
import {schoolDate} from '../season/calendar.ts'

/** The one authoritative answer to "which class meets when, today" (America/Indiana/Indianapolis). Each class's
 *  configured schedule (standard / Wednesday / two-hour delay / custom types, dated overrides and no-school days),
 *  the active season calendar and the quarter's days off are combined by bellPreview; an opened Bell Work session
 *  keeps the times it was opened with. Used by Teach Live, CFU, Broadcast, the teacher home and the displays. */
export type PeriodWindow={row:Row;id:string;start:number;end:number;type:string}
export async function periodWindows(q:Queryable,classes:Row[],now=new Date()):Promise<PeriodWindow[]>{
 const day=schoolDate(now),out:PeriodWindow[]=[]
 const [ready]=await q.query("select to_regclass('public.bell_sessions') is not null as bell,to_regclass('public.season_calendars') is not null as calendar,to_regclass('public.pacing_plans') is not null as pacing")
 if(!ready.bell)return out
 for(const c of classes){
  const config=await classSchedule(q,c as never);if(!config)continue
  const [calendar]=ready.calendar?await q.query("select sc.config from season_calendars sc join seasons s on s.id=sc.season_id and s.status='active' where sc.grade=$1",[c.campaign_grade]):[]
  const [quarter]=ready.pacing?await q.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1',[c.id]):[]
  const preview=bellPreview(config,day,[...(calendar?.config?.holidays??[]),...(quarter?.days_off??[])]);if(!preview.ok)continue
  const [session]=await q.query('select deadline,closes_at from bell_sessions where classroom_id=$1 and instructional_date=$2',[c.id,day])
  const start=session?new Date(session.deadline).getTime()-180000:Date.parse(preview.bell)
  const end=session?new Date(session.closes_at).getTime():Date.parse(preview.closesAt)
  out.push({row:c,id:String(c.id),start,end,type:preview.type})
 }
 return out.sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id))
}

/** A unique period active at this instant. Never guess for an unconfigured class or overlap. */
export async function currentPeriod(q:Queryable,classes:Row[],now=new Date()){
 const active=(await periodWindows(q,classes,now)).filter(w=>now.getTime()>=w.start&&now.getTime()<w.end)
 return active.length===1?active[0].row:null
}

export type AutoChoice={row:Row|null;state:'in session'|'next'|'overlap'|'none';start:string|null;end:string|null;type:string|null}
/** Automatic class selection: the class in session; between periods the next class today; never a guess when two
 *  classes overlap or nothing is scheduled (the caller then keeps the teacher's last choice or asks). */
export async function autoClass(q:Queryable,classes:Row[],now=new Date()):Promise<AutoChoice>{
 const w=await periodWindows(q,classes,now),t=now.getTime()
 const active=w.filter(x=>t>=x.start&&t<x.end)
 const pack=(x:PeriodWindow,state:AutoChoice['state']):AutoChoice=>({row:x.row,state,start:new Date(x.start).toISOString(),end:new Date(x.end).toISOString(),type:x.type})
 if(active.length===1)return pack(active[0],'in session')
 if(active.length>1)return {row:null,state:'overlap',start:null,end:null,type:null}
 const next=w.find(x=>x.start>t)
 return next?pack(next,'next'):{row:null,state:'none',start:null,end:null,type:null}
}
