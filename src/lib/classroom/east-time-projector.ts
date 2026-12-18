import {clearCfuProjector,eastTimeChoice,eastTimeTeamKey,PROJECTOR_CHOICE_EVENT} from './shared-projector.ts'
import {setRoomProjector} from './timer-projector.ts'

/** Select the base East Time display without stopping any active clock.
 * A specific team was selected from East Time settings; quick switches reuse it.
 * null clears the remembered team; undefined uses the last team or today's default.
 */
export function showEastTimeProjector(storageKey:string,team?:string|null){
 let previous:unknown=null
 try{previous=JSON.parse(localStorage.getItem(storageKey)||'null')}catch{}
 const selected=eastTimeChoice(previous,team===undefined?localStorage.getItem(eastTimeTeamKey(storageKey)):team)
 if(team!==undefined){
  if(selected.team)localStorage.setItem(eastTimeTeamKey(storageKey),selected.team)
  else localStorage.removeItem(eastTimeTeamKey(storageKey))
 }
 localStorage.setItem(storageKey,JSON.stringify(selected))
 clearCfuProjector(storageKey)
 setRoomProjector(storageKey+':room-timer',false)
 window.dispatchEvent(new Event(PROJECTOR_CHOICE_EVENT))
 return selected
}
