'use client'
import {useEffect,useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import {gradeLessonAction} from '@/app/actions/grade-display'
import type {LessonFields} from '@/lib/curriculum/lesson-edit-model'
import {MissionTimer} from '@/components/mission-timer'
import {setRoomProjector,roomProjectorKey,ROOM_PROJECTOR_EVENT} from '@/lib/classroom/timer-projector'
import {readCfuProjector,clearCfuProjector,CFU_PROJECTOR_EVENT,PROJECTOR_CHOICE_EVENT,type ProjectorChoice} from '@/lib/classroom/shared-projector'
import {showEastTimeProjector} from '@/lib/classroom/east-time-projector'
type Option={id:string;key:string;version:number;label:string;fields:LessonFields;openingMode:string}
type Group={grade:string;options:Option[];selected:string;lastLesson:{label:string;date:string}|null;locked:boolean;partial:boolean;periods:{id:string;label:string;title:string|null}[]}
type Revision={fields:LessonFields&{announcements:string};openingMode:string;canEditOpening:boolean;versions:{id:string;version:number}[]}
type Choice=ProjectorChoice
const EMPTY:LessonFields={title:'',objective:'',opening:'',agenda:'',successCriteria:'',standards:'',turnIn:'',location:'',teacherNotes:''}
const scales=[.85,1,1.15,1.3,1.5]
const fmt=(iso:string)=>new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Indiana/Indianapolis'})
function GradeCard({g,today,show,showing}:{g:Group;today:string;show:()=>void;showing:boolean}){
 const router=useRouter(),[id,setId]=useState(g.selected),[custom,setCustom]=useState(!g.options.length),[f,setF]=useState<LessonFields>(g.options.find(x=>x.id===g.selected)?.fields??EMPTY),[mode,setMode]=useState(g.options.find(x=>x.id===g.selected)?.openingMode??(g.grade==='6th'?'typing':'written-required')),[ann,setAnn]=useState(''),[msg,setMsg]=useState(''),[done,setDone]=useState(false),[revision,setRevision]=useState<Revision|null>(null),[busy,start]=useTransition()
 const opt=g.options.find(x=>x.id===id),locked=g.locked||done,index=g.options.findIndex(x=>x.id===id)
 const pick=(value:string)=>{setId(value);const next=g.options.find(x=>x.id===value);setF(next?.fields??EMPTY);setMode(next?.openingMode??(g.grade==='6th'?'typing':'written-required'))}
 const lock=()=>{if(custom&&!f.title.trim()){setMsg('Enter a lesson title.');return}if(!custom&&!opt){setMsg('Choose a lesson.');return}if(!confirm('Lock today’s '+g.grade+' grade activity for '+g.periods.map(p=>p.label).join(', ')+'? Existing Bell Work cannot be replaced.'))return
 start(async()=>{const r=await gradeLessonAction('lock',{grade:g.grade,date:today,itemId:opt?.id??null,version:opt?.version??null,custom:custom?{...f,announcements:ann}:null,openingMode:custom?mode:undefined})
 if(!r.ok){setMsg(r.error);return}setDone(true);setMsg(r.result.map((p:{label:string;deadline:string|null})=>p.label+': '+(p.deadline?'on time until '+fmt(p.deadline):'display only')).join(' · '));router.refresh()})
 }
 const unlock=()=>start(async()=>{setMsg('');const r=await gradeLessonAction('unlock',{grade:g.grade,date:today});if(!r.ok){setMsg(r.error);return}setRevision(r.result as Revision)})
 const relock=()=>{if(!revision)return;start(async()=>{const r=await gradeLessonAction('relock',{grade:g.grade,date:today,fields:revision.fields,versions:revision.versions});if(!r.ok){setMsg(r.error);return}setRevision(null);setMsg('Saved and locked again. The projector will refresh automatically.');router.refresh()})}
 return <section id={'prepare-'+g.grade} className="panel stack" style={{scrollMarginTop:96}}><div className="row"><h2>{g.grade} Grade</h2><span className="spacer"/><strong>{revision?'Unlocked for editing':locked?'Locked for today':'Not locked'}</strong>{locked&&!revision&&<button className="btn ghost" disabled={busy} onClick={unlock}>Unlock</button>}</div>
 <p className="small muted">{g.periods.map(p=>p.label+(p.title?' · '+p.title:'')).join(' | ')}</p>
 {g.partial&&<p className="notice warn">Some periods were already prepared separately. Review those sessions in Bell Work; this screen will not overwrite them.</p>}
 {g.lastLesson&&<p className="small muted">Last locked curriculum lesson: <strong>{g.lastLesson.label}</strong> · {g.lastLesson.date}</p>}
 {revision?<div className="stack qd-form"><p className="notice">Editing today only. The published display stays active until you save. Existing submission deadlines, responses, XP and grades are preserved.</p><p className="small muted">{revision.canEditOpening?'You can correct the opening activity before the written submission window opens.':'The opening activity is protected because Bell Work has opened or differs between periods. You can edit the other fields.'}</p><label>Title<input value={revision.fields.title} disabled={busy} onChange={e=>setRevision({...revision,fields:{...revision.fields,title:e.target.value}})}/></label>{([['opening',g.grade==='6th'?'Typing.com / opening':'Bell Work / opening'],['objective','Learning objective'],['agenda','Today’s Plan'],['successCriteria','Success Looks Like'],['standards','Standards'],['turnIn','Turn In'],['location','Location'],['announcements','Announcement']] as [keyof Revision['fields'],string][]).map(([k,l])=><label key={k}>{l}<textarea rows={k==='announcements'?1:2} value={revision.fields[k]} disabled={busy||(k==='opening'&&!revision.canEditOpening)} onChange={e=>setRevision({...revision,fields:{...revision.fields,[k]:e.target.value}})}/></label>)}<div className="row"><button className="btn primary" disabled={busy} onClick={relock}>{busy?'Saving…':'Save & lock again'}</button><button className="btn ghost" disabled={busy} onClick={()=>{setRevision(null);setMsg('Editing cancelled. Published lesson unchanged.')}}>Cancel</button></div></div>:<><div className="row"><button className="btn" aria-label={`Previous ${g.grade} grade lesson`} disabled={locked||busy||index<=0} onClick={()=>pick(g.options[index-1].id)}>‹ Prev</button><label style={{flex:1,minWidth:"min(100%,240px)"}}>Instructional day<select value={id} disabled={locked||busy} onChange={e=>pick(e.target.value)}><option value="">Custom / no lesson</option>{g.options.map(o=><option value={o.id} key={o.id}>{o.label}</option>)}</select></label><button className="btn" aria-label={`Next ${g.grade} grade lesson`} disabled={locked||busy||index>=g.options.length-1} onClick={()=>pick(g.options[index+1].id)}>Next ›</button><label className="row"><input type="checkbox" checked={custom} disabled={locked||busy} onChange={e=>setCustom(e.target.checked)}/>Custom</label></div>
 {!locked&&<div className="cockpit-lesson-preview" aria-label={g.grade+' selected lesson preview'}><p><strong>Selected lesson preview</strong></p>
  <p><strong>{g.grade==='6th'?'Typing.com / Opening':'Bell Work'}:</strong> {f.opening||'Not provided'}</p>
  <p><strong>Today’s plan:</strong> {f.agenda||'Not provided'}</p>
  <p><strong>Learning objective:</strong> {f.objective||'Not provided'}</p>
  <p><strong>Success looks like:</strong> {f.successCriteria||'Not provided'}</p>
  <p><strong>Standards:</strong> {f.standards||'Not provided'}</p>
  <p><strong>Turn in:</strong> {f.turnIn||'Not provided'}</p>
  {custom&&<p><strong>Announcement:</strong> {ann||'Not provided'}</p>}
 </div>}
 {custom&&!locked&&<details className="cockpit-custom"><summary>Customize today’s lesson</summary><div className="stack qd-form"><p className="small muted">Custom days do not move the remembered curriculum lesson.</p><label>Title<input value={f.title} onChange={e=>setF({...f,title:e.target.value})}/></label>{g.grade!=='6th'&&<label>Opening type<select value={mode} onChange={e=>setMode(e.target.value)}><option value="written-required">Required Bell Work</option><option value="written-optional">Optional Bell Work</option><option value="other">Other opening</option><option value="none">No Bell Work</option></select></label>}
 {([['opening',g.grade==='6th'?'Typing.com / opening':'Bell Work / opening'],['objective','Learning objective'],['agenda','Today’s Plan'],['successCriteria','Success Looks Like'],['standards','Standards'],['turnIn','Turn In'],['location','Location']] as [keyof LessonFields,string][]).map(([k,l])=><label key={k}>{l}<textarea rows={2} value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}
 <label>Announcement<textarea rows={1} value={ann} onChange={e=>setAnn(e.target.value)}/></label></div></details>}
 <div className="row"><button className="btn primary" disabled={locked||busy} onClick={lock}>{busy?'Saving…':custom?'Save & lock today':'Lock in today'}</button><button type="button" className="btn ghost" aria-pressed={showing} onClick={show} disabled={!locked&&!g.periods.some(p=>p.title)}>{showing?'Showing ':'Show '}{g.grade} Grade on projector</button></div></>}{msg&&<p role="status">{msg}</p>}</section>
}
export function DisplayCenter({groups,today,storageKey}:{groups:Group[];today:string;storageKey:string}){
 const [tab,setTab]=useState<'lesson'|'timer'>('lesson'),[choice,setChoice]=useState<Choice|null>(null),[scale,setScale]=useState(1),[error,setError]=useState(''),[timerShowing,setTimerShowing]=useState(false),[cfuShowing,setCfuShowing]=useState(false)
 const roomKey=storageKey+':room-timer'
 useEffect(()=>{
  const read=()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)||'null') as Choice|null;setChoice(v);if(v&&scales.includes(v.scale))setScale(v.scale)}catch{setChoice(null)}}
  const sync=(e:StorageEvent)=>{if(e.key===storageKey||e.key===null)read()}
  read();window.addEventListener('storage',sync);window.addEventListener(PROJECTOR_CHOICE_EVENT,read);return()=>{window.removeEventListener('storage',sync);window.removeEventListener(PROJECTOR_CHOICE_EVENT,read)}
 },[storageKey])
 useEffect(()=>{const read=()=>{try{setTimerShowing(localStorage.getItem(roomProjectorKey(roomKey))==='on')}catch{setTimerShowing(false)}};read();window.addEventListener('storage',read);window.addEventListener(ROOM_PROJECTOR_EVENT,read);return()=>{window.removeEventListener('storage',read);window.removeEventListener(ROOM_PROJECTOR_EVENT,read)}},[roomKey])
 useEffect(()=>{const read=()=>{try{setCfuShowing(Boolean(readCfuProjector(storageKey)))}catch{setCfuShowing(false)}};read();window.addEventListener('storage',read);window.addEventListener(CFU_PROJECTOR_EVENT,read);return()=>{window.removeEventListener('storage',read);window.removeEventListener(CFU_PROJECTOR_EVENT,read)}},[storageKey])
 const present=(active:boolean)=>{try{setRoomProjector(roomKey,active);setTimerShowing(active);setError('')}catch{setError('Browser storage is blocked. Use the same browser for your projector.')}} 
 const send=(next:Choice)=>{try{localStorage.setItem(storageKey,JSON.stringify(next));setChoice(next);setError('');return true}catch{setError('Browser storage is blocked. Projector switching requires two windows in the same browser.');return false}}
 const showGrade=(grade:string)=>{if(send({kind:'lesson',grade,scale})){try{clearCfuProjector(storageKey)}catch{}present(false)}}
 const showEast=()=>{try{setChoice(showEastTimeProjector(storageKey));setError('')}catch{setError('Browser storage is blocked. Use the same browser for your projector.')}}
 const active=cfuShowing?'cfu':timerShowing||choice?.kind==='timer'?'timer':choice?.kind==='east-time'?'east-time':choice?.grade
 const ready=(g:Group)=>g.locked||g.periods.some(p=>!!p.title)
 return <div className="stack">
 <section className="panel stack" aria-label="Shared projector controls">
  <div className="row wrap"><h2>Projector controls</h2><span className="spacer"/><a className="btn primary" href="/display/remote" target="_blank" rel="noreferrer">Open shared projector ↗</a></div>
  <p className="small muted">Open the projector once, move it to your extended screen and select Full screen. All Show buttons control that same window.</p>
  <div className="row wrap" role="group" aria-label="Quick projector switch">
   {groups.map(g=><button key={g.grade} type="button" className={'btn '+(active===g.grade?'primary':'ghost')} style={{flex:'1 1 100px',minHeight:52}} aria-pressed={active===g.grade} disabled={!ready(g)} onClick={()=>showGrade(g.grade)} title={ready(g)?'Show '+g.grade+' grade':'Lock today’s lesson first'}>{g.grade} Grade</button>)}
   <button type="button" className={'btn '+(active==='east-time'?'primary':'ghost')} style={{flex:'1 1 100px',minHeight:52}} aria-pressed={active==='east-time'} onClick={showEast}>East Time</button>
   <button type="button" className={'btn '+(active==='timer'?'primary':'ghost')} style={{flex:'1 1 100px',minHeight:52}} aria-pressed={active==='timer'} onClick={()=>present(true)}>Timer</button>
  </div>
  <p role="status"><strong>{active==='cfu'?'Selected projector: Live Checkpoint':active==='timer'?'Selected projector: Timer':active==='east-time'?'Selected projector: East Time':active?'Selected projector: '+active+' Grade':'Choose a grade, East Time or Timer.'}</strong> <span className="muted">· Switch anytime without closing the projector.</span></p>
  {error&&<p role="alert" className="notice warn">{error}</p>}
  <hr/>
  <div className="row wrap" role="group" aria-label="Display settings">
   <button type="button" className={'btn '+(tab==='lesson'?'primary':'ghost')} aria-pressed={tab==='lesson'} onClick={()=>setTab('lesson')}>Lesson setup</button>
   <button type="button" className={'btn '+(tab==='timer'?'primary':'ghost')} aria-pressed={tab==='timer'} onClick={()=>setTab('timer')}>Timer settings</button>
   <a className="btn ghost" href="/teacher/east-time?tab=display">East Time settings</a>
   <label>Grade text size <select value={scale} onChange={e=>{const n=Number(e.target.value);setScale(n);if(choice)send({...choice,scale:n})}}>{scales.map(n=><option key={n} value={n}>{Math.round(n*100)}%</option>)}</select></label>
  </div>
  <p className="small muted">Prepare or edit lessons and timer settings below. Changing the settings tab does not change what students see. Starting a timer automatically shows it.</p>
 </section>
 <div className="cockpit-grade-grid" hidden={tab!=='lesson'} style={tab!=='lesson'?{display:'none'}:undefined}>{groups.map(g=><GradeCard key={g.grade+today} g={g} today={today} showing={active===g.grade} show={()=>showGrade(g.grade)}/>)}</div>
 <section className="panel stack" hidden={tab!=='timer'} style={tab!=='timer'?{display:'none'}:undefined}>
  <p className="small muted">One classroom timer. Starting it automatically shows the countdown on the shared projector. Reset returns to the last selected classroom display. You can switch to a grade or East Time without stopping the timer.</p>
  <MissionTimer roomKey={roomKey} mode="control"/>
 </section>
 </div>
}
