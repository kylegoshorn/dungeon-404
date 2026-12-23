'use client'
import {useEffect,useState} from 'react'
import {schoolClock} from '@/lib/client/school-clock'
import {bellClock,mmss} from '@/lib/bell-work/clock'
export function MissionClock({deadline,opensAt,closesAt,serverNow,period}:{deadline:string;opensAt:string;closesAt:string;serverNow:string;period?:string}){
 const [now,setNow]=useState(()=>Date.parse(serverNow))
 useEffect(()=>{const read=schoolClock(serverNow);const tick=()=>setNow(read());tick();const id=setInterval(tick,250);return()=>clearInterval(id)},[serverNow])
 const open=Date.parse(opensAt),due=Date.parse(deadline),close=Date.parse(closesAt)
 const c=bellClock(now,due,open,close)
 const f=c.state==='open'?Math.max(0,Math.min(1,(due-now)/Math.max(1,due-open))):0
 const label=c.state==='open'?'On-time window open':c.state==='waiting'?'Opens in':c.state==='late'?'Late window active':'Bell Work closed'
 return <div className={'mission-clock mission-clock-'+c.state} role="timer" aria-label={c.text+' '+c.detail}>
  <div className="mission-dial" style={{'--clock-progress':f*360+'deg'} as React.CSSProperties}>
    <div className="mission-dial-face"><span>{label}</span><strong>{c.state==='closed'?'—':mmss(c.seconds).padStart(5,'0')}</strong><small>{c.state==='late'?'until class ends':c.state==='open'?'until on-time cutoff':c.state==='waiting'?'until opening':'Mission closed'}</small></div>
  </div>
  {period&&<div className="mission-period">{period}</div>}
  {c.detail&&<div className="mission-clock-detail">{c.detail}</div>}
 </div>
}
