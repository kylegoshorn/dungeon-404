'use client'

import { deviceNow } from '@/lib/client/school-clock'
import Link from 'next/link'
import {useEffect,useRef,useState} from 'react'
import {setRoomProjector,roomProjectorKey,ROOM_PROJECTOR_EVENT} from '@/lib/classroom/timer-projector'
import {readCfuProjector,setCfuProjector,clearCfuProjector,CFU_PROJECTOR_EVENT,PROJECTOR_CHOICE_EVENT,displayAliveKey,displayCommandKey,displayLink,DISPLAY_LINK_LABEL,DISPLAY_LINK_HELP,type ProjectorChoice,type DisplayLink} from '@/lib/classroom/shared-projector'
import {showEastTimeProjector} from '@/lib/classroom/east-time-projector'
import {formatClock,viewTimer,type TimerRow} from '@/lib/classroom/timer-model'
import {Icon,type IconName} from './icon'
import {usePopover} from './popover'

/** Every projector channel (unchanged from the classroom sprint): [id, label, icon, hint]. Grade lessons show only for your grades. */
const CHANNELS:[id:string,label:string,icon:IconName,hint:string][]=[
 ['6th','6th Grade','book','Today’s published lesson'],
 ['7th','7th Grade','book','Today’s published lesson'],
 ['8th','8th Grade','book','Today’s published lesson'],
 ['cfu','Live CFU','check','The current class’s check for understanding'],
 ['music','Music','radio','Broadcast Room now playing'],
 ['east-time','East Time','clock','East Time team display'],
 ['timer','Timer','timer','The classroom timer'],
]
const WINDOW='d404-shared-projector'

/** Top-right projector control. Changes only what students see; never the teacher's route, class scope or workspace. */
export function ProjectorRemote({storageKey,grades,classroomId}:{storageKey:string;grades:string[];classroomId:string|null}) {
 const [active,setActive]=useState(''),[clock,setClock]=useState(''),[error,setError]=useState('')
 const projector=useRef<Window|null>(null),[windowState,setWindowState]=useState<'unknown'|'open'|'closed'|'blocked'>('unknown'),[preview,setPreview]=useState(false)
 const [aliveAt,setAliveAt]=useState<number|null>(null),[now,setNow]=useState(0),[thumb,setThumb]=useState(false)
 const channel=usePopover(),more=usePopover()
 const roomKey=storageKey+':room-timer'
 useEffect(()=>{
  const read=()=>{try{
   const choice=JSON.parse(localStorage.getItem(storageKey)||'null') as ProjectorChoice|null
   setActive(readCfuProjector(storageKey)?'cfu':localStorage.getItem(roomProjectorKey(roomKey))==='on'||choice?.kind==='timer'?'timer':choice?.kind==='east-time'?'east-time':choice?.kind==='music'?'music':choice?.kind==='lesson'?choice.grade??'':'')
   try {
    const raw=localStorage.getItem(roomKey)
    const timer=raw?viewTimer(JSON.parse(raw) as TimerRow,new Date(deviceNow())):null
    setClock(timer?.state==='running'?formatClock(timer.remainingMs):'')
   } catch { setClock('') }
   const beat=Number(localStorage.getItem(displayAliveKey(storageKey)))
   setAliveAt(beat>0?beat:null);setNow(Date.now())
  }catch{setActive('');setClock('')}}
  read()
  const events=['storage',ROOM_PROJECTOR_EVENT,CFU_PROJECTOR_EVENT,PROJECTOR_CHOICE_EVENT]
  events.forEach(event=>window.addEventListener(event,read))
  const interval=window.setInterval(read,1000)
  return()=>{events.forEach(event=>window.removeEventListener(event,read));window.clearInterval(interval)}
 },[storageKey,roomKey])
 useEffect(()=>{const timer=window.setInterval(()=>{if(projector.current?.closed){projector.current=null;setWindowState('closed')}},1000);return()=>window.clearInterval(timer)},[])
 // The live thumbnail is a second copy of the display, so only wide screens that are being looked at render it.
 useEffect(()=>{
  const wide=window.matchMedia('(min-width: 1200px)')
  const sync=()=>setThumb(wide.matches&&document.visibilityState==='visible')
  sync();wide.addEventListener('change',sync);document.addEventListener('visibilitychange',sync)
  return()=>{wide.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync)}
 },[])
 const link:DisplayLink=displayLink(aliveAt,now,windowState)
 function openProjector(){if(projector.current&&!projector.current.closed){projector.current.focus();return}const opened=window.open('/display/remote',WINDOW);if(!opened){setWindowState('blocked');return}projector.current=opened;setWindowState('open');opened.focus()}
 /** Re-attach to a display window that is already open (after this page reloaded) without reloading it. */
 function reconnect(){
  const found=window.open('',WINDOW)
  if(!found){setWindowState('blocked');return}
  try{if(found.location.href==='about:blank')found.location.href='/display/remote'}catch{}
  projector.current=found;setWindowState('open');found.focus();more.setOpen(false)
 }
 function fullscreen(){
  try{localStorage.setItem(displayCommandKey(storageKey),JSON.stringify({cmd:'fullscreen',at:Date.now()}))}catch{setError('Projector controls need browser storage enabled.');return}
  projector.current?.focus();more.setOpen(false)
 }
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
 const shown=CHANNELS.filter(([id])=>!/^\dth$/.test(id)||grades.includes(id))
 const current=CHANNELS.find(([id])=>id===active)
 return <div className="pc" role="group" aria-label="Shared projector remote">
  <button type="button" className={'pc-thumb '+link} aria-expanded={preview} aria-label="Preview" title="Preview what students see" onClick={()=>setPreview(!preview)}>
   {thumb&&link==='live'?<iframe title="Projector thumbnail" src="/display/remote?preview=1" tabIndex={-1} aria-hidden="true"/>:<Icon name={current?.[2]??'display'}/>}
  </button>
  <div className="pc-channel" ref={channel.root}>
   <button type="button" className="pc-channel-btn" aria-haspopup="dialog" aria-expanded={channel.open} onClick={channel.toggle} title="Choose what the projector shows" aria-label={'On screen: '+(current?.[1]??'None')+(active==='timer'&&clock?' '+clock:'')}>
    <span className="pc-eyebrow">On screen</span>
    <span className="pc-now">{current?.[1]??'None'}{active==='timer'&&clock&&<span className="pc-clock">{clock}</span>}</span>
    <Icon name="down"/>
   </button>
   <div className="pc-pop pc-channels" role="dialog" aria-label="Projector channel" hidden={!channel.open}>
    <p className="pc-pop-title">Show on the projector</p>
    {shown.map(([id,label,icon,hint])=><button key={id} type="button" aria-pressed={active===id} disabled={id==='cfu'&&!classroomId} title={id==='cfu'&&!classroomId?'Select a class period first':undefined} onClick={()=>{show(id);channel.setOpen(false)}}>
     <Icon name={icon}/><span className="pc-opt"><span>{label}</span><small aria-hidden="true">{id==='cfu'&&!classroomId?'Select a class period first':id==='timer'&&clock?'Running · '+clock:hint}</small></span>{active===id&&<span className="pc-check" aria-hidden="true">✓</span>}
    </button>)}
    <p className="pc-pop-foot">Switching never interrupts your workspace or reloads the display.</p>
   </div>
  </div>
  <button type="button" className="pc-open" onClick={openProjector} title="Open the display window on the projector screen"><Icon name="external"/><span>Open Display</span></button>
  <span className={'pc-status '+link} role="status" title={DISPLAY_LINK_HELP[link]}><i aria-hidden="true"/><span>{DISPLAY_LINK_LABEL[link]}</span></span>
  <div className="pc-more" ref={more.root}>
   <button type="button" className="pc-icon" aria-label="Display options" aria-haspopup="dialog" aria-expanded={more.open} onClick={more.toggle} title="Display options"><Icon name="more"/></button>
   <div className="pc-pop pc-options" role="dialog" aria-label="Display options" hidden={!more.open}>
    <p className="pc-pop-title">Display window</p>
    <p className={'pc-link-help '+link}>{DISPLAY_LINK_HELP[link]}</p>
    <button type="button" onClick={reconnect}><Icon name="refresh"/><span className="pc-opt"><span>Reconnect</span><small aria-hidden="true">Find the display window that is already open</small></span></button>
    <button type="button" onClick={fullscreen} disabled={link!=='live'}><Icon name="expand"/><span className="pc-opt"><span>Full screen</span><small aria-hidden="true">{link==='live'?'Asks the display to go full screen (one click there)':'Open the display first'}</small></span></button>
    <button type="button" onClick={()=>{setPreview(true);more.setOpen(false)}}><Icon name="display"/><span className="pc-opt"><span>Preview</span><small aria-hidden="true">See what students see, here</small></span></button>
    <Link href="/teacher/display#display-settings" onClick={()=>more.setOpen(false)}><Icon name="settings"/><span className="pc-opt"><span>Display settings</span><small aria-hidden="true">Text size, lesson content and timers</small></span></Link>
   </div>
  </div>
  {preview&&<div className="cockpit-projector-preview" role="dialog" aria-label="Projector preview window">
   <div className="pc-preview-bar"><span><i className={'pc-dot '+link} aria-hidden="true"/>Preview · {current?.[1]??'Nothing selected'}</span><button type="button" className="pc-icon" onClick={()=>setPreview(false)} aria-label="Close preview">✕</button></div>
   <iframe title="Projector preview" src="/display/remote?preview=1"/>
  </div>}
  {error&&<span className="pc-error" role="alert">{error}</span>}
 </div>
}
