'use client'

import {useEffect,useRef,useState} from 'react'
import {setRoomProjector,roomProjectorKey,ROOM_PROJECTOR_EVENT} from '@/lib/classroom/timer-projector'
import {readCfuProjector,setCfuProjector,clearCfuProjector,CFU_PROJECTOR_EVENT,PROJECTOR_CHOICE_EVENT,type ProjectorChoice} from '@/lib/classroom/shared-projector'
import {showEastTimeProjector} from '@/lib/classroom/east-time-projector'
import {formatClock,viewTimer,type TimerRow} from '@/lib/classroom/timer-model'

/** Controls the existing shared window; never changes the teacher's active route or class scope. */
export function ProjectorRemote({storageKey,grades,classroomId}:{storageKey:string;grades:string[];classroomId:string|null}) {
 const [active,setActive]=useState(''),[clock,setClock]=useState(''),[error,setError]=useState('')
 const projector=useRef<Window|null>(null),[windowState,setWindowState]=useState<'unknown'|'open'|'closed'|'blocked'>('unknown'),[preview,setPreview]=useState(false)
 const roomKey=storageKey+':room-timer'
 useEffect(()=>{
  const read=()=>{try{
   const choice=JSON.parse(localStorage.getItem(storageKey)||'null') as ProjectorChoice|null
   setActive(readCfuProjector(storageKey)?'cfu':localStorage.getItem(roomProjectorKey(roomKey))==='on'||choice?.kind==='timer'?'timer':choice?.kind==='east-time'?'east-time':choice?.kind==='music'?'music':choice?.kind==='lesson'?choice.grade??'':'')
   try {
    const raw=localStorage.getItem(roomKey)
    const timer=raw?viewTimer(JSON.parse(raw) as TimerRow,new Date()):null
    setClock(timer?.state==='running'?formatClock(timer.remainingMs):'')
   } catch { setClock('') }
  }catch{setActive('');setClock('')}}
  read()
  const events=['storage',ROOM_PROJECTOR_EVENT,CFU_PROJECTOR_EVENT,PROJECTOR_CHOICE_EVENT]
  events.forEach(event=>window.addEventListener(event,read))
  const interval=window.setInterval(read,1000)
  return()=>{events.forEach(event=>window.removeEventListener(event,read));window.clearInterval(interval)}
 },[storageKey,roomKey])
 useEffect(()=>{const timer=window.setInterval(()=>{if(projector.current?.closed){projector.current=null;setWindowState('closed')}},1000);return()=>window.clearInterval(timer)},[])
 function openProjector(){if(projector.current&&!projector.current.closed){projector.current.focus();return}const opened=window.open('/display/remote','d404-shared-projector');if(!opened){setWindowState('blocked');return}projector.current=opened;setWindowState('open');opened.focus()}
 function show(channel:string){try{
  if(channel==='timer')setRoomProjector(roomKey,true)
  else if(channel==='east-time')showEastTimeProjector(storageKey)
  else if(channel==='music'){
   const previous=JSON.parse(localStorage.getItem(storageKey)||'null') as ProjectorChoice|null
   const scale=[.85,1,1.15,1.3,1.5].includes(previous?.scale??1)?previous?.scale??1:1
   localStorage.setItem(storageKey,JSON.stringify({kind:'music',scale}))
   clearCfuProjector(storageKey);setRoomProjector(roomKey,false)
  }
  else if(channel==='cfu'){
   if(!classroomId)return
   setRoomProjector(roomKey,false);setCfuProjector(storageKey,classroomId)
  }else{
   const previous=JSON.parse(localStorage.getItem(storageKey)||'null') as ProjectorChoice|null
   const scale=[.85,1,1.15,1.3,1.5].includes(previous?.scale??1)?previous?.scale??1:1
   localStorage.setItem(storageKey,JSON.stringify({kind:'lesson',grade:channel,scale}))
   clearCfuProjector(storageKey);setRoomProjector(roomKey,false)
  }
  setActive(channel);setError('')
 }catch{setError('Projector controls need browser storage enabled.')}}
 return <div className="cockpit-projector" role="group" aria-label="Shared projector remote">
  {['6th','7th','8th'].filter(g=>grades.includes(g)).map(g=><button key={g} type="button" aria-pressed={active===g} onClick={()=>show(g)}>{g}</button>)}
  <button type="button" aria-pressed={active==='cfu'} disabled={!classroomId} title={!classroomId?'Select a class period first':'Show live CFU'} onClick={()=>show('cfu')}>CFU</button>
  <button type="button" aria-pressed={active==='music'} onClick={()=>show('music')}>Music</button>
  <button type="button" aria-pressed={active==='east-time'} onClick={()=>show('east-time')}>East</button>
  <button type="button" aria-pressed={active==='timer'} onClick={()=>show('timer')}>Timer {clock&&<span>{clock}</span>}</button>
  <button type="button" onClick={openProjector}>Open Projector ↗</button>
  <button type="button" aria-expanded={preview} onClick={()=>setPreview(!preview)}>{preview?'Close preview':'Preview'}</button>
  <span role="status">{windowState==='open'?'Window open · display status unverified':windowState==='closed'?'Window closed · reopen projector':windowState==='blocked'?'Popup blocked · allow popups and retry':'Projector connection unknown'}</span>
  {preview&&<div className="cockpit-projector-preview"><iframe title="Projector preview" src="/display/remote"/></div>}
  {error&&<span role="status">{error}</span>}
 </div>
}
