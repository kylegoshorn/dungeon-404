// Shared grade-level pacing projection. Period UUIDs are never used as curriculum identity.
export type TrackRow={id:string;itemId:string|null;origin:string;kind:string;position:number;label:string;date:string|null;status:string;published:boolean}
export type TrackClass={id:string;label:string;grade:string;version:number;rows:TrackRow[];flex:number;overflow:number;planned:boolean}
export const rowKey=(r:TrackRow)=>JSON.stringify([r.itemId,r.origin,r.kind,r.position,r.label,r.date,r.status==='skipped'])
export function gradeTracking(classes:TrackClass[],day:string){
 return ['6th','7th','8th'].filter(g=>classes.some(c=>c.grade===g)).map(grade=>{
  const cs=classes.filter(c=>c.grade===grade),first=cs[0],signature=JSON.stringify(first.rows.map(rowKey))
  const aligned=cs.every(c=>c.planned&&JSON.stringify(c.rows.map(rowKey))===signature)
  const rows=aligned?first.rows.map((r,i)=>{
   const all=cs.map(c=>c.rows[i]),done=all.every(a=>a.status==='completed')
   return {...r,status:r.status==='skipped'?'skipped':done?'completed':'planned',published:all.some(a=>a.published),partial:!done&&all.some(a=>a.status==='completed')}
  }):[]
  const live=rows.filter(r=>r.status!=='skipped')
  const todayRows=live.filter(r=>r.date===day)
  return {grade,classes:cs,aligned,rows:live,todayRows,total:live.length,completed:live.filter(r=>r.status==='completed').length,behind:live.filter(r=>r.status==='planned'&&r.date&&r.date<day).length,ahead:live.filter(r=>r.status==='completed'&&r.date&&r.date>day).length,flex:Math.min(...cs.map(c=>c.flex)),overflow:Math.max(...cs.map(c=>c.overflow))}
 })
}
