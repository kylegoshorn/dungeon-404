'use client'
import {useEffect,useState} from 'react'
import {schoolClock} from '@/lib/client/school-clock'
import {bellClock,type BellClock} from '@/lib/bell-work/clock'
// Server-authoritative: the countdown runs from the server's clock (serverNow), not the device's.
export function BellCountdown({deadline,serverNow,opensAt,closesAt,big=false}:{deadline:string;serverNow:string;opensAt?:string|null;closesAt?:string|null;big?:boolean}){
 const [c,setC]=useState<BellClock|null>(null)
 useEffect(()=>{const read=schoolClock(serverNow);const tick=()=>setC(bellClock(read(),Date.parse(deadline),opensAt?Date.parse(opensAt):null,closesAt?Date.parse(closesAt):null));tick();const t=setInterval(tick,1000);return()=>clearInterval(t)},[deadline,serverNow,opensAt,closesAt])
 if(!c)return <span aria-label="Bell Work countdown">Loading countdown</span>
 if(!big)return <span aria-label="Bell Work countdown">{c.text}{c.detail?` · ${c.detail}`:''}</span>
 return <div className={`bell-clock state-${c.state}`} role="timer" aria-label={`Bell Work: ${c.text}`}><div className="bell-clock-main">{c.state==='open'?<><strong>{c.text.split(' ')[0]}</strong> <span>until on-time cutoff</span></>:c.text}</div>{c.detail&&<div className="bell-clock-detail">{c.detail}</div>}</div>
}
