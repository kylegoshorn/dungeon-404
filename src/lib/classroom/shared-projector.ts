import {previewKey} from '../cfu/projector-preview.ts'

export type ProjectorChoice={kind:'lesson'|'timer'|'east-time'|'music';grade?:string;/** One class of the grade, when it has its own lesson today. */classroomId?:string;team?:string;scale:number}
export const PROJECTOR_CHOICE_EVENT='d404-projector-choice'
export const eastTimeTeamKey=(storageKey:string)=>storageKey+':east-time-team'
const validTeam=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value)
/** Keep grade text size when moving to East Time. East Time has its own safe-fit size. */
export function eastTimeChoice(previous:unknown,team:unknown):ProjectorChoice{
 const v=previous&&typeof previous==='object'?previous as {scale?:unknown}:null
 const scale=typeof v?.scale==='number'&&[.85,1,1.15,1.3,1.5].includes(v.scale)?v.scale:1
 return {kind:'east-time',scale,...(validTeam(team)?{team}:{})}
}

// A temporary checkpoint override. Leave the base lesson selection and room timer
// untouched, so leaving CFU restores the prior display without resetting clocks.
export const cfuProjectorKey=(storageKey:string)=>storageKey+':cfu-active'
export const CFU_PROJECTOR_EVENT='d404-cfu-projector'
export function readCfuProjector(storageKey:string):string|null{
 return localStorage.getItem(cfuProjectorKey(storageKey))
}
export function setCfuProjector(storageKey:string,classroomId:string,questionId?:string){
 if(questionId)localStorage.setItem(previewKey(classroomId),questionId)
 else localStorage.removeItem(previewKey(classroomId))
 localStorage.setItem(cfuProjectorKey(storageKey),classroomId)
 window.dispatchEvent(new Event(CFU_PROJECTOR_EVENT))
}
export function clearCfuProjector(storageKey:string){
 const classroomId=readCfuProjector(storageKey)
 if(classroomId)localStorage.removeItem(previewKey(classroomId))
 localStorage.removeItem(cfuProjectorKey(storageKey))
 window.dispatchEvent(new Event(CFU_PROJECTOR_EVENT))
}

export function sharedProjectorSource({cfu,periods,timer,choice,grades,fixedGrade,fixedScale=1}:{
 cfu:string|null;periods:string[];timer:boolean;choice:unknown;grades:string[];fixedGrade?:string;fixedScale?:number
}){
 if(cfu&&periods.includes(cfu))return '/display/checkpoint?c='+encodeURIComponent(cfu)+'&clean=1'
 if(timer)return '/display/timer?clean=1&room=1'
 if(fixedGrade&&grades.includes(fixedGrade))return '/display/lesson?clean=1&grade='+encodeURIComponent(fixedGrade)+'&scale='+fixedScale
 const v=choice&&typeof choice==='object'?choice as {kind?:string;grade?:string;classroomId?:unknown;team?:unknown;scale?:number}:null
 const scale=typeof v?.scale==='number'&&[.85,1,1.15,1.3,1.5].includes(v.scale)?v.scale:1
 if(v?.kind==='lesson'&&typeof v.classroomId==='string'&&periods.includes(v.classroomId))return '/display/lesson?clean=1&c='+encodeURIComponent(v.classroomId)+'&scale='+scale
 if(v?.kind==='lesson'&&v.grade&&grades.includes(v.grade))return '/display/lesson?clean=1&grade='+encodeURIComponent(v.grade)+'&scale='+scale
 if(v?.kind==='east-time')return '/display/east-time?clean=1'+(validTeam(v.team)?'&team='+encodeURIComponent(v.team):'')
 if(v?.kind==='music')return '/display/music'
 if(v?.kind==='timer')return '/display/timer?clean=1&room=1'
 return ''
}

// Display link (Premium Experience): the open display window reports that it is alive, so the teacher toolbar can
// show an honest connection state that survives a reload of the teacher's page. Same browser, same device only.
export const displayAliveKey=(storageKey:string)=>storageKey+':display-alive'
export const displayCommandKey=(storageKey:string)=>storageKey+':display-command'
export const DISPLAY_ALIVE_MS=2000,DISPLAY_STALE_MS=6000
export type DisplayLink='live'|'closed'|'blocked'|'none'
/** Pure: what the toolbar says about the display window. A heartbeat newer than DISPLAY_STALE_MS means live. */
export function displayLink(aliveAt:number|null,now:number,windowState:'unknown'|'open'|'closed'|'blocked'):DisplayLink{
 if(aliveAt!==null&&Number.isFinite(aliveAt)&&now-aliveAt>=0&&now-aliveAt<DISPLAY_STALE_MS)return 'live'
 if(windowState==='blocked')return 'blocked'
 if(windowState==='closed')return 'closed'
 return 'none'
}
export const DISPLAY_LINK_LABEL:Record<DisplayLink,string>={live:'Display live',closed:'Display closed',blocked:'Popup blocked',none:'Not connected'}
export const DISPLAY_LINK_HELP:Record<DisplayLink,string>={
 live:'The display window is open in this browser and responding.',
 closed:'The display window was closed. Open Display to bring it back.',
 blocked:'The browser blocked the display window. Allow pop-ups for this site, then Open Display.',
 none:'No display window is responding in this browser. Open Display, or Reconnect if it is already open.',
}
