'use client'
import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {fitProjector} from './mission-model'

/** Fit the complete board into the actual projected viewport, including browser chrome.
 * Measure untransformed content; the transform never changes the measured layout.
 * Small/mobile windows retain normal scrolling and readable text. */
export function ProjectorFit({enabled,children}:{enabled:boolean;children:ReactNode}){
 const frame=useRef<HTMLDivElement>(null),board=useRef<HTMLDivElement>(null)
 const [size,setSize]=useState<{width:number;height:number;scale:number;left:number}|null>(null)
 useLayoutEffect(()=>{
  if(!enabled||!frame.current||!board.current)return
  const f=frame.current,b=board.current
  const measure=()=>{
   const width=f.clientWidth,height=Math.max(1,Math.floor(window.innerHeight-Math.max(0,f.getBoundingClientRect().top)-3))
   if(width<700){b.style.width='';setSize(null);return}
   // Reflow at the viewport width; reserve a little more logical width on short screens.
   const designWidth=Math.ceil(Math.max(width,Math.min(width*1.25,height*1.95)))
   if(b.style.width!==designWidth+'px')b.style.width=designWidth+'px'
   const naturalHeight=Math.max(b.offsetHeight,b.scrollHeight),naturalWidth=Math.max(designWidth,b.scrollWidth)
   const fit=fitProjector(width,height,naturalWidth,naturalHeight)
   setSize(old=>old&&old.width===designWidth&&old.height===height&&Math.abs(old.scale-fit.scale)<.0001&&Math.abs(old.left-fit.left)<.1?old:{width:designWidth,height,...fit})
  }
  const ro=new ResizeObserver(measure);ro.observe(f);ro.observe(b)
  window.addEventListener('resize',measure);document.addEventListener('fullscreenchange',measure);measure()
  return()=>{ro.disconnect();window.removeEventListener('resize',measure);document.removeEventListener('fullscreenchange',measure);b.style.width=''}
 },[enabled])
 if(!enabled)return <>{children}</>
 return <div ref={frame} className="mission-fit-frame" style={size?{height:size.height,overflow:'hidden'}:undefined}><div ref={board} className="mission-fit-board" style={size?{width:size.width,transform:`translateX(${size.left}px) scale(${size.scale})`}:undefined}>{children}</div></div>
}
