/** Keep the teacher's exact agenda; don't generate or silently omit objectives. */
export function missionLines(value:string){
 return value.split(/\n+/).map(s=>s.trim()).filter(Boolean).map(s=>s.replace(/^\s*(?:[-•]|\d+[.)])\s+/,''))
}
export function progressPercent(completed:number,total:number){return total>0?Math.max(0,Math.min(100,Math.round(completed/total*100))):0}
