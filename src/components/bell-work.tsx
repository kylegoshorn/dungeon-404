'use client'
import {useEffect,useState,useTransition} from 'react'
import {bellAction} from '@/app/actions/bell-work'
import {BellCountdown} from './bell-countdown'
export function BellWork(){
 const [data,setData]=useState<any>(null),[text,setText]=useState(''),[loaded,setLoaded]=useState(''),[message,setMessage]=useState(''),[busy,start]=useTransition()
 const refresh=async()=>{const r=await fetch('/api/bell-work',{cache:'no-store'});if(r.ok){const d=await r.json();setData(d);if(d.session&&loaded!==d.session.id){setText(d.session.response);setLoaded(d.session.id)}}}
 useEffect(()=>{void refresh();const t=setInterval(()=>void refresh(),5000);return()=>clearInterval(t)},[loaded])
 if(!data||data.unavailable||!data.session)return null
 const s=data.session,now=Date.parse(data.now),available=now>=Date.parse(s.opensAt)&&now<=Date.parse(s.closesAt)&&s.disposition==='required'
 return <section className="panel stack" aria-label="Daily Bell Work"><div className="kicker">H.A.L.L. · DAILY PAPERWORK</div><h2>Bell Work · {s.title}</h2><p style={{whiteSpace:'pre-wrap'}}>{s.question}</p><BellCountdown deadline={s.deadline} serverNow={data.now}/><p>{s.disposition!=='required'?s.disposition:s.status} {s.submittedAt?`· First submitted ${new Date(s.submittedAt).toLocaleTimeString()}`:''}</p>{available?<><label>Your response<textarea maxLength={10000} value={text} onChange={e=>setText(e.target.value)} style={{width:'100%'}}/></label><p className="muted">Revisions keep your original timestamp. Revisions after the cutoff are marked late.</p><button className="btn" disabled={busy||!text.trim()} onClick={()=>start(async()=>{const r=await bellAction('submit',{sessionId:s.id,response:text,revision:s.revision});setMessage(r.ok?'Response saved.':r.error);await refresh()})}>{s.revision?'Save revision':'Submit Bell Work'}</button></>:<p className="muted">{now<Date.parse(s.opensAt)?'The submission window has not opened.':'Submission window closed. Ask your teacher about an exception.'}</p>}{message&&<p role="status">{message}</p>}</section>
}
