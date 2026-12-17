/** Keep the teacher's exact agenda; don't generate or silently omit objectives. */
export function missionLines(value:string){
 return value.split(/\n+/).map(s=>s.trim()).filter(Boolean).map(s=>s.replace(/^\s*(?:[-•]|\d+[.)])\s+/,''))
}
export function progressPercent(completed:number,total:number){return total>0?Math.max(0,Math.min(100,Math.round(completed/total*100))):0}

/** A literal no-work announcement is not a written prompt (legacy imported data can say this). */
export function hasWrittenPrompt(text:string){return !!text.trim()&&!/^(?:no (?:written )?bell[\s-]*work(?: (?:today|required))?|none|n\/a)[\s.!:]*$/i.test(text.trim())}
export function showTypingReminder(grade:string){return grade==='6th'}
export function fitProjector(width:number,height:number,contentWidth:number,contentHeight:number){
 const scale=Math.min(1,width/Math.max(1,contentWidth),height/Math.max(1,contentHeight))
 return {scale,left:Math.max(0,(width-contentWidth*scale)/2)}
}
