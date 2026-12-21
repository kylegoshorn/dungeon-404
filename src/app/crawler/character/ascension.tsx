'use client'
import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { allocateAttributesAction, selectEvolutionAction } from '@/app/actions/ascension'
import { ATTRIBUTE_KEYS, emptyAllocation, type Attributes } from '@/lib/ascension/attributes'
import { EVOLUTION_STAGES, type EvolutionStage } from '@/lib/ascension/evolution'
import { allocationInput, createRequestKeys } from '@/lib/ascension/request-keys'
type Data = { highestLevel:number; allocated:Attributes; unspent:number; version:number; selectedStage:EvolutionStage|null }
type Props = { initial:Data; level:number; xp:number; race:string; klass:string; portrait:string|null; actualStage:EvolutionStage; fallback:boolean }
// Touch targets: at least 48 × 48 px, the student iPad accessibility rule (the shared .btn.sm is 36 px tall and "−"/"+" were 29 px wide).
const TOUCH={minHeight:48,minWidth:48}
const LOST='The connection dropped before the answer arrived. Nothing is applied twice: press the button again to retry.'
const labels: Record<string,string> = {str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}
export function AscensionPanel({initial,level,xp,race,klass,portrait,actualStage,fallback}: Props) {
 const router=useRouter()
 const [data,setData]=useState(initial), [draft,setDraft]=useState<Attributes>(emptyAllocation()), [msg,setMsg]=useState(''), [pending,start]=useTransition()
 // Review L-1: one request id per (kind, version, canonical payload). An identical retry after a lost response reuses
 // it (applied once); a changed allocation or stage, or a repeat after the version moved, gets a new one.
 const keys=useRef(createRequestKeys())
 // Fresh server data (after router.refresh) replaces stale local data, so "Progress changed" never wedges the panel.
 useEffect(()=>{ if(initial.version>data.version) setData(initial) },[initial,data.version])
 const total=ATTRIBUTE_KEYS.reduce((sum,k)=>sum+draft[k],0)
 function refused(error:string){ setMsg(/^Progress changed/.test(error)?'Your progress changed in another tab or by your teacher. The latest values are loaded; review and confirm again.':error); router.refresh() }
 function allocate() {
  const input=allocationInput(draft), version=data.version, key=keys.current.keyFor('allocate',version,input)
  start(async()=>{
   try{const r=await allocateAttributesAction(input,version,key);keys.current.settle('allocate',version,input)
    if(r.ok){setData(r.data);setDraft(emptyAllocation());setMsg('Attribute points saved.');router.refresh()}else refused(r.error)}
   catch{setMsg(LOST)}
  })
 }
 function select(stage:EvolutionStage) {
  const input={stage}, version=data.version, key=keys.current.keyFor('appearance',version,input)
  start(async()=>{
   try{const r=await selectEvolutionAction(stage,version,key);keys.current.settle('appearance',version,input)
    if(r.ok){setData(r.data);setMsg('Evolution selection saved.');router.refresh()}else refused(r.error)}
   catch{setMsg(LOST)}
  })
 }
 return <section className="panel stack" aria-labelledby="ascension-title">
  <div><p className="kicker">CHARACTER PROGRESSION</p><h2 id="ascension-title">Ascension</h2><p>Level {level} · {xp} XP · {race} · {klass}</p></div>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',alignItems:'center'}}>
   {portrait && <img src={portrait} width={176} height={176} alt="Your selected character evolution" style={{objectFit:'contain',maxWidth:'100%',height:'auto'}}/>}
   <div><strong>Appearance: {actualStage}</strong>{fallback && <p>The selected stage has no artwork yet; an earlier appearance is shown.</p>}<p>Lifetime highest level: {data.highestLevel}</p><p>Unlocked appearances remain available after season resets.</p></div>
  </div>
  <fieldset><legend>Choose an unlocked evolution</legend><div className="row" style={{gap:'.5rem',flexWrap:'wrap'}}>
   {EVOLUTION_STAGES.map(s=><button type="button" className="btn sm" style={TOUCH} key={s.id} disabled={pending||s.minLevel>data.highestLevel} aria-pressed={(data.selectedStage??actualStage)===s.id} onClick={()=>select(s.id)}>{s.id} · Lv {s.minLevel}</button>)}
  </div></fieldset>
  <fieldset><legend>Allocate attributes · {data.unspent} points available</legend><p>Each attribute starts at 10. Class, specialization and equipment bonuses are not available yet.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:'.65rem'}}>
    {ATTRIBUTE_KEYS.map(k=><div key={k} className="panel" style={{padding:'.65rem'}}><strong>{labels[k]} ({k.toUpperCase()})</strong><div>Current {10+data.allocated[k]} · Preview {10+data.allocated[k]+draft[k]}</div>
     <div className="row" style={{gap:'.5rem'}}><button type="button" className="btn sm" style={TOUCH} aria-label={`Remove one ${labels[k]} point`} disabled={pending||draft[k]===0} onClick={()=>setDraft({...draft,[k]:draft[k]-1})}>−</button><span>{draft[k]}</span><button type="button" className="btn sm" style={TOUCH} aria-label={`Add one ${labels[k]} point`} disabled={pending||total>=data.unspent} onClick={()=>setDraft({...draft,[k]:draft[k]+1})}>+</button></div></div>)}
   </div><p>{total} of {data.unspent} points selected. Review the preview before saving.</p>
   <button type="button" className="btn" style={TOUCH} disabled={pending||total===0||total>data.unspent} onClick={allocate}>Confirm allocation</button>
  </fieldset>{msg && <p role="status">{msg}</p>}
 </section>
}
