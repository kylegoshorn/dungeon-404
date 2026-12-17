'use client'
import {useEffect,useState} from 'react'
import {roomProjectorKey} from '@/lib/classroom/timer-projector'
export function RemoteScreen({storageKey,grades,periods,fixedGrade,fixedScale=1}:{storageKey:string;grades:string[];periods:string[];fixedGrade?:string;fixedScale?:number}){
 const fixedSrc=fixedGrade?'/display/lesson?clean=1&grade='+encodeURIComponent(fixedGrade)+'&scale='+fixedScale:''
 const [src,setSrc]=useState(fixedSrc),[full,setFull]=useState(false),[error,setError]=useState('')
 useEffect(()=>{const sync=()=>{setFull(Boolean(document.fullscreenElement));setError('')};sync();document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[])
 async function fullscreen(){setError('');try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else setError('Use your browser’s full-screen command (Control + Command + F on Mac).')}catch{setError('Full screen is blocked by your browser. Try Control + Command + F on Mac.')}}
 useEffect(()=>{
  const timerKey=roomProjectorKey(storageKey+':room-timer')
  const read=()=>{try{
   if(localStorage.getItem(timerKey)==='on'){setSrc('/display/timer?clean=1&room=1');return}
   if(fixedGrade){setSrc(fixedSrc);return}
   const v=JSON.parse(localStorage.getItem(storageKey)||'null')
   const scale=[.85,1,1.15,1.3,1.5].includes(v?.scale)?v.scale:1
   if(v?.kind==='lesson'&&grades.includes(v.grade))setSrc('/display/lesson?clean=1&grade='+encodeURIComponent(v.grade)+'&scale='+scale)
   else if(v?.kind==='timer')setSrc('/display/timer?clean=1&room=1')
   else setSrc('')
  }catch{setSrc(fixedSrc)}}
  read();const changed=(e:StorageEvent)=>{if(e.key===storageKey||e.key===timerKey||e.key===null)read()}
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed)
 },[storageKey,grades,periods,fixedGrade,fixedSrc])
 return <main id="main" className={`remote-projector${full?" is-full":""}`}>
 <style>{`
 .remote-projector{width:100%;height:100dvh;background:#0b1119;display:grid;grid-template-rows:auto minmax(0,1fr);overflow:hidden}
 .remote-projector-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:12px;padding:6px 12px;background:#111923;border-bottom:1px solid #344150;color:#f4f6f8}
 .remote-projector-toolbar button{min-height:36px;border:1px solid #536172;background:#202e3e;color:#fff;border-radius:6px;padding:6px 14px;font:inherit;font-weight:700;cursor:pointer}
 .remote-projector-toolbar button:focus-visible{outline:2px solid #ffc478;outline-offset:2px}
 .remote-projector.is-full{grid-template-rows:minmax(0,1fr)}
 .remote-projector.is-full .remote-projector-toolbar{display:none}
 .remote-projector iframe{display:block;width:100%;height:100%;border:0;min-height:0}
 .remote-projector-empty{display:grid;place-items:center}
 .remote-projector-toolbar p{margin:0;font-size:.9rem;color:#ffe0ad}
 `}</style>
 <div className="remote-projector-toolbar"><span style={{marginRight:'auto',fontSize:'.85rem'}}>{fixedGrade?fixedGrade+' Grade projector':'Classroom projector'}</span>{error&&<p role="status">{error}</p>}<button type="button" onClick={()=>void fullscreen()} aria-label="Enter full screen">⛶ Full screen</button></div>
 {src?<iframe title={fixedGrade?fixedGrade+" Grade classroom display":"Classroom display"} src={src} allowFullScreen/>:<div className="remote-projector-empty"><h1>Classroom display ready</h1></div>}
 </main>
}
