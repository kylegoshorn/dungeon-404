import { frozen, relay, type Entry } from './pacing-model.ts'

/** Only relay the affected suffix. Preserve published/completed/skipped and earlier school days. */
export function previewQuarterCalendar(entries:Entry[],oldDates:string[],newDates:string[],today:string){
 const oldSet=new Set(oldDates),nextSet=new Set(newDates)
 const changed=[...new Set([...oldDates.filter(d=>!nextSet.has(d)),...newDates.filter(d=>!oldSet.has(d))])].sort()
 const removed=oldDates.filter(d=>!nextSet.has(d))
 const protectedEntry=(e:Entry)=>frozen(e)||Boolean(e.plannedDate&&e.plannedDate<today)
 if(changed.some(d=>d<today))throw Error('Past instructional dates cannot be changed.')
 // A lesson the class was already taught on an earlier day is history of that earlier day: the date it was planned for may become a day off.
 const taughtAhead=(e:Entry)=>e.status==='completed'&&Boolean(e.completedOn&&e.plannedDate&&e.completedOn<e.plannedDate)
 if(entries.some(e=>protectedEntry(e)&&e.status!=='skipped'&&!taughtAhead(e)&&e.plannedDate&&removed.includes(e.plannedDate)))throw Error('A published or completed lesson is on a removed date. Its history must be preserved.')
 const first=changed[0]
 const from=first?entries.findIndex(e=>!protectedEntry(e)&&(!e.plannedDate||e.plannedDate>=first)):-1
 const protectedRows=entries.map(e=>protectedEntry(e)&&!frozen(e)?{...e,publishedAt:'protected'}:e)
 // Days are only taken away: later lessons move only as far as needed, so a day left open on purpose is not filled by pulling lessons earlier.
 const keep=changed.length===removed.length?Object.fromEntries(entries.filter(e=>e.plannedDate).map(e=>[e.id,e.plannedDate!])):{}
 const moved=from<0?new Map(entries.map(e=>[e.id,e.plannedDate])):relay(protectedRows,from,newDates.filter(d=>d>=first&&d>=today),keep)
 const changes=entries.filter(e=>!protectedEntry(e)&&moved.get(e.id)!==e.plannedDate).map(e=>({id:e.id,label:e.label,before:e.plannedDate,after:moved.get(e.id)??null}))
 const overflow=entries.filter(e=>e.status==='planned'&&!e.publishedAt&&!moved.get(e.id)).length
 return {changes,overflow,removed}
}
