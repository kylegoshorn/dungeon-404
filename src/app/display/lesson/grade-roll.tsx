'use client'
import {useEffect,useState} from 'react'
import {loadPrefs} from '@/lib/client/sfx'

type Crawler={tag:string;xp:number}
/** Continuous alphabetical grade roll with game XP, never lower-place rank numbers. */
export function GradeRoll({grade,crawlers}:{grade:string;crawlers:Crawler[]}){
 const [motion,setMotion]=useState(false),[paused,setPaused]=useState(false)
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)')
  const update=()=>{const prefs=loadPrefs();setMotion(!media.matches&&prefs.motion==='auto'&&!prefs.quiet)}
  update();media.addEventListener('change',update);window.addEventListener('d404-prefs',update);window.addEventListener('storage',update)
  return()=>{media.removeEventListener('change',update);window.removeEventListener('d404-prefs',update);window.removeEventListener('storage',update)}
 },[])
 const moving=motion&&crawlers.length>5
 const rows=()=>crawlers.map((r,i)=><li key={r.tag+'-'+i}><span className="roll-dot" aria-hidden="true">◆</span><span className="roll-tag">{r.tag}</span><strong className="roll-xp">{r.xp.toLocaleString('en-US')} XP</strong></li>)
 return <section className="mission-panel classic-roll" aria-label={grade+' grade crawler roster'}>
  <h2>{grade} Grade Crawlers {moving&&<button type="button" className="classic-pause" onClick={()=>setPaused(v=>!v)} aria-label={paused?'Resume crawler scroll':'Pause crawler scroll'}>{paused?'▶':'Ⅱ'}</button>}</h2>
  {crawlers.length?<div className={'classic-roll-window'+(moving?' moving':' static')}>
   <div className="classic-roll-track" style={moving?{animationDuration:Math.max(15,crawlers.length*2.2)+'s',animationPlayState:paused?'paused':'running'}:undefined}>
    <ul>{rows()}</ul>
    {moving&&<ul aria-hidden="true">{rows()}</ul>}
   </div>
  </div>:<p>No crawlers available for this board yet.</p>}
 </section>
}
