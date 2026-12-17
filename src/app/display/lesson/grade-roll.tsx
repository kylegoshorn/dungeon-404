'use client'
import {useEffect,useRef,useState} from 'react'
import {loadPrefs} from '@/lib/client/sfx'

type Crawler={tag:string;xp:number}
/** Dedicated projector ticker. Native scrolling avoids global CSS animation suppression.
 * Audio quiet mode is independent; explicit reduced-motion settings pause by default.
 * A teacher can always start or pause this specific ticker. */
export function GradeRoll({grade,crawlers}:{grade:string;crawlers:Crawler[]}){
 const viewport=useRef<HTMLDivElement>(null),first=useRef<HTMLUListElement>(null),position=useRef(0)
 const [allowed,setAllowed]=useState(false)
 const [override,setOverride]=useState<boolean|null>(null)
 const [overflow,setOverflow]=useState(false)
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)')
  const update=()=>setAllowed(!media.matches&&loadPrefs().motion==='auto')
  update();media.addEventListener('change',update);window.addEventListener('d404-prefs',update);window.addEventListener('storage',update)
  return()=>{media.removeEventListener('change',update);window.removeEventListener('d404-prefs',update);window.removeEventListener('storage',update)}
 },[])
 useEffect(()=>{
  const v=viewport.current,list=first.current
  if(!v||!list)return
  const measure=()=>setOverflow(list.offsetHeight>v.clientHeight+1)
  const ro=new ResizeObserver(measure);ro.observe(v);ro.observe(list);measure()
  return()=>ro.disconnect()
 },[crawlers.length])
 const moving=overflow&&(override??allowed)
 useEffect(()=>{
  const v=viewport.current,list=first.current
  if(!v||!list||!moving)return
  let frame=0,last=0
  position.current=v.scrollTop
  const tick=(now:number)=>{
   const delta=last?Math.min(50,now-last):0;last=now
   const length=list.offsetHeight
   if(length>0&&!document.hidden){
    // Roughly one row every 1.5 seconds, regardless of projector scaling.
    const speed=length/Math.max(1,list.children.length)/1500
    position.current=(position.current+delta*speed)%length
    v.scrollTop=position.current
   }
   frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
  return()=>cancelAnimationFrame(frame)
 },[moving,crawlers.length])
 const rows=()=>crawlers.map((r,i)=><li key={r.tag+'-'+i}><span className="roll-dot" aria-hidden="true">◆</span><span className="roll-tag">{r.tag}</span><strong className="roll-xp">{r.xp.toLocaleString('en-US')} XP</strong></li>)
 return <section className="mission-panel classic-roll" aria-label={grade+' grade crawler roster'}>
  <h2>{grade} Grade Crawlers {overflow&&<button type="button" className="classic-pause" onClick={()=>setOverride(!moving)} aria-label={moving?'Pause crawler scroll':'Start crawler scroll'}>{moving?'Ⅱ Pause':'▶ Scroll'}</button>}</h2>
  {crawlers.length?<div ref={viewport} className={'classic-roll-window native-roll'+(moving?' running':' static')}>
   <div className="classic-roll-track">
    <ul ref={first}>{rows()}</ul>
    {moving&&<ul aria-hidden="true">{rows()}</ul>}
   </div>
  </div>:<p>No crawlers available for this board yet.</p>}
 </section>
}
