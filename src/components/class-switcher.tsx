'use client'
// One classroom selector for Teach Live, CFU and Broadcast: current class, automatic schedule selection, manual
// override and return to automatic. A pending action on the page (unsaved seating change, open selection, running
// CFU) marks itself with [data-pending-action="true"]; switching then asks first. Nothing switches by itself.
import {useEffect} from 'react'
import {useRouter} from 'next/navigation'

type Opt={id:string;label:string}
type Auto={id:string|null;label:string|null;state:'in session'|'next'|'overlap'|'none';start:string|null;end:string|null}
const et=(iso:string|null)=>iso?new Intl.DateTimeFormat('en-US',{timeZone:'America/Indiana/Indianapolis',hour:'numeric',minute:'2-digit'}).format(new Date(iso)):''
export function ClassSwitcher({basePath,classes,selectedId,mode,auto,changed,pinned,keep={}}:{basePath:string;classes:Opt[];selectedId:string;mode:'auto'|'manual'|'fallback';auto:Auto;changed:boolean;pinned:boolean;keep?:Record<string,string>}){
 const router=useRouter()
 const href=(p:Record<string,string>)=>basePath+'?'+new URLSearchParams({...keep,...p})
 // Pin an automatic choice into the URL so later refreshes keep this class until the teacher switches.
 useEffect(()=>{if(mode==='auto'&&!pinned)router.replace(href({c:selectedId,auto:'1'}))},[mode,pinned,selectedId]) // eslint-disable-line react-hooks/exhaustive-deps
 const go=(url:string)=>{if(document.querySelector('[data-pending-action="true"]')&&!confirm('You have an unsaved action on this class. Switch classes anyway? Unsaved selections are discarded; nothing is saved for the wrong class.'))return;router.push(url)}
 const autoText=auto.state==='in session'?`${auto.label} is in session (${et(auto.start)}–${et(auto.end)})`:auto.state==='next'?`Next class: ${auto.label} at ${et(auto.start)}`:auto.state==='overlap'?'Two classes overlap right now; choose one.':'No class is scheduled right now.'
 return <div className={'class-switcher '+(mode==='manual'?'manual':'auto')} role="group" aria-label="Classroom">
  <label>Class<select aria-label="Current class" autoComplete="off" value={selectedId} onChange={e=>go(href({c:e.target.value}))}>{classes.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
  {mode==='manual'?<><span className="class-mode manual" role="status">Manual override</span><span className="small muted">{autoText}</span><button type="button" className="btn sm" onClick={()=>go(href({auto:'1'}))}>Return to automatic</button></>
   :mode==='auto'?<><span className="class-mode auto" role="status">Automatic</span><span className="small muted">{auto.id===selectedId?autoText:'Chosen from the schedule when this page opened.'}</span></>
   :<><span className="class-mode manual" role="status">Not scheduled now</span><span className="small muted">{autoText} Showing your last class.</span></>}
  {changed&&auto.id&&<div className="notice warn class-changed" role="alert">{auto.label} is now in session. <button type="button" className="btn sm primary" onClick={()=>go(href({c:auto.id!,auto:'1'}))}>Switch to {auto.label}</button></div>}
 </div>
}
