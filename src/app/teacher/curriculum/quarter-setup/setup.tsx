'use client'
import {useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import {quarterCalendarAction} from '@/app/actions/curriculum'

type Quarter={id:string;name:string;start:string;end:string;days_off:string[]}
type Preview={token:string;days:number;results:{name:string;grade:string;capacity:number;overflow:number;changes:{id:string;label:string;before:string|null;after:string|null}[]}[]}
function Editor({quarter}:{quarter:Quarter}){
 const router=useRouter(),[start,setStart]=useState(quarter.start),[end,setEnd]=useState(quarter.end),[off,setOff]=useState(quarter.days_off),[date,setDate]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[msg,setMsg]=useState(''),[busy,transition]=useTransition()
 const invalidate=()=>{setPreview(null);setMsg('')}
 const submit=(apply:boolean)=>transition(async()=>{
  setMsg('')
  try{
   const result=await quarterCalendarAction({id:quarter.id,start,end,daysOff:off,apply,token:apply?preview?.token:undefined})
   if(!result.ok){setMsg(result.error);setPreview(null);return}
   if(apply){setPreview(null);setMsg('Quarter calendar saved. Remaining lessons updated.');router.refresh()}
   else setPreview(result.data as Preview)
  }catch{setMsg('Could not confirm the change. Refresh before retrying.');setPreview(null)}
 })
 return <div className="stack">
  <section className="panel stack"><h2>Instructional dates</h2><div className="row wrap">
  <label>First school day<input type="date" value={start} disabled={busy} onChange={e=>{setStart(e.target.value);invalidate()}}/></label>
  <label>Last school day<input type="date" value={end} disabled={busy} onChange={e=>{setEnd(e.target.value);invalidate()}}/></label></div>
  <h3>Days off · all grades</h3><p className="small muted">Weekends are automatically excluded. Add holidays, planned closures or teacher workdays with no instruction.</p>
  {off.map(d=><div key={d} className="row"><span>{d}</span><span className="spacer"/><button className="btn ghost" disabled={busy} onClick={()=>{setOff(x=>x.filter(a=>a!==d));invalidate()}}>Remove</button></div>)}
  <div className="row wrap"><label>Add a day off<input type="date" value={date} min={start} max={end} disabled={busy} onChange={e=>setDate(e.target.value)}/></label><button className="btn ghost" disabled={busy||!date||off.includes(date)||date<start||date>end} onClick={()=>{setOff(x=>[...x,date].sort());setDate('');invalidate()}}>Add excluded date</button></div>
  <button className="btn primary" disabled={busy||!start||!end||start>end} onClick={()=>submit(false)}>{busy?'Working…':'Preview calendar changes'}</button>
  </section>
  {preview&&<section className="panel stack"><h2>{preview.days} instructional days</h2><p className="muted">Published and completed lessons and past dates stay unchanged. Review affected periods and any unscheduled work.</p>
  {preview.results.map(r=><details key={r.name} open={r.overflow>0}><summary><strong>{r.name}</strong> · {r.capacity} school days · {r.changes.length} date changes · {r.overflow} unscheduled</summary>{r.overflow>0&&<p className="notice warn">Some remaining activities do not fit in the quarter.</p>}{r.changes.map(ch=><p key={ch.id}>{ch.label}: {ch.before??'Unscheduled'} → {ch.after??'Unscheduled'}</p>)}</details>)}
  <div className="row wrap"><button className="btn primary" disabled={busy} onClick={()=>submit(true)}>Save quarter calendar</button><button className="btn ghost" disabled={busy} onClick={()=>setPreview(null)}>Cancel</button></div>
  </section>}
  {msg&&<p role="status" className="notice">{msg}</p>}
 </div>
}
export function QuarterSetup({quarters}:{quarters:Quarter[]}){
 const [id,setId]=useState(quarters[0].id),quarter=quarters.find(q=>q.id===id)??quarters[0]
 return <div className="stack"><label>Imported quarter<select value={quarter.id} onChange={e=>setId(e.target.value)}>{quarters.map(q=><option value={q.id} key={q.id}>{q.name}</option>)}</select></label><Editor key={quarter.id} quarter={quarter}/></div>
}
