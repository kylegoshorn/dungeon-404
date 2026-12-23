'use client'
import {useRef,useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import {awardLiveXpAction,undoRequestAction} from '@/app/actions/teacher'
import type {SeatInfo} from './seating'

type Student={user_id:string;real_name:string}
export function LiveBulk({roster,cells,info,reasons,sixth=false}:{roster:Student[];cells:(string|null)[];info:Record<string,SeatInfo>;reasons:string[];sixth?:boolean}){
 const router=useRouter(),[selected,setSelected]=useState<string[]>([]),[amount,setAmount]=useState(2),[reason,setReason]=useState(''),[review,setReview]=useState(false),[message,setMessage]=useState(''),[pending,start]=useTransition()
 const request=useRef<{key:string;id:string}|null>(null)
 const [last,setLast]=useState<{id:string;ids:string[];expected:Record<string,{xp:number;events:number;undone:number}>}|null>(null)
 const seated=roster.filter(s=>cells.includes(s.user_id)),unseated=roster.filter(s=>!cells.includes(s.user_id))
 const select=(mode:'class'|'all'|'present'|'ontime')=>{setReview(false);setSelected((mode==='all'?seated:roster).filter(s=>mode==='all'||mode==='class'||mode==='present'&&['present','late arrival'].includes(info[s.user_id]?.attendance??'')||mode==='ontime'&&info[s.user_id]?.responseStatus==='on time').map(s=>s.user_id))}
 const chosen=roster.filter(s=>selected.includes(s.user_id))
 const save=()=>{if(!selected.length||amount<1||amount>100)return
  const key=JSON.stringify([selected.slice().sort(),amount,reason]);if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()}
  const requestId=request.current.id
  start(async()=>{try{const r=await awardLiveXpAction({studentIds:selected,delta:amount,reason,requestId});if(!r.ok){setMessage(r.error);return}setLast(r.data.some(x=>x.duplicate)?null:{id:requestId,ids:r.data.map(x=>x.studentId),expected:Object.fromEntries(r.data.map(x=>[x.studentId,x.revision]))});request.current=null;setReview(false);setSelected([]);setMessage(`Awarded +${amount} XP to ${r.data.length} students.`);router.refresh()}catch{setMessage('Could not confirm the award. Retry the same selection to avoid duplicate awards.')}})
 }
 const undo=()=>{if(!last)return;start(async()=>{const r=await undoRequestAction(last.id,last.ids,last.expected);setMessage(r.ok?'Bulk award corrected.':r.error);if(r.ok){setLast(null);router.refresh()}})}
 return <details className="panel"><summary>Bulk XP</summary><div className="stack"><p>Select students and review the total before awarding XP.</p>
  <div className="row wrap"><button className="btn sm" onClick={()=>select('class')}>Whole class</button><button className="btn sm" onClick={()=>select('all')}>All seated</button>{!sixth&&<><button className="btn sm" onClick={()=>select('present')}>Present</button><button className="btn sm" onClick={()=>select('ontime')}>On-time Bell Work</button></>}<button className="btn sm ghost" onClick={()=>{setSelected([]);setReview(false)}}>Clear</button></div>
  <div className="row wrap">{[...seated,...unseated].map(s=><label key={s.user_id}><input type="checkbox" checked={selected.includes(s.user_id)} onChange={e=>{setReview(false);setSelected(ids=>e.target.checked?[...ids,s.user_id]:ids.filter(id=>id!==s.user_id))}}/> {s.real_name}</label>)}</div>
  <div className="row wrap">{[2,5,10,25].map(n=><button className="btn sm" key={n} aria-pressed={amount===n} onClick={()=>{setAmount(n);setReview(false)}}>+{n}</button>)}<label>Reason <select value={reason} onChange={e=>{setReason(e.target.value);setReview(false)}}><option value="">No reason (optional)</option>{reasons.map(r=><option key={r}>{r}</option>)}</select></label><button className="btn" disabled={!selected.length||pending} onClick={()=>setReview(true)}>Review award</button></div>
  {review&&<div className="notice"><p>+{amount} XP to {chosen.length} students · {amount*chosen.length} total XP{reason?' · '+reason:''}</p><p>{chosen.map(s=>s.real_name).join(', ')}</p><button className="btn primary" disabled={pending} onClick={save}>Confirm award</button> <button className="btn ghost" disabled={pending} onClick={()=>setReview(false)}>Cancel</button></div>}
  {last&&<button className="btn ghost" disabled={pending} onClick={undo}>Undo last bulk award</button>}
  {message&&<p role="status">{message}</p>}
 </div></details>
}
