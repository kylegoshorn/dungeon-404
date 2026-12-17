import {previewKey} from '../cfu/projector-preview.ts'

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
 const v=choice&&typeof choice==='object'?choice as {kind?:string;grade?:string;scale?:number}:null
 const scale=typeof v?.scale==='number'&&[.85,1,1.15,1.3,1.5].includes(v.scale)?v.scale:1
 if(v?.kind==='lesson'&&v.grade&&grades.includes(v.grade))return '/display/lesson?clean=1&grade='+encodeURIComponent(v.grade)+'&scale='+scale
 if(v?.kind==='timer')return '/display/timer?clean=1&room=1'
 return ''
}
