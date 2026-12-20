import type {Queryable,Row} from '../db.ts'
import {classSchedule} from '../bell-work/school-day.ts'
import {bellPreview} from '../bell-work/school-day-model.ts'
import {schoolDate} from '../season/calendar.ts'

/** A unique period active at this instant. Never guess for an unconfigured class or overlap. */
export async function currentPeriod(q:Queryable,classes:Row[],now=new Date()){
 const day=schoolDate(now),active:Row[]=[]
 const [ready]=await q.query("select to_regclass('public.bell_sessions') is not null as bell,to_regclass('public.season_calendars') is not null as calendar,to_regclass('public.pacing_plans') is not null as pacing")
 if(!ready.bell)return null
 for(const c of classes){
  const config=await classSchedule(q,c as never);if(!config)continue
  const [calendar]=ready.calendar?await q.query("select sc.config from season_calendars sc join seasons s on s.id=sc.season_id and s.status='active' where sc.grade=$1",[c.campaign_grade]):[]
  const [quarter]=ready.pacing?await q.query('select cq.days_off from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1',[c.id]):[]
  const preview=bellPreview(config,day,[...(calendar?.config?.holidays??[]),...(quarter?.days_off??[])]);if(!preview.ok)continue
  const [session]=ready.bell?await q.query('select deadline,closes_at from bell_sessions where classroom_id=$1 and instructional_date=$2',[c.id,day]):[]
  let start:number,end:number
  if(session){start=new Date(session.deadline).getTime()-180000;end=new Date(session.closes_at).getTime()}
  else{
   start=Date.parse(preview.bell);end=Date.parse(preview.closesAt)
  }
  if(now.getTime()>=start&&now.getTime()<end)active.push(c)
 }
 return active.length===1?active[0]:null
}
