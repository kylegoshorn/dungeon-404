'use client'
import {useLayoutEffect,useRef,type ReactNode} from 'react'
import {projectorSafeArea,fitProjector} from './mission-model'

/** The projector is a viewport, not an oversized scrolling document. Reserve overscan
 * margins and lay out at the safe width before measuring. Apply at most one transform,
 * relative to an explicitly positioned origin, so both sides always remain visible. */
export function ProjectorFit({enabled,children}:{enabled:boolean;children:ReactNode}){
 const frame=useRef<HTMLDivElement>(null),board=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>{
  if(!enabled||!frame.current||!board.current)return
  const f=frame.current,b=board.current
  let raf=0,disposed=false
  const measure=()=>{
   if(disposed)return
   const width=f.clientWidth,height=f.clientHeight
   if(width<1||height<1)return
   const safe=projectorSafeArea(width,height)
   b.style.width=safe.width+'px'
   b.style.setProperty('--mission-safe-height',safe.height+'px')
   // offset/scroll sizes are untransformed. The content may grow if the lesson is unusually long.
   const naturalWidth=Math.max(b.offsetWidth,b.scrollWidth)
   const naturalHeight=Math.max(b.offsetHeight,b.scrollHeight)
   const fit=fitProjector(safe.width,safe.height,naturalWidth,naturalHeight)
   b.style.left=(safe.x+fit.left)+'px'
   b.style.top=(safe.y+Math.max(0,(safe.height-naturalHeight*fit.scale)/2))+'px'
   b.style.transform='scale('+fit.scale+')'
  }
  const queue=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure)}
  const ro=new ResizeObserver(queue);ro.observe(f);ro.observe(b)
  window.addEventListener('resize',queue);document.addEventListener('fullscreenchange',queue)
  document.fonts?.ready.then(queue)
  measure()
  return()=>{disposed=true;cancelAnimationFrame(raf);ro.disconnect();window.removeEventListener('resize',queue);document.removeEventListener('fullscreenchange',queue)}
 },[enabled])
 if(!enabled)return <>{children}</>
 return <div ref={frame} className="mission-fit-frame"><div ref={board} className="mission-fit-board">{children}</div></div>
}
