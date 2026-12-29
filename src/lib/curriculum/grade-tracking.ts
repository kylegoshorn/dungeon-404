import type { Entry } from './pacing-model.ts'
// Shared grade-level pacing projection. Period UUIDs are never used as curriculum identity.
export type TrackRow={id:string;itemId:string|null;origin:string;kind:string;position:number;label:string;date:string|null;status:string;published:boolean}
export type TrackClass={id:string;label:string;grade:string;version:number;rows:TrackRow[];flex:number;overflow:number;planned:boolean}
export const rowKey=(r:TrackRow)=>JSON.stringify([r.itemId,r.origin,r.kind,r.position,r.label,r.date,r.status==='skipped'])
const closed=(r:TrackRow)=>r.status!=='planned'||r.published
export const trackEntry=(e:Entry):TrackRow=>({id:e.id,itemId:e.itemId,origin:e.origin,kind:e.kind,position:e.position,label:e.label,date:e.plannedDate,status:e.status,published:Boolean(e.publishedAt)})
/** The rows of one grade side by side, matched by lesson and not by place: result[class][lesson]. Null when the classes do not agree, that is
 *  when a lesson still to come is missing in one of them, is of another kind, is in another order or (with `dates`) has another day.
 *  What one class already did (taught, prepared, excused, a review day of its own that is over) is its own history and does not split the grade. */
export function gradeRows(lists:TrackRow[][],dates=true):TrackRow[][]|null{
 const keyed=lists.map(rows=>{const n=new Map<string,number>();return new Map([...rows].sort((a,b)=>a.position-b.position).map(r=>{const k=r.origin==='curriculum'&&r.itemId?'lesson:'+r.itemId:[r.origin,r.itemId,r.kind,r.label].join(':'),c=(n.get(k)??0)+1;n.set(k,c);return [k+'#'+c,r] as const}))})
 const shared=keyed.map(m=>[...m].filter(([k])=>keyed.every(o=>o.has(k))))
 if(keyed.some((m,i)=>[...m].some(([k,r])=>!closed(r)&&!shared[i].some(([s])=>s===k))))return null
 const agree=shared.every(list=>list.every(([k,x],i)=>{const [key,y]=shared[0][i];return k===key&&(x.status==='skipped'||y.status==='skipped'||x.kind===y.kind&&x.label===y.label)&&(!dates||closed(x)||closed(y)||x.date===y.date)}))
 return agree?shared.map(list=>list.map(([,r])=>r)):null
}
export function gradeTracking(classes:TrackClass[],day:string){
 return ['6th','7th','8th'].filter(g=>classes.some(c=>c.grade===g)).map(grade=>{
  const cs=classes.filter(c=>c.grade===grade),joined=cs.every(c=>c.planned)?gradeRows(cs.map(c=>c.rows)):null,aligned=joined!==null
  const rows=joined?joined[0].map((r,i)=>{
   const all=joined.map(rs=>rs[i]).filter(a=>a.status!=='skipped'),done=all.length>0&&all.every(a=>a.status==='completed')
   return {...r,status:!all.length?'skipped':done?'completed':'planned',published:all.some(a=>a.published),partial:!done&&all.some(a=>a.status==='completed')}
  }):[]
  const live=rows.filter(r=>r.status!=='skipped')
  const todayRows=live.filter(r=>r.date===day)
  return {grade,classes:cs,aligned,rows:live,todayRows,total:live.length,completed:live.filter(r=>r.status==='completed').length,behind:live.filter(r=>r.status==='planned'&&r.date&&r.date<day).length,ahead:live.filter(r=>r.status==='completed'&&r.date&&r.date>day).length,flex:Math.min(...cs.map(c=>c.flex)),overflow:Math.max(...cs.map(c=>c.overflow))}
 })
}

export function trackRow(r:any):TrackRow{return {id:String(r.id),itemId:r.item_id?String(r.item_id):null,origin:String(r.origin),kind:String(r.kind),position:Number(r.position),label:String(r.label),date:r.planned_date?String(r.planned_date).slice(0,10):null,status:String(r.status),published:Boolean(r.published_at)}}
