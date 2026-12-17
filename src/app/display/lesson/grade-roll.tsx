'use client'
import {useEffect,useState} from 'react'
import {loadPrefs} from '@/lib/client/sfx'

/** Alphabetical grade recognition roll; no ranks or XP outside the existing Top 3. */
export function GradeRoll({grade,tags}:{grade:string;tags:string[]}){
 const [motion,setMotion]=useState(false),[paused,setPaused]=useState(false)
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)')
  const update=()=>setMotion(!media.matches&&loadPrefs().motion==='auto')
  update();media.addEventListener('change',update);window.addEventListener('d404-prefs',update);window.addEventListener('storage',update)
  return()=>{media.removeEventListener('change',update);window.removeEventListener('d404-prefs',update);window.removeEventListener('storage',update)}
 },[])
 const moving=motion&&tags.length>4
 return <section className="mission-panel classic-roll" aria-label={grade+' grade crawler roster'}>
  <h2>{grade} Grade Crawlers {moving&&<button type="button" className="classic-pause" onClick={()=>setPaused(v=>!v)} aria-label={paused?'Resume crawler scroll':'Pause crawler scroll'}>{paused?'▶':'Ⅱ'}</button>}</h2>
  {tags.length?<div className={'classic-roll-window'+(moving?' moving':' static')}>
   <div className="classic-roll-track" style={moving?{animationDuration:Math.max(18,tags.length*2.8)+'s',animationPlayState:paused?'paused':'running'}:undefined}>
    <ul>{tags.map(tag=><li key={tag}><span aria-hidden="true">◆</span>{tag}</li>)}</ul>
    {moving&&<ul aria-hidden="true">{tags.map(tag=><li key={tag}><span>◆</span>{tag}</li>)}</ul>}
   </div>
  </div>:<p>No crawlers available for this board yet.</p>}
 </section>
}
