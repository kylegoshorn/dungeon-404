'use client'
import {useEffect,useState} from 'react'
import {setRoomProjector,roomProjectorKey,ROOM_PROJECTOR_EVENT} from '@/lib/classroom/timer-projector'
import Link from 'next/link'
type Choice={kind:'lesson'|'timer';grade?:string;scale:number}
export function TodayProjector({storageKey,grades}:{storageKey:string;grades:{grade:string;ready:boolean}[]}){
 const [active,setActive]=useState(''),[error,setError]=useState('')
 const roomKey=storageKey+':room-timer'
 function read(){try{const choice=JSON.parse(localStorage.getItem(storageKey)||'null') as Choice|null;setActive(localStorage.getItem(roomProjectorKey(roomKey))==='on'||choice?.kind==='timer'?'timer':grades.some(g=>g.grade===choice?.grade)?choice!.grade!:'')}catch{setActive('')}}
 useEffect(()=>{read();const sync=()=>read();window.addEventListener('storage',sync);window.addEventListener(ROOM_PROJECTOR_EVENT,sync);return()=>{window.removeEventListener('storage',sync);window.removeEventListener(ROOM_PROJECTOR_EVENT,sync)}},[storageKey,grades])
 function show(grade:string){try{if(grade==='timer')setRoomProjector(roomKey,true);else{const previous=JSON.parse(localStorage.getItem(storageKey)||'null') as Choice|null;const scale=[.85,1,1.15,1.3,1.5].includes(previous?.scale??1)?previous?.scale??1:1;localStorage.setItem(storageKey,JSON.stringify({kind:'lesson',grade,scale}));setRoomProjector(roomKey,false)}read();setError('')}catch{setError('Browser storage is blocked. Use the same browser for the shared projector.')}}
 return <section className="home-section" aria-label="Projector controls"><div className="home-section-head"><h2>Projector controls</h2><Link href="/teacher/display">Display settings →</Link></div><div className="home-projector-grid">{grades.map(g=><button key={g.grade} className={'btn '+(active===g.grade?'primary':'ghost')} type="button" aria-pressed={active===g.grade} disabled={!g.ready} title={g.ready?'Show '+g.grade+' grade':'Prepare today’s lesson first'} onClick={()=>show(g.grade)}>{g.grade} Grade</button>)}<button className={'btn '+(active==='timer'?'primary':'ghost')} type="button" aria-pressed={active==='timer'} onClick={()=>show('timer')}>Timer</button></div><a className="home-open-projector" href="/display/remote" target="_blank" rel="noreferrer">↗ Open shared projector</a><p className="home-projector-status" role="status">{active?'Selected projector: '+(active==='timer'?'Timer':active+' Grade'):'Choose a prepared grade or Timer.'} <Link href="/teacher/timer">Set timer →</Link></p>{error&&<p role="alert" className="notice warn">{error}</p>}</section>
}
