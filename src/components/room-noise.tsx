'use client'
import {useEffect,useState} from 'react'
/** Decorative music visualization only. No microphone, audio capture, Spotify
 * connection, audio analysis or network traffic. Sync only the on/off preference. */
export function MusicVisualizer({channelKey,projector}:{channelKey:string;projector:boolean}){
 const key=channelKey+':music-visualizer'
 const [enabled,setEnabled]=useState(false),[error,setError]=useState('')
 useEffect(()=>{
   const read=()=>{try{setEnabled(localStorage.getItem(key)==='on')}catch{setEnabled(false)}}
   read();const sync=(e:StorageEvent)=>{if(e.key===key||e.key===null)read()}
   window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync)
 },[key])
 function toggle(){try{localStorage.setItem(key,enabled?'off':'on');setEnabled(!enabled);setError('')}catch{setError('Browser storage is unavailable.')}}
 if(projector&&!enabled)return null
 return <section className="room-noise music-visualizer" aria-label="Decorative music visualizer">
   {enabled&&<><div className="room-noise-head"><strong>MUSIC MODE</strong><span>♫</span></div>
   <div className="music-bars" aria-hidden="true">{Array.from({length:40},(_,i)=><span key={i} style={{height:(30+(i*37%70))+'%',animationDuration:(.65+(i*19%85)/100)+'s',animationDelay:-(i*13%90)/100+'s',background:i<13?'#67d6e5':i<27?'#bc9af8':'#ffc478'}}/>)}</div></>}
   {!projector&&<div className="stack room-noise-controls"><button type="button" className="btn ghost" aria-pressed={enabled} onClick={toggle}>{enabled?'♫ Music visualizer: On':'♫ Music visualizer: Off'}</button>
   <p className="small muted">Decorative animation for music playing separately in Spotify. Does not listen to or sync with audio.</p>{error&&<p role="status">{error}</p>}</div>}
 </section>
}
