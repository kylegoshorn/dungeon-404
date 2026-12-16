'use client'
import {useEffect,useState} from 'react'
export function RemoteScreen({storageKey,grades,periods}:{storageKey:string;grades:string[];periods:string[]}){
 const [src,setSrc]=useState('')
 useEffect(()=>{const read=()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)||'null');const scale=[.85,1,1.15,1.3,1.5].includes(v?.scale)?v.scale:1
 if(v?.kind==='lesson'&&grades.includes(v.grade))setSrc('/display/lesson?clean=1&grade='+encodeURIComponent(v.grade)+'&scale='+scale)
 else if(v?.kind==='timer'&&periods.includes(v.period))setSrc('/display/timer?clean=1&c='+encodeURIComponent(v.period))
 else setSrc('')
 }catch{setSrc('')}};read();const changed=(e:StorageEvent)=>{if(e.key===storageKey||e.key===null)read()};window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed)},[storageKey,grades,periods])
 return <main id="main" style={{width:'100%',height:'100dvh',background:'#0b1119',display:'grid',placeItems:'center'}}>{src?<iframe title="Classroom display" src={src} style={{width:'100%',height:'100%',border:0}} allowFullScreen/>:<h1>Classroom display ready</h1>}</main>
}
