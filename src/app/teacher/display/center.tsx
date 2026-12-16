'use client'
import {useEffect,useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import {gradeLessonAction} from '@/app/actions/grade-display'
import type {LessonFields} from '@/lib/curriculum/lesson-edit-model'
import {MissionTimer} from '@/components/mission-timer'
type Option={id:string;key:string;version:number;label:string;fields:LessonFields;openingMode:string}
type Group={grade:string;options:Option[];selected:string;lastLesson:{label:string;date:string}|null;locked:boolean;partial:boolean;periods:{id:string;label:string;title:string|null}[]}
type Choice={kind:'lesson'|'timer';grade?:string;period?:string;scale:number}
const EMPTY:LessonFields={title:'',objective:'',opening:'',agenda:'',successCriteria:'',standards:'',turnIn:'',location:'',teacherNotes:''}
const scales=[.85,1,1.15,1.3,1.5]
const fmt=(iso:string)=>new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Indiana/Indianapolis'})
function GradeCard({g,today,show}:{g:Group;today:string;show:()=>void}){
 const router=useRouter(),[id,setId]=useState(g.selected),[custom,setCustom]=useState(!g.options.length),[f,setF]=useState<LessonFields>(g.options.find(x=>x.id===g.selected)?.fields??EMPTY),[mode,setMode]=useState(g.options.find(x=>x.id===g.selected)?.openingMode??(g.grade==='6th'?'typing':'written-required')),[ann,setAnn]=useState(''),[msg,setMsg]=useState(''),[done,setDone]=useState(false),[busy,start]=useTransition()
 const opt=g.options.find(x=>x.id===id),locked=g.locked||done,index=g.options.findIndex(x=>x.id===id)
 const pick=(value:string)=>{setId(value);const next=g.options.find(x=>x.id===value);setF(next?.fields??EMPTY);setMode(next?.openingMode??(g.grade==='6th'?'typing':'written-required'))}
 const lock=()=>{if(custom&&!f.title.trim()){setMsg('Enter a lesson title.');return}if(!custom&&!opt){setMsg('Choose a lesson.');return}if(!confirm('Lock today’s '+g.grade+' grade activity for '+g.periods.map(p=>p.label).join(', ')+'? Existing Bell Work cannot be replaced.'))return
 start(async()=>{const r=await gradeLessonAction('lock',{grade:g.grade,date:today,itemId:opt?.id??null,version:opt?.version??null,custom:custom?{...f,announcements:ann}:null,openingMode:custom?mode:undefined})
 if(!r.ok){setMsg(r.error);return}setDone(true);setMsg(r.result.map((p:{label:string;deadline:string|null})=>p.label+': '+(p.deadline?'on time until '+fmt(p.deadline):'display only')).join(' · '));router.refresh()})
 }
 return <section className="panel stack"><div className="row"><h2>{g.grade} Grade</h2><span className="spacer"/><strong>{locked?'Locked for today':'Not locked'}</strong></div>
 <p className="small muted">{g.periods.map(p=>p.label+(p.title?' · '+p.title:'')).join(' | ')}</p>
 {g.partial&&<p className="notice warn">Some periods were already prepared separately. Review those sessions in Bell Work; this screen will not overwrite them.</p>}
 {g.lastLesson&&<p className="small muted">Last locked curriculum lesson: <strong>{g.lastLesson.label}</strong> · {g.lastLesson.date}</p>}
 <div className="row"><button className="btn" aria-label={`Previous ${g.grade} grade lesson`} disabled={locked||busy||index<=0} onClick={()=>pick(g.options[index-1].id)}>‹ Prev</button><label style={{flex:1,minWidth:"min(100%,240px)"}}>Instructional day<select value={id} disabled={locked||busy} onChange={e=>pick(e.target.value)}><option value="">Custom / no lesson</option>{g.options.map(o=><option value={o.id} key={o.id}>{o.label}</option>)}</select></label><button className="btn" aria-label={`Next ${g.grade} grade lesson`} disabled={locked||busy||index>=g.options.length-1} onClick={()=>pick(g.options[index+1].id)}>Next ›</button><label className="row"><input type="checkbox" checked={custom} disabled={locked||busy} onChange={e=>setCustom(e.target.checked)}/>Custom</label></div>
 {!custom&&opt&&!locked&&<p><strong>{g.grade==='6th'?'Opening':'Bell Work'}:</strong> {opt.fields.opening||'No written Bell Work'}</p>}
 {custom&&!locked&&<div className="stack qd-form"><p className="small muted">Custom days do not move the remembered curriculum lesson.</p><label>Title<input value={f.title} onChange={e=>setF({...f,title:e.target.value})}/></label>{g.grade!=='6th'&&<label>Opening type<select value={mode} onChange={e=>setMode(e.target.value)}><option value="written-required">Required Bell Work</option><option value="written-optional">Optional Bell Work</option><option value="other">Other opening</option><option value="none">No Bell Work</option></select></label>}
 {([['opening',g.grade==='6th'?'Typing.com / opening':'Bell Work / opening'],['objective','Learning objective'],['agenda','Today’s Plan'],['successCriteria','Success Looks Like'],['standards','Standards'],['turnIn','Turn In'],['location','Location']] as [keyof LessonFields,string][]).map(([k,l])=><label key={k}>{l}<textarea rows={2} value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}
 <label>Announcement<textarea rows={1} value={ann} onChange={e=>setAnn(e.target.value)}/></label></div>}
 <div className="row"><button className="btn primary" disabled={locked||busy} onClick={lock}>{busy?'Saving…':custom?'Save & lock today':'Lock in today'}</button><button className="btn ghost" onClick={show} disabled={!locked&&!g.periods.some(p=>p.title)}>Show {g.grade} Grade</button></div>{msg&&<p role="status">{msg}</p>}</section>
}
export function DisplayCenter({groups,today,storageKey}:{groups:Group[];today:string;storageKey:string}){
 const [tab,setTab]=useState<'lesson'|'timer'>('lesson'),[choice,setChoice]=useState<Choice|null>(null),[scale,setScale]=useState(1),[period,setPeriod]=useState(groups[0]?.periods[0]?.id??''),[error,setError]=useState('')
 useEffect(()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)||'null');if(v){setChoice(v);if(scales.includes(v.scale))setScale(v.scale)}}catch{}},[storageKey])
 const send=(next:Choice)=>{try{localStorage.setItem(storageKey,JSON.stringify(next));setChoice(next);setError('')}catch{setError('Browser storage is blocked. Projector switching requires two windows in the same browser.')}}
 return <div className="stack"><section className="panel stack"><div className="row"><a className="btn primary" href="/display/remote" target="_blank" rel="noreferrer">Open projector ↗</a><span>Move the new window to your extended screen and use browser full screen.</span></div>
 <div className="row"><button className="btn" aria-pressed={tab==='lesson'} onClick={()=>setTab('lesson')}>Bell Work Screen</button><button className="btn" aria-pressed={tab==='timer'} onClick={()=>setTab('timer')}>Timer</button><label>Text size <select value={scale} onChange={e=>{const n=Number(e.target.value);setScale(n);if(choice)send({...choice,scale:n})}}>{scales.map(n=><option key={n} value={n}>{Math.round(n*100)}%</option>)}</select></label></div>
 <p role="status">{choice?choice.kind==='lesson'?'Selected projector: '+choice.grade+' Grade':'Selected projector: Timer':'Choose a grade or timer below.'} · Manual switching only.</p>{error&&<p role="alert">{error}</p>}</section>
 {tab==='lesson'?groups.map(g=><GradeCard key={g.grade+today} g={g} today={today} show={()=>send({kind:'lesson',grade:g.grade,scale})}/>):<section className="panel stack"><label>Timer period<select value={period} onChange={e=>setPeriod(e.target.value)}>{groups.flatMap(g=>g.periods.map(p=><option key={p.id} value={p.id}>{g.grade} · {p.label}</option>))}</select></label><button className="btn primary" disabled={!period} onClick={()=>send({kind:'timer',period,scale})}>Show timer on projector</button>{period&&<MissionTimer key={period} classroomId={period} mode="control"/>}</section>}</div>
}
