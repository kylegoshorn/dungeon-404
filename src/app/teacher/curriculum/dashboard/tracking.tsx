'use client'
import {useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {pacingAction,missedDayAction} from '@/app/actions/curriculum'
export type TrackingClass={id:string;label:string;grade:string;version:number;total:number;completed:number;behind:number;ahead:number;flex:number;overflow:number;rows:{id:string;label:string;date:string|null;status:string;published:boolean}[]}
type MissedPreview={results:{id:string;version:number;changes:{id:string;label:string;before:string|null;after:string|null}[];warnings:string[];overflow:number}[];bellSchedule:boolean}
const fmt=(d:string|null)=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'}):'Unscheduled'
export function CurriculumTracking({classes,day,today}:{classes:TrackingClass[];day:string;today:string}){
 const router=useRouter(),[busy,start]=useTransition(),[msg,setMsg]=useState<{text:string;error?:boolean}|null>(null)
 const [date,setDate]=useState(day),[reason,setReason]=useState<'closure'|'teacher-absence'>('closure'),[ids,setIds]=useState(classes.map(c=>c.id)),[preview,setPreview]=useState<MissedPreview|null>(null)
 const grades=['6th','7th','8th'].filter(g=>classes.some(c=>c.grade===g))
 const todayRows=classes.flatMap(c=>c.rows.filter(r=>r.date===day&&r.status!=='skipped').map(r=>({c,r})))
 const complete=(c:TrackingClass,r:TrackingClass['rows'][number])=>{
  if(day>today||r.status!=='planned'||!confirm('Mark '+r.label+' complete for '+c.label+' on '+fmt(day)+'? Only confirm if you actually taught this lesson.'))return
  start(async()=>{try{
   const result=await pacingAction(c.id,{op:'complete',id:r.id,on:day},{apply:true,version:c.version})
   setMsg(result.ok?{text:'Lesson marked complete for '+c.label+'.'}:{text:result.error,error:true})
   if(result.ok){setPreview(null);router.refresh()}
  }catch{setMsg({text:'Could not confirm the save. Refresh and check progress.',error:true})}})
 }
 function missed(apply:boolean){if(!ids.length||!date||(apply&&!preview))return;start(async()=>{try{
  const r=await missedDayAction({date,reason,classroomIds:ids,apply,versions:apply?preview!.results.map(x=>({id:x.id,version:x.version})):[]})
  if(!r.ok){setMsg({text:r.error,error:true});return}
  if(apply){setPreview(null);setMsg({text:'Missed day saved for '+ids.length+' class plans.'});router.refresh()}else{setPreview(r.data as MissedPreview);setMsg(null)}
 }catch{setMsg({text:'Unable to confirm the change. Refresh before retrying.',error:true})}})}
 return <section className="panel stack curriculum-tracking">
  <div className="row wrap"><h2>Instructional progress</h2><span className="muted small">Completion is confirmed by you, not by publishing the display.</span></div>
  <div className="track-grades">{grades.map(g=>{
   const cs=classes.filter(c=>c.grade===g),total=cs.reduce((n,c)=>n+c.total,0),done=cs.reduce((n,c)=>n+c.completed,0),behind=cs.reduce((n,c)=>n+c.behind,0),ahead=cs.reduce((n,c)=>n+c.ahead,0)
   return <article key={g} className="track-card"><strong>{g} Grade</strong><div className="track-big">{done}/{total}</div><small>Class-period lesson entries completed</small><progress max={total||1} value={done} aria-label={g+' completion'}/><strong className={behind?'track-warn':'track-good'}>{behind?behind+' overdue entries':ahead?ahead+' completed ahead':'On track'}</strong><small>{cs.map(c=>c.label+': '+(c.behind?c.behind+' behind':c.ahead?c.ahead+' ahead':'on track')).join(' · ')}</small></article>
  })}</div>
  <h2>{day===today?'Today’s teaching checklist':'Teaching checklist · '+fmt(day)}</h2>
  <p className="small muted">Check off the lesson actually taught. If you taught a different day from the plan, open class pacing and complete the correct entry instead.</p>
  {!todayRows.length&&<p className="muted">No lessons planned for this date.</p>}
  {todayRows.map(({c,r})=><label key={r.id} className="track-check"><input type="checkbox" checked={r.status==='completed'} disabled={busy||r.status!=='planned'||day>today} onChange={()=>complete(c,r)}/><span><strong>{c.label}</strong><small>{r.label}</small></span><span className={r.status==='completed'?'track-good':'muted'}>{r.status==='completed'?'Complete':r.published?'Published · not complete':'Planned'}</span></label>)}
  {classes.some(c=>c.behind>0)&&<details><summary>Earlier unfinished lessons</summary>{classes.flatMap(c=>c.rows.filter(r=>r.status==='planned'&&r.date&&r.date<day).map(r=><div className="track-check" key={r.id}><span><strong>{c.label} · {fmt(r.date)}</strong><small>{r.label}</small></span><Link href={'/teacher/pacing?c='+c.id+'&d='+r.date}>Review / complete →</Link></div>))}</details>}
  <hr/><h2 id="missed-days" style={{scrollMarginTop:100}}>Adjust instructional days</h2>
  <div className="row wrap"><label>Date<input type="date" value={date} disabled={busy} onChange={e=>{setDate(e.target.value);setPreview(null)}}/></label><label>Reason<select value={reason} disabled={busy} onChange={e=>{setReason(e.target.value as typeof reason);setPreview(null)}}><option value="closure">School closure / snow day</option><option value="teacher-absence">Teacher absence · lesson not taught</option></select></label></div>
  <div className="row wrap"><button type="button" className="btn ghost sm" disabled={busy} onClick={()=>{setIds(classes.map(c=>c.id));setPreview(null)}}>All classes with plans</button>{grades.map(g=><button type="button" className="btn ghost sm" disabled={busy} key={g} onClick={()=>{setIds(classes.filter(c=>c.grade===g).map(c=>c.id));setPreview(null)}}>{g} grade</button>)}</div>
  <div className="track-select">{classes.map(c=><label key={c.id} className="track-choice"><input type="checkbox" checked={ids.includes(c.id)} disabled={busy} onChange={e=>{setIds(x=>e.target.checked?[...x,c.id]:x.filter(id=>id!==c.id));setPreview(null)}}/>{c.label}</label>)}</div>
  <p className="small muted">{reason==='closure'?'School closure shifts movable lessons and sets No school for selected classes with configured Bell Work schedules.':'Teacher absence shifts movable lessons only. If a substitute teaches the lesson, mark it complete instead. Bell Work settings are unchanged.'} Published and completed records are preserved. Existing Bell Work sessions retain their deadlines. Classes without plans are not included.</p>
  <div className="row wrap"><button className="btn primary" type="button" disabled={busy||!date||!ids.length} onClick={()=>missed(false)}>Preview {ids.length} class {ids.length===1?'plan':'plans'}</button><Link className="btn ghost" href="/teacher/pacing">Repeat, postpone, makeup or skip a lesson →</Link></div>
  {preview&&<div className="panel stack"><h3>Review changes · {fmt(date)}</h3>{preview.results.map(p=><details key={p.id} open><summary>{classes.find(c=>c.id===p.id)?.label} · {p.changes.length} dates changed{p.overflow?' · '+p.overflow+' unscheduled':''}</summary>{p.warnings.map((w,i)=><p key={i} className="notice warn">{w}</p>)}{p.changes.length?<ul className="changes">{p.changes.map(ch=><li key={ch.id}>{ch.label}: {fmt(ch.before)} → {fmt(ch.after)}</li>)}</ul>:<p className="muted">No lesson dates change.</p>}</details>)}<p className="small muted">{preview.bellSchedule?'The selected school-day settings will also be updated.':'Bell Work settings will not change.'}</p><div className="row"><button type="button" className="btn primary" disabled={busy} onClick={()=>missed(true)}>Apply missed day</button><button type="button" className="btn ghost" disabled={busy} onClick={()=>setPreview(null)}>Cancel</button></div></div>}
  {msg&&<p role="status" className={msg.error?'notice err':'notice ok'}>{msg.text}</p>}
 </section>
}
