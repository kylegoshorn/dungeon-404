'use client'
import {useEffect,useState} from 'react'
import {roomProjectorKey} from '@/lib/classroom/timer-projector'
import {cfuProjectorKey,readCfuProjector,sharedProjectorSource,displayAliveKey,displayCommandKey,DISPLAY_ALIVE_MS} from '@/lib/classroom/shared-projector'
/** preview: the teacher toolbar's thumbnail. It shows the same picture but never reports itself as the display window. */
export function RemoteScreen({storageKey,grades,periods,fixedGrade,fixedScale=1,preview=false}:{storageKey:string;grades:string[];periods:string[];fixedGrade?:string;fixedScale?:number;preview?:boolean}){
 const fixedSrc=fixedGrade?'/display/lesson?clean=1&grade='+encodeURIComponent(fixedGrade)+'&scale='+fixedScale:''
 const [src,setSrc]=useState(fixedSrc),[full,setFull]=useState(false),[error,setError]=useState('')
 useEffect(()=>{const sync=()=>{setFull(Boolean(document.fullscreenElement));setError('')};sync();document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[])
 async function fullscreen(){setError('');try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else setError('Use your browser’s full-screen command (Control + Command + F on Mac).')}catch{setError('Full screen is blocked by your browser. Try Control + Command + F on Mac.')}}
 const [prompt,setPrompt]=useState(false)
 // Heartbeat and teacher commands (same browser only). The thumbnail preview stays silent.
 useEffect(()=>{
  if(preview)return
  const alive=displayAliveKey(storageKey),command=displayCommandKey(storageKey)
  const beat=()=>{try{localStorage.setItem(alive,String(Date.now()))}catch{}}
  beat();const interval=window.setInterval(beat,DISPLAY_ALIVE_MS)
  const gone=()=>{try{localStorage.removeItem(alive)}catch{}}
  const onCommand=(e:StorageEvent)=>{if(e.key!==command||!e.newValue)return;try{const c=JSON.parse(e.newValue) as {cmd?:string};if(c.cmd==='fullscreen'&&!document.fullscreenElement){setPrompt(true);window.focus()}}catch{}}
  window.addEventListener('storage',onCommand);window.addEventListener('pagehide',gone)
  return()=>{window.clearInterval(interval);window.removeEventListener('storage',onCommand);window.removeEventListener('pagehide',gone)}
 },[storageKey,preview])
 useEffect(()=>{
  const timerKey=roomProjectorKey(storageKey+':room-timer'),cfuKey=cfuProjectorKey(storageKey)
  const read=()=>{try{
   let choice:unknown=null
   try{choice=JSON.parse(localStorage.getItem(storageKey)||'null')}catch{}
   setSrc(sharedProjectorSource({cfu:readCfuProjector(storageKey),periods,timer:localStorage.getItem(timerKey)==='on',choice,grades,fixedGrade,fixedScale}))
  }catch{setSrc(fixedSrc)}}
  read();const changed=(e:StorageEvent)=>{if(e.key===storageKey||e.key===timerKey||e.key===cfuKey||e.key===null)read()}
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed)
 },[storageKey,grades,periods,fixedGrade,fixedSrc,fixedScale])
 return <main id="main" className={`remote-projector${full?" is-full":""}${preview?" is-preview":""}`}>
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
 .remote-projector.is-preview{grid-template-rows:minmax(0,1fr)}
 .remote-projector.is-preview .remote-projector-toolbar{display:none}
 .remote-projector-prompt{position:fixed;inset:0;z-index:5;display:grid;place-items:center;background:rgba(5,9,14,.72);border:0;color:#fff;font:inherit;cursor:pointer}
 .remote-projector-prompt span{display:grid;gap:10px;justify-items:center;padding:28px 40px;border-radius:18px;background:#121c28;border:1px solid #3d4c5e;box-shadow:0 20px 60px #000a;font-size:1.6rem;font-weight:700}
 .remote-projector-prompt small{font-size:1rem;font-weight:500;color:#b8c6d6}
 `}</style>
 <div className="remote-projector-toolbar"><span style={{marginRight:'auto',fontSize:'.85rem'}}>{fixedGrade?fixedGrade+' Grade projector':'Classroom projector'}</span>{error&&<p role="status">{error}</p>}<button type="button" onClick={()=>void fullscreen()} aria-label="Enter full screen">⛶ Full screen</button></div>
 {prompt&&!preview&&<button type="button" className="remote-projector-prompt" onClick={()=>{setPrompt(false);void fullscreen()}}><span>⛶ Click to enter full screen<small>Your teacher asked for full screen. Browsers need one click on this window.</small></span></button>}
 {src?<iframe title={fixedGrade?fixedGrade+" Grade classroom display":"Classroom display"} src={src} allowFullScreen/>:<div className="remote-projector-empty"><h1>Classroom display ready</h1></div>}
 </main>
}
