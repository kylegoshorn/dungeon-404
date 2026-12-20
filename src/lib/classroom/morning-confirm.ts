/** Coordinate grade confirmations independently so one failure never rolls back another grade. */
export type MorningTask<T>={grade:string;locked:boolean;partial:boolean;noInstruction:boolean;plan:T|null}
export type MorningResult={grade:string;status:'confirmed'|'already-confirmed'|'requires-attention'|'no-instruction';message:string}
export async function confirmMorningGrades<T>(tasks:MorningTask<T>[],send:(plan:T)=>Promise<{ok:true}|{ok:false;error:string}>):Promise<MorningResult[]>{
 const results:MorningResult[]=[]
 for(const task of tasks){
  if(task.noInstruction){results.push({grade:task.grade,status:'no-instruction',message:'No instruction scheduled.'});continue}
  if(task.partial){results.push({grade:task.grade,status:'requires-attention',message:'Some periods are already prepared. Review them before confirming.'});continue}
  if(task.locked){results.push({grade:task.grade,status:'already-confirmed',message:'Already confirmed.'});continue}
  if(!task.plan){results.push({grade:task.grade,status:'requires-attention',message:'Choose a valid lesson before confirming.'});continue}
  try{const r=await send(task.plan);results.push(r.ok?{grade:task.grade,status:'confirmed',message:'Confirmed.'}:{grade:task.grade,status:'requires-attention',message:r.error})}
  catch{results.push({grade:task.grade,status:'requires-attention',message:'Could not confirm the result. Refresh before retrying.'})}
 }
 return results
}
