'use client'
import {useLayoutEffect,useRef,type ReactNode} from 'react'
import {projectorSafeArea,fitProjector} from './mission-model'

/** On classroom-sized landscape displays, keep exactly the same outer rectangle for
 * every grade. Only the overflowing panel's type gets smaller. Exceptionally long
 * material remains accessible by scrolling within its own panel, never clipped.
 * Small/portrait screens retain the previous fit-to-content behavior. */
export function ProjectorFit({enabled,children}:{enabled:boolean;children:ReactNode}){
 const frame=useRef<HTMLDivElement>(null),board=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>{
  if(!enabled||!frame.current||!board.current)return
  const f=frame.current,b=board.current
  let raf=0,disposed=false
  const targets=()=>Array.from(b.querySelectorAll<HTMLElement>('.mission-hero-body>div:first-child,.mission-question,.mission-agenda,.mission-details .lp-card,.mission-hall,.mission-rank,.mission-announcements'))
  const fitPanel=(el:HTMLElement)=>{
   el.style.setProperty('--panel-scale','1')
   const fits=()=>el.scrollHeight<=el.clientHeight+2&&el.scrollWidth<=el.clientWidth+2
   if(fits()||!el.clientHeight)return
   let lo=.65,hi=1
   el.style.setProperty('--panel-scale',String(lo))
   if(!fits())return // keep text readable; panel itself can scroll
   for(let i=0;i<7;i++){
    const mid=(lo+hi)/2
    el.style.setProperty('--panel-scale',String(mid))
    if(fits())lo=mid;else hi=mid
   }
   el.style.setProperty('--panel-scale',String(lo))
  }
  const measure=()=>{
   if(disposed)return
   const width=f.clientWidth,height=f.clientHeight
   if(width<1||height<1)return
   const safe=projectorSafeArea(width,height)
   const fixed=width>=851&&height>=450&&width>=height
   b.classList.toggle('fixed-layout',fixed)
   b.style.width=safe.width+'px'
   b.style.setProperty('--mission-safe-height',safe.height+'px')
   if(fixed){
    b.style.height=safe.height+'px'
    b.style.left=safe.x+'px'
    b.style.top=safe.y+'px'
    b.style.transform='none'
    targets().forEach(fitPanel)
    return
   }
   b.style.height=''
   targets().forEach(el=>el.style.removeProperty('--panel-scale'))
   const naturalWidth=Math.max(b.offsetWidth,b.scrollWidth)
   const naturalHeight=Math.max(b.offsetHeight,b.scrollHeight)
   const fit=fitProjector(safe.width,safe.height,naturalWidth,naturalHeight)
   b.style.left=(safe.x+fit.left)+'px'
   b.style.top=(safe.y+Math.max(0,(safe.height-naturalHeight*fit.scale)/2))+'px'
   b.style.transform='scale('+fit.scale+')'
  }
  const queue=()=>{if(disposed)return;cancelAnimationFrame(raf);raf=requestAnimationFrame(measure)}
  const ro=new ResizeObserver(queue);ro.observe(f);ro.observe(b)
  // The live lesson can be updated in place; do not restart the roster or fit
  // every clock tick. Attribute/style mutations (including our own) are excluded.
  const mo=new MutationObserver(records=>{
   if(records.some(r=>{
    const el=r.target instanceof Element?r.target:r.target.parentElement
    return !el?.closest('.lp-clock,.mission-clock,.classic-roll')
   }))queue()
  })
  mo.observe(b,{childList:true,characterData:true,subtree:true})
  window.addEventListener('resize',queue);document.addEventListener('fullscreenchange',queue)
  document.fonts?.ready.then(queue)
  measure()
  return()=>{disposed=true;cancelAnimationFrame(raf);ro.disconnect();mo.disconnect();window.removeEventListener('resize',queue);document.removeEventListener('fullscreenchange',queue)}
 },[enabled])
 if(!enabled)return <>{children}</>
 return <div ref={frame} className="mission-fit-frame"><div ref={board} className="mission-fit-board">{children}</div></div>
}
