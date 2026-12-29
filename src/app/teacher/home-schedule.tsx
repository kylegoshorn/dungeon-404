'use client'
import {useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {bellAction} from '@/app/actions/bell-work'
import {DAY_KINDS,DAY_LABEL,dayKindOf,withDayKind,bellPreview,closureNotice,tooEarlyNotice,type DayKind} from '@/lib/bell-work/school-day-model'

export type HomeDayClass={id:string;label:string;config:unknown|null;holidays:string[];session:{opensAt:string;deadline:string;closesAt:string}|null}
const time=(iso:string)=>new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Indiana/Indianapolis'})
function currentKind(classes:HomeDayClass[],day:string):DayKind|''{
 try{const kinds=[...new Set(classes.filter(c=>c.config).map(c=>dayKindOf(c.config,day)))];return kinds.length===1?kinds[0]:''}catch{return ''}
}
export function HomeSchedule({day,dateLabel,schedule,classes}:{day:string;dateLabel:string;schedule:string;classes:HomeDayClass[]}){
 const router=useRouter(),[draft,setDraft]=useState<DayKind|null>(null),[expanded,setExpanded]=useState(false),[pending,start]=useTransition(),[msg,setMsg]=useState<{text:string;error?:boolean}|null>(null)
 const configured=classes.filter(c=>c.config),current=currentKind(classes,day),chosen=draft??current
 const rows=classes.map(c=>{
  if(!c.config)return {id:c.id,label:c.label,text:'No configured written Bell Work times',valid:true,session:c.session}
  try{
   const config=chosen?withDayKind(c.config,day,chosen):c.config
   const p=bellPreview(config,day,c.holidays)
   return {id:c.id,label:c.label,text:p.ok?'Bell '+time(p.bell)+' · on time until '+time(p.deadline)+' · late until '+time(p.closesAt):p.reason,valid:true,session:c.session}
  }catch(e){return {id:c.id,label:c.label,text:e instanceof Error?e.message:'Invalid schedule',valid:false,session:c.session}}
 })
 const frozen=rows.filter(r=>r.session)
 const weekday=new Date(day+'T12:00:00Z').getUTCDay()
 const automaticRows=configured.map(c=>{try{return bellPreview(withDayKind(c.config,day,'automatic'),day,c.holidays)}catch{return null}})
 const automaticLabel=automaticRows.length&&automaticRows.every(p=>p&&!p.ok&&p.reason==='No instruction scheduled on this date')?'No school':weekday===3?'Wednesday late start':weekday===0||weekday===6?'No school':'Standard school day'
 const optionLabel=(k:DayKind)=>k==='automatic'?'Automatic · '+automaticLabel:k==='wednesday'?'Late start (Wednesday schedule)':k==='normal'?'Standard school day':DAY_LABEL[k]
 const dirty=draft!==null&&draft!==current
 function save(){
  if(!chosen||!configured.length||rows.some(r=>!r.valid))return
  if(frozen.length&&!confirm(chosen==='none'?'Prepared Bell Work that has not opened is taken back, so nobody owes it. It returns if you open the day again. Bell Work that already opened stays. Apply No school for today?':'Bell Work that has not opened yet moves to the new times. Bell Work that already opened keeps its original times. Apply this schedule for today?'))return
  start(async()=>{try{
   const r=await bellAction('school-day',{classroomIds:configured.map(c=>c.id),day,kind:chosen,todayOnly:true,expected:configured.map(c=>({id:c.id,config:c.config}))})
   if(!r.ok){setMsg({text:r.error,error:true});return}
   setDraft(null);setMsg({text:'Schedule saved for today. '+(chosen==='none'?'':(()=>{const moved=((r.result??[]) as {moved?:boolean;name:string}[]).filter(x=>x.moved).map(x=>x.name),kept=frozen.length-moved.length;return [moved.length?'Moved to the new times: '+moved.join(', ')+'.':'',kept>0?'Bell Work that already opened, or did not change, kept its times.':'',frozen.length?'':'New Bell Work sessions will use the selected times.'].filter(Boolean).join(' ')})())+closureNotice((r.result??[]) as Parameters<typeof closureNotice>[0],chosen)+tooEarlyNotice((r.result??[]) as {name:string;tooEarly?:number;closed?:number}[])});router.refresh()
  }catch{setMsg({text:'Could not confirm the save. Refresh and check the schedule.',error:true})}})
 }
 return <section className="home-schedule home-schedule-editor" aria-label="Today's schedule">
  <div className="home-schedule-row"><div><strong>Today's schedule</strong> <small>· {dateLabel}</small><p className="home-schedule-status">Current: <span>{schedule}</span></p></div>
   <div className="home-schedule-actions"><label className="home-schedule-label">School day<select aria-label="Today's school schedule" value={chosen} disabled={pending||!configured.length} onChange={e=>{setDraft(e.target.value as DayKind);setExpanded(true);setMsg(null)}}>
    {!current&&<option value="" disabled>{configured.length?'Mixed schedules — choose one':'Schedule not configured'}</option>}
    {DAY_KINDS.map(k=><option key={k} value={k}>{optionLabel(k)}</option>)}
   </select></label><button type="button" className="btn primary" disabled={pending||!dirty||rows.some(r=>!r.valid)||!configured.length} onClick={save}>{pending?'Saving…':'Apply today'}</button></div>
  </div>
  <div className="row wrap"><button type="button" className="btn sm ghost" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>{expanded?'Hide bell times':'Verify bell times'}</button><Link className="btn sm ghost" href="/teacher/curriculum/dashboard#missed-days">Closure / pacing changes →</Link>{dirty&&<><small className="home-schedule-warning">Unsaved selection</small><button type="button" className="btn sm ghost" disabled={pending} onClick={()=>{setDraft(null);setMsg(null)}}>Cancel</button></>}</div>
  {expanded&&<div className="home-schedule-preview"><p className="small muted">{dirty?'Preview of the selected schedule. Apply today to save.':'Review your configured Bell Work schedule.'} All times are Indiana local time.</p>
   {rows.map(r=><div className="home-schedule-period" key={r.id}><strong>{r.label}</strong><div>{r.text}{r.session&&<p className="home-schedule-warning">Prepared now: on time until {time(r.session.deadline)} · late until {time(r.session.closesAt)}</p>}</div></div>)}
   {frozen.length>0&&<p className="home-schedule-warning">{chosen==='none'?'Prepared Bell Work is taken back unless it has already opened. It returns if you open the day again.':'Prepared Bell Work moves to the new times unless it has already opened.'}</p>}
   <p className="small muted">Automatic follows the configured weekday and holiday calendar. Delays must be selected by you; this is not a live district closure feed. Overrides apply only to today. No school blocks new written Bell Work sessions on this date; use Closure / pacing changes to reschedule planned lessons separately.</p>
  </div>}
  {msg&&<p className={msg.error?'notice err':'notice ok'} role="status">{msg.text} {msg.text.includes("updated in another tab")&&<button type="button" className="btn ghost" onClick={()=>window.location.reload()}>Reload schedule</button>}</p>}
 </section>
}
