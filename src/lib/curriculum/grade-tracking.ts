// Shared grade-level pacing projection. Period UUIDs are never used as curriculum identity.
export type TrackRow={id:string;itemId:string|null;origin:string;kind:string;position:number;label:string;date:string|null;status:string;published:boolean}
export type TrackClass={id:string;label:string;grade:string;version:number;rows:TrackRow[];flex:number;overflow:number;planned:boolean}
export const rowKey=(r:TrackRow)=>JSON.stringify([r.itemId,r.origin,r.kind,r.position,r.label,r.date,r.status==='skipped'])
const closed=(r:TrackRow)=>r.status!=='planned'||r.published
/** Class plans of one grade agree when they hold the same lessons and every lesson still to come has the same day. What one class already
 *  did (taught, prepared, excused) is its own history and does not split the grade. */
export const plansAgree=(a:TrackRow[],b:TrackRow[])=>a.length===b.length&&a.every((x,i)=>{const y=b[i];return x.itemId===y.itemId&&x.origin===y.origin&&x.kind===y.kind&&x.label===y.label&&(closed(x)||closed(y)||x.date===y.date)})
export function gradeTracking(classes:TrackClass[],day:string){
 return ['6th','7th','8th'].filter(g=>classes.some(c=>c.grade===g)).map(grade=>{
  const cs=classes.filter(c=>c.grade===grade),first=cs[0]
  const aligned=cs.every(c=>c.planned&&plansAgree(first.rows,c.rows))
  const rows=aligned?first.rows.map((r,i)=>{
   const all=cs.map(c=>c.rows[i]).filter(a=>a.status!=='skipped'),done=all.length>0&&all.every(a=>a.status==='completed')
   return {...r,status:!all.length?'skipped':done?'completed':'planned',published:all.some(a=>a.published),partial:!done&&all.some(a=>a.status==='completed')}
  }):[]
  const live=rows.filter(r=>r.status!=='skipped')
  const todayRows=live.filter(r=>r.date===day)
  return {grade,classes:cs,aligned,rows:live,todayRows,total:live.length,completed:live.filter(r=>r.status==='completed').length,behind:live.filter(r=>r.status==='planned'&&r.date&&r.date<day).length,ahead:live.filter(r=>r.status==='completed'&&r.date&&r.date>day).length,flex:Math.min(...cs.map(c=>c.flex)),overflow:Math.max(...cs.map(c=>c.overflow))}
 })
}

export function trackRow(r:any):TrackRow{return {id:String(r.id),itemId:r.item_id?String(r.item_id):null,origin:String(r.origin),kind:String(r.kind),position:Number(r.position),label:String(r.label),date:r.planned_date?String(r.planned_date).slice(0,10):null,status:String(r.status),published:Boolean(r.published_at)}}
