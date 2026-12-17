/** Prefer the active on-time countdown during overlapping submission windows.
 * After all active cutoffs have passed, show the most recently opened period.
 * The individual period view stays scoped to that period. */
export function projectorSession<T extends {opens_at:Date|string;deadline:Date|string;closes_at:Date|string}>(sessions:T[],now:Date):T|undefined{
 const t=now.getTime(),ms=(v:Date|string)=>new Date(v).getTime()
 const active=sessions.filter(s=>ms(s.opens_at)<=t&&t<=ms(s.closes_at)).sort((a,b)=>ms(b.opens_at)-ms(a.opens_at))
 return active.find(s=>t<=ms(s.deadline))??active[0]
}
