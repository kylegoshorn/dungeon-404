'use client'
import {useEffect,useState} from 'react'
import {HallAvatar,type HallMood} from './hall-avatar'
import {loadPrefs} from '@/lib/client/sfx'

/** Projector-only decorative motion. Audio remains governed by classroom sound policy. */
export function ProjectorHallAvatar({mood}:{mood:HallMood}){
 const [animate,setAnimate]=useState(false)
 useEffect(()=>{
  const sync=()=>setAnimate(loadPrefs().motion==='auto')
  sync();window.addEventListener('storage',sync);window.addEventListener('d404-prefs',sync)
  return()=>{window.removeEventListener('storage',sync);window.removeEventListener('d404-prefs',sync)}
 },[])
 return <HallAvatar mood={mood} size={128} decorative className={animate?'projector-hall-motion':''}/>
}
