'use client'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { allocateAttributesAction, selectEvolutionAction } from '@/app/actions/ascension'
import { ATTRIBUTE_KEYS, emptyAllocation, type Attributes } from '@/lib/ascension/attributes'
import { EVOLUTION_STAGES, type EvolutionStage } from '@/lib/ascension/evolution'
type Data = { highestLevel:number; allocated:Attributes; unspent:number; version:number; selectedStage:EvolutionStage|null }
type Props = { initial:Data; level:number; xp:number; race:string; klass:string; portrait:string|null; actualStage:EvolutionStage; fallback:boolean }
const labels: Record<string,string> = {str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}
export function AscensionPanel({initial,level,xp,race,klass,portrait,actualStage,fallback}: Props) {
 const router=useRouter()
 const [data,setData]=useState(initial), [draft,setDraft]=useState<Attributes>(emptyAllocation()), [msg,setMsg]=useState(''), [pending,start]=useTransition()
 const allocationId=useRef<string|null>(null), stageId=useRef<string|null>(null)
 const total=ATTRIBUTE_KEYS.reduce((sum,k)=>sum+draft[k],0)
 function allocate() {
  allocationId.current ??= crypto.randomUUID()
  const key=allocationId.current
  start(async()=>{const r=await allocateAttributesAction(draft,data.version,key);if(r.ok){setData(r.data);setDraft(emptyAllocation());allocationId.current=null;setMsg('Attribute points saved.');router.refresh()}else setMsg(r.error)})
 }
 function select(stage:EvolutionStage) {
  stageId.current ??= crypto.randomUUID()
  const key=stageId.current
  start(async()=>{const r=await selectEvolutionAction(stage,data.version,key);if(r.ok){setData(r.data);stageId.current=null;setMsg('Evolution selection saved.');router.refresh()}else setMsg(r.error)})
 }
 return <section className="panel stack" aria-labelledby="ascension-title">
  <div><p className="kicker">CHARACTER PROGRESSION</p><h2 id="ascension-title">Ascension</h2><p>Level {level} · {xp} XP · {race} · {klass}</p></div>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',alignItems:'center'}}>
   {portrait && <img src={portrait} width={176} height={176} alt="Your selected character evolution" style={{objectFit:'contain',maxWidth:'100%',height:'auto'}}/>}
   <div><strong>Appearance: {actualStage}</strong>{fallback && <p>The selected stage has no artwork yet; an earlier appearance is shown.</p>}<p>Lifetime highest level: {data.highestLevel}</p><p>Unlocked appearances remain available after season resets.</p></div>
  </div>
  <fieldset><legend>Choose an unlocked evolution</legend><div className="row" style={{gap:'.5rem',flexWrap:'wrap'}}>
   {EVOLUTION_STAGES.map(s=><button type="button" className="btn sm" key={s.id} disabled={pending||s.minLevel>data.highestLevel} aria-pressed={(data.selectedStage??actualStage)===s.id} onClick={()=>select(s.id)}>{s.id} · Lv {s.minLevel}</button>)}
  </div></fieldset>
  <fieldset><legend>Allocate attributes · {data.unspent} points available</legend><p>Each attribute starts at 10. Class, specialization and equipment bonuses are not available yet.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:'.65rem'}}>
    {ATTRIBUTE_KEYS.map(k=><div key={k} className="panel" style={{padding:'.65rem'}}><strong>{labels[k]} ({k.toUpperCase()})</strong><div>Current {10+data.allocated[k]} · Preview {10+data.allocated[k]+draft[k]}</div>
     <div className="row" style={{gap:'.5rem'}}><button type="button" className="btn sm" aria-label={`Remove one ${labels[k]} point`} disabled={pending||draft[k]===0} onClick={()=>setDraft({...draft,[k]:draft[k]-1})}>−</button><span>{draft[k]}</span><button type="button" className="btn sm" aria-label={`Add one ${labels[k]} point`} disabled={pending||total>=data.unspent} onClick={()=>setDraft({...draft,[k]:draft[k]+1})}>+</button></div></div>)}
   </div><p>{total} of {data.unspent} points selected. Review the preview before saving.</p>
   <button type="button" className="btn" disabled={pending||total===0||total>data.unspent} onClick={allocate}>Confirm allocation</button>
  </fieldset>{msg && <p role="status">{msg}</p>}
 </section>
}
