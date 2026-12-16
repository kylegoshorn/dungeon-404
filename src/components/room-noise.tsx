'use client'
import {useEffect,useRef,useState} from 'react'
type Reading={level:number;mode:'off'|'demo'|'live';at:number}
const OFF:Reading={level:0,mode:'off',at:0}
const clamp=(n:number)=>Math.round(Math.max(0,Math.min(100,n)))
/** No audio recording, network transmission, or persisted readings. Only an ephemeral
 * relative volume number travels between same-origin windows via BroadcastChannel.
 * Live capture is separately gated by the deployment and a deliberate teacher click. */
export function RoomNoise({channelKey,projector,liveAllowed=false}:{channelKey:string;projector:boolean;liveAllowed?:boolean}){
 const [reading,setReading]=useState<Reading>(OFF),[sensitivity,setSensitivity]=useState(2),[demo,setDemo]=useState(30),[message,setMessage]=useState(''),[pending,setPending]=useState(false)
 const channel=useRef<BroadcastChannel|null>(null),stream=useRef<MediaStream|null>(null),audio=useRef<AudioContext|null>(null),interval=useRef<ReturnType<typeof setInterval>|null>(null),generation=useRef(0),gain=useRef(2),current=useRef<Reading>(OFF)
 gain.current=sensitivity
 const send=(level:number,mode:Reading['mode'])=>{const v={level:clamp(level),mode,at:Date.now()};current.current=v;setReading(v);channel.current?.postMessage(v)}
 function release(){generation.current++;if(interval.current!==null){clearInterval(interval.current);interval.current=null}stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;const a=audio.current;audio.current=null;if(a)void a.close().catch(()=>{})}
 function stop(){release();setPending(false);send(0,'off')}
 useEffect(()=>{
   if(typeof BroadcastChannel==='undefined'){setMessage('This browser cannot share noise levels across windows.');return}
   const c=new BroadcastChannel(channelKey+':noise');channel.current=c
   c.onmessage=e=>{const v=e.data as Reading;if(projector&&['off','demo','live'].includes(v?.mode)&&Number.isFinite(v?.level)&&Number.isFinite(v?.at))setReading({level:clamp(v.level),mode:v.mode,at:v.at})}
   const heartbeat=setInterval(()=>{if(!projector&&current.current.mode==='demo'){const v={...current.current,at:Date.now()};current.current=v;c.postMessage(v)}if(projector)setReading(v=>v.mode!=='off'&&Date.now()-v.at>2500?OFF:v)},500)
   const hide=()=>{if(!projector){release();send(0,'off');setPending(false)}}
   window.addEventListener('pagehide',hide)
   return()=>{clearInterval(heartbeat);window.removeEventListener('pagehide',hide);release();if(!projector)c.postMessage(OFF);c.close();channel.current=null}
 },[channelKey,projector])
 async function startLive(){
   if(!liveAllowed||projector||pending)return
   stop();setPending(true);setMessage('');const token=++generation.current
   try{
     if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone access is unavailable.')
     const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false},video:false})
     if(token!==generation.current){mic.getTracks().forEach(t=>t.stop());return}
     stream.current=mic;const ctx=new AudioContext();audio.current=ctx;await ctx.resume()
     if(token!==generation.current)return
     const analyser=ctx.createAnalyser();analyser.fftSize=1024;ctx.createMediaStreamSource(mic).connect(analyser)
     const samples=new Float32Array(analyser.fftSize);let smooth=0
     interval.current=setInterval(()=>{if(!mic.active||ctx.state!=='running'){stop();setMessage('Microphone stopped.');return}analyser.getFloatTimeDomainData(samples);let sum=0;for(const n of samples)sum+=n*n;const rms=Math.sqrt(sum/samples.length);smooth=.65*smooth+.35*clamp(rms*1000*gain.current);send(smooth,'live')},125)
     send(0,'live');setPending(false)
   }catch{if(token===generation.current){stop();setMessage('Microphone unavailable or permission denied. The timer still works.')}}
 }
 const status=reading.level<40?'Quiet':reading.level<70?'Moderate':'Too loud'
 return <section className="room-noise" aria-label="Room noise meter">
   {(reading.mode!=='off'||!projector)&&<><div className="room-noise-head"><strong>ROOM NOISE</strong><span>{reading.mode==='off'?'Off':reading.mode==='demo'?'Demo · '+status:status}</span></div><div className="room-noise-bars" role="meter" aria-label="Relative noise level (not decibels)" aria-valuemin={0} aria-valuemax={100} aria-valuenow={reading.level}>{Array.from({length:24},(_,i)=><span key={i} style={{height:(35+i*2.7)+'%',background:i<10?'#65d3a0':i<17?'#f2c56d':'#f48787',opacity:reading.level>i/24*100?.95:.12}}/>)}</div></>}
   {!projector&&<div className="stack room-noise-controls"><div className="row wrap"><button className="btn ghost" onClick={()=>{stop();send(demo,'demo')}}>Try demo meter</button>{liveAllowed&&<button className="btn" disabled={pending} onClick={()=>void startLive()}>{pending?'Requesting permission…':'Enable microphone'}</button>}<button className="btn ghost" disabled={reading.mode==='off'&&!pending} onClick={stop}>Turn off</button></div>
   {reading.mode==='demo'&&<label>Simulated noise level<input type="range" min={0} max={100} value={demo} onChange={e=>{const n=Number(e.target.value);setDemo(n);send(n,'demo')}}/></label>}
   {reading.mode==='live'&&<label>Microphone sensitivity<input type="range" min={1} max={8} step={.5} value={sensitivity} onChange={e=>setSensitivity(Number(e.target.value))}/></label>}
   <p className="small muted">{liveAllowed?'Enable only with district authorization. Audio is analyzed locally, never recorded or uploaded.':'Live microphone access is disabled pending district authorization. Demo mode uses simulated levels only.'} Relative noise, not calibrated decibels.</p>{message&&<p role="status">{message}</p>}</div>}
 </section>
}
