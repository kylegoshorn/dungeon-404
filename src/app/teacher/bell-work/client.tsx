'use client'
import {useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {bellAction} from '@/app/actions/bell-work'
export function BellControls({classroomId,day,config,exists}:{classroomId:string;day:string;config:any;exists:boolean}){
 const router=useRouter(),[busy,start]=useTransition(),[message,setMessage]=useState(''),[json,setJson]=useState(JSON.stringify(config??{types:{standard:{start:'',end:''},wednesday:{start:'',end:''}},defaultType:'standard',wednesdayType:'wednesday',holidays:[],overrides:{}},null,2))
 const call=(action:string,payload:any)=>start(async()=>{const r=await bellAction(action,payload);setMessage(r.ok?'Saved.':r.error);if(r.ok)router.refresh()})
 return <div className="stack"><div className="row"><Link className="btn" href={'/teacher/lessons?c='+classroomId}>Select and publish lesson</Link><button className="btn primary" disabled={busy||exists} onClick={()=>call('open',{classroomId,day})}>Prepare Bell Work for {day}</button><Link className="btn ghost" href={'/display/lesson?c='+classroomId}>Lesson projector</Link></div><details><summary>Class schedule · school time (ET)</summary><p>Wednesday is automatic. Set a date override to "delay" for a two-hour delay, another configured type for a special day, or null for no instruction. No sixth-grade times are assumed. Season-calendar holidays also apply.</p><textarea aria-label="Class schedule JSON" style={{width:'100%',minHeight:280}} value={json} onChange={e=>setJson(e.target.value)}/><button className="btn" disabled={busy} onClick={()=>{try{call('schedule',{classroomId,config:JSON.parse(json)})}catch{setMessage('Invalid JSON')}}}>Save schedule</button></details>{message&&<p className="notice" role="status">{message}</p>}</div>
}
