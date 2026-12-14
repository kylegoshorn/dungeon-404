'use client'
import {useEffect,useState} from 'react'
export function BellCountdown({deadline,serverNow}:{deadline:string;serverNow:string}){
 const [remaining,setRemaining]=useState<number|null>(null)
 useEffect(()=>{const start=Date.now(),base=Date.parse(serverNow),end=Date.parse(deadline);const tick=()=>setRemaining(Math.max(0,Math.ceil((end-base-(Date.now()-start))/1000)));tick();const t=setInterval(tick,1000);return()=>clearInterval(t)},[deadline,serverNow])
 return <span aria-label="Bell Work countdown">{remaining===null?'Loading countdown':remaining===0?'On-time cutoff passed':`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')} until on-time cutoff`}</span>
}
