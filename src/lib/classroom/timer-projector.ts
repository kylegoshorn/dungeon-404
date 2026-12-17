import type {TimerOp} from './timer-model.ts'
import {clearCfuProjector} from './shared-projector.ts'

// Keep the room timer's countdown separate from the temporary projector override.
// Null means a pause, extension while paused, or settings edit leaves the current display alone.
export function timerProjectorIntent(op:TimerOp,state:'idle'|'running'|'paused'):boolean|null{
 if(op.op==='reset')return false
 if(op.op==='start'||op.op==='until'||op.op==='resume'||(op.op==='extend'&&state==='running'))return true
 return null
}
export const roomProjectorKey=(roomKey:string)=>roomKey+':projector-active'
export const ROOM_PROJECTOR_EVENT='d404-room-projector'
export function setRoomProjector(roomKey:string,active:boolean){
 const key=roomProjectorKey(roomKey)
 if(active){localStorage.setItem(key,'on');if(roomKey.endsWith(':room-timer'))clearCfuProjector(roomKey.slice(0,-':room-timer'.length))}
 else localStorage.removeItem(key)
 window.dispatchEvent(new Event(ROOM_PROJECTOR_EVENT))
}
