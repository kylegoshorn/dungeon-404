'use client'
import {useCallback,useEffect,useMemo,useRef,useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import {gradeLessonAction} from '@/app/actions/grade-display'
import {confirmMorningGrades,type MorningResult} from '@/lib/classroom/morning-confirm'
import type {LessonFields} from '@/lib/curriculum/lesson-edit-model'
import {MissionTimer} from '@/components/mission-timer'
import {setRoomProjector,roomProjectorKey,ROOM_PROJECTOR_EVENT} from '@/lib/classroom/timer-projector'
import {readCfuProjector,clearCfuProjector,CFU_PROJECTOR_EVENT,PROJECTOR_CHOICE_EVENT,type ProjectorChoice} from '@/lib/classroom/shared-projector'
import {showEastTimeProjector} from '@/lib/classroom/east-time-projector'
import {saveLessonAction} from '@/app/actions/cookbook'
import {MorningNotes} from './morning-notes'
type Option={id:string;key:string;version:number;label:string;fields:LessonFields;openingMode:string;gradingGuidance:string;resources:string;quarterVersion?:number|null;notes?:Record<string,string>|null;notesVersion?:number}
type Scope='today'|'quarter'|'permanent'
const SCOPE_TEXT:Record<Scope,string>={today:'Today only',quarter:'Current quarter',permanent:'Permanent curriculum'}
const sameFields=(a:LessonFields,b:LessonFields)=>(Object.keys({...a,...b}) as (keyof LessonFields)[]).every(k=>(a[k]??'')===(b[k]??''))
type Group={grade:string;plan?:string;plannedRoom?:string|null;options:Option[];selected:string;lastLesson:{label:string;date:string}|null;locked:boolean;partial:boolean;noInstruction:boolean;instructionalWeek:number|null;waiting?:string[];periods:{id:string;label:string;version:number;title:string|null;off?:boolean;/** Only this class is taught its own lesson today: a makeup, or its own plan. */makeup?:boolean;apart?:boolean;own?:string|null;/** Its own day has no lesson (a review or flex day). */room?:boolean;waits?:string|null}[]}
type Revision={fields:LessonFields&{announcements:string};openingMode:string;canEditOpening:boolean;curriculumKey:string|null;versions:{id:string;version:number}[];left?:string[]}
type Choice=ProjectorChoice
type LockPlan={grade:string;date:string;itemId:string|null;version:number|null;custom:(LessonFields&{announcements:string})|null;openingMode?:string;plan?:string;own?:string[]}
const EMPTY:LessonFields={title:'',objective:'',opening:'',agenda:'',successCriteria:'',standards:'',turnIn:'',location:'',teacherNotes:''}
const scales=[.85,1,1.15,1.3,1.5]
const fmt=(iso:string)=>new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Indiana/Indianapolis'})
function GradeCard({g,today,show,showing,onPlan,onConfirmed,batchBusy,batchDone,cookbook}:{g:Group;today:string;show:(classroomId?:string)=>void;showing:string|boolean;onPlan:(grade:string,plan:LockPlan|null)=>void;onConfirmed:(grade:string)=>void;batchBusy:boolean;batchDone:boolean;cookbook?:boolean}){
 const router=useRouter(),[id,setId]=useState(g.selected),[custom,setCustom]=useState(!g.options.length),[f,setF]=useState<LessonFields>(g.options.find(x=>x.id===g.selected)?.fields??EMPTY),[mode,setMode]=useState(g.options.find(x=>x.id===g.selected)?.openingMode??(g.grade==='6th'?'typing':'written-required')),[ann,setAnn]=useState(''),[msg,setMsg]=useState(''),[done,setDone]=useState(false),[revision,setRevision]=useState<Revision|null>(null),[busy,start]=useTransition()
 const [savedItems,setSavedItems]=useState<Record<string,{version:number;fields:LessonFields}>>({})
 // A class whose own plan has another lesson today keeps that lesson unless the teacher gives it the grade's lesson.
 const [joined,setJoined]=useState<string[]>([]),apart=g.periods.filter(p=>p.apart&&!p.off),own=g.periods.filter(p=>p.apart&&!p.room&&!p.off&&!joined.includes(p.id)).map(p=>p.id),ownIds=own.join(','),makeups=g.periods.filter(p=>p.makeup&&!p.off),shared=g.periods.filter(p=>!p.off&&!p.makeup&&!own.includes(p.id))
 const [scope,setScope]=useState<Scope>('today'),[quarterChoice,setQuarterChoice]=useState<'apply'|'keep'|''>('')
 const source=g.options.find(x=>x.id===id),local=source&&savedItems[source.id],opt=useMemo(()=>source&&local&&local.version>=source.version?{...source,...local}:source,[source,local]),locked=g.locked||done||batchDone,index=g.options.findIndex(x=>x.id===id)
 // Edits to a curriculum lesson (not the Custom one-off): saved with the chosen scope when the day is locked.
 const edited=!custom&&!!opt&&!sameFields(f,opt.fields)
 useEffect(()=>{onPlan(g.grade,(custom?!f.title.trim():!opt)||(edited&&scope!=='today')?null:{grade:g.grade,date:today,itemId:opt?.id??null,version:opt?.version??null,custom:custom||edited?{...f,announcements:ann}:null,openingMode:custom?mode:edited?opt?.openingMode:undefined,plan:g.plan,own:ownIds?ownIds.split(','):[]})},[g.grade,g.plan,today,opt,custom,f,ann,mode,onPlan,edited,scope,ownIds])
 const pick=(value:string)=>{setId(value);const next=g.options.find(x=>x.id===value);setF(next?.fields??EMPTY);setMode(next?.openingMode??(g.grade==='6th'?'typing':'written-required'))}
 const lock=()=>{if(custom&&!f.title.trim()){setMsg('Enter a lesson title.');return}if(!custom&&!opt){setMsg('Choose a lesson.');return}
 if(edited&&!f.title.trim()){setMsg('Enter a lesson title.');return}
 if(edited&&scope==='permanent'&&opt?.quarterVersion&&!quarterChoice){setMsg('Choose whether this quarter’s version should follow the permanent change.');return}
 if(!confirm('Lock today’s '+g.grade+' grade activity for '+shared.map(p=>p.label).join(', ')+'?'+g.periods.filter(p=>!p.off&&(p.makeup||own.includes(p.id))).map(p=>' '+p.label+' gets '+(p.makeup?'its makeup, ':'its own lesson, ')+p.own+'.').join('')+(edited?' Your edits are saved as: '+SCOPE_TEXT[scope]+'.':'')+' Existing Bell Work cannot be replaced.'))return
 start(async()=>{
  let lockVersion=opt?.version??null
  if(edited&&scope!=='today'){const s=await saveLessonAction({itemId:opt!.id,scope,fields:f,version:scope==='permanent'?opt!.version:(opt!.quarterVersion??0),quarterChoice:quarterChoice||'apply'});if(!s.ok){setMsg(s.error);return}if(scope==='permanent')lockVersion=Number((s.data as {version:number}).version)}
  const asCustom=custom||(edited&&scope==='today')
  const r=await gradeLessonAction('lock',{grade:g.grade,date:today,itemId:opt?.id??null,version:lockVersion,custom:asCustom?{...f,announcements:ann}:null,openingMode:custom?mode:asCustom?opt?.openingMode:undefined,plan:g.plan,own})
 if(!r.ok){setMsg(r.error);return}setDone(true);onConfirmed(g.grade);setMsg(r.result.map((p:{label:string;deadline:string|null;off?:boolean;own?:string;makeup?:boolean;waits?:string})=>p.label+': '+(p.own?(p.makeup?'makeup, ':'own lesson, ')+p.own+', ':'')+(p.off?'off today':p.deadline?'on time until '+fmt(p.deadline):'display only')).join(' · '));router.refresh()})
 }
 const saveEdit=(permanent:boolean)=>{if(!opt||locked||busy||batchBusy)return
  if(permanent&&!confirm('Save this lesson permanently for future use? Published work and existing submissions remain unchanged.'))return
  start(async()=>{const r=await gradeLessonAction(permanent?'permanent':'today',permanent?{itemId:opt.id,version:opt.version,fields:f}:{itemId:opt.id,targets:shared.map(p=>({classroomId:p.id,version:p.version})),fields:{...f,announcements:ann}})
   if(!r.ok){setMsg(r.error);return}if(permanent)setSavedItems(old=>({...old,[opt.id]:{version:r.result.version,fields:f}}));setMsg(permanent?'Lesson saved permanently.':'Display saved for today only; curriculum unchanged.');router.refresh()})
 }
 const unlock=()=>start(async()=>{setMsg('');const r=await gradeLessonAction('unlock',{grade:g.grade,date:today});if(!r.ok){setMsg(r.error);return}setRevision(r.result as Revision)})
 const relock=()=>{if(!revision)return;start(async()=>{const r=await gradeLessonAction('relock',{grade:g.grade,date:today,fields:revision.fields,versions:revision.versions});if(!r.ok){setMsg(r.error);return}setRevision(null);setMsg('Saved and locked again. The projector will refresh automatically.');router.refresh()})}
 const saveGuidancePermanently=()=>{if(!revision)return;const original=g.options.find(o=>o.key===revision.curriculumKey),local=original&&savedItems[original.id],item=original&&local&&local.version>=original.version?{...original,...local}:original;if(!item){setMsg('This confirmed lesson has no matching reusable curriculum item.');return}if(!confirm('Save only the expected answer and grading guidance permanently for future uses? Today’s session and its historical criteria will not change.'))return;start(async()=>{const r=await gradeLessonAction('permanent',{itemId:item.id,version:item.version,fields:{...item.fields,expectedAnswer:revision.fields.expectedAnswer,gradingGuidance:revision.fields.gradingGuidance}});if(!r.ok){setMsg(r.error);return}setSavedItems(old=>({...old,[item.id]:{version:r.result.version,fields:{...item.fields,expectedAnswer:revision.fields.expectedAnswer,gradingGuidance:revision.fields.gradingGuidance}}}));setMsg('Future curriculum guidance saved. To revise today’s grading guidance too, select Save & lock again.');router.refresh()})}
 return <section id={'prepare-'+g.grade} className="panel stack" style={{scrollMarginTop:96}}><div className="row"><h2>{g.grade} Grade</h2><span className="spacer"/><strong>{revision?'Unlocked for editing':g.noInstruction?'No instruction scheduled':g.partial?'Requires attention':locked?'Confirmed':'Ready to review'}</strong>{locked&&!revision&&<button className="btn ghost" disabled={busy||batchBusy} onClick={unlock}>Unlock</button>}</div>
 {cookbook&&opt&&!custom&&<MorningNotes key={opt.id} grade={g.grade} itemId={opt.id} lessonKey={opt.key} notes={opt.notes??null} version={opt.notesVersion??0} onSaved={()=>router.refresh()}/>}
 <p className="small muted">{g.instructionalWeek?`Instructional week ${g.instructionalWeek} · `:'Week not configured · '}{g.periods.map(p=>p.label+(p.off?' · Off today (Academic Calendar)':p.makeup&&!p.title?' · Makeup today':p.title?' · '+p.title:'')).join(' | ')}</p>
 {g.partial&&<p className="notice warn">Some periods were already prepared separately. Review those sessions in Bell Work; this screen will not overwrite them.</p>}
 {!!g.waiting?.length&&<div className="notice warn"><p style={{margin:0}}><strong>Earlier lessons need a decision.</strong> {g.waiting.join('. ')}.</p><a href={'/teacher/curriculum/calendar?g='+g.grade}>Open the Curriculum Pacing Calendar</a></div>}
 {makeups.map(p=><div key={p.id} className="notice"><strong>{p.label} only: makeup of {p.own}.</strong> It gets its own display and Bell Work today.{p.waits?' It still needs '+p.waits+' afterwards.':''} The other classes are not affected.</div>)}
 {!locked&&apart.filter(p=>p.room).map(p=><p key={p.id} className="notice"><strong>{p.label}</strong> has {p.own} in its own plan today, without a lesson of its own. It gets the grade’s lesson below, and its plan does not change.</p>)}
 {!locked&&apart.filter(p=>!p.room).map(p=><fieldset key={p.id} className="own-lesson"><legend>{p.label} has another lesson in its own plan today</legend>
  <label><input type="radio" name={'own-'+p.id} checked={!joined.includes(p.id)} disabled={busy||batchBusy} onChange={()=>setJoined(x=>x.filter(y=>y!==p.id))}/><span><strong>Keep its own lesson:</strong> {p.own}</span></label>
  <label><input type="radio" name={'own-'+p.id} checked={joined.includes(p.id)} disabled={busy||batchBusy} onChange={()=>setJoined(x=>[...x,p.id])}/><span><strong>Use the grade’s lesson</strong> below. Its own lesson stays in its plan.</span></label></fieldset>)}
 {g.plannedRoom&&!locked&&<p className="notice">The pacing calendar has <strong>{g.plannedRoom}</strong> today, without a lesson of its own. Choose the lesson to show, or use Custom.</p>}
 {g.lastLesson&&<p className="small muted">Last locked curriculum lesson: <strong>{g.lastLesson.label}</strong> · {g.lastLesson.date}</p>}
 {revision?<div className="stack qd-form"><p className="notice">Editing today only. The published display stays active until you save. Existing submission deadlines, responses, XP and grades are preserved. Private guidance revisions are recorded separately from the original session.</p>{!!revision.left?.length&&<p className="notice">Not included: {revision.left.join(' and ')}.</p>}<p className="small muted">{revision.canEditOpening?'You can correct the opening activity before the written submission window opens.':'The opening activity is protected because Bell Work has opened or differs between periods. You can edit the other fields.'}</p><label>Title<input value={revision.fields.title} disabled={busy} onChange={e=>setRevision({...revision,fields:{...revision.fields,title:e.target.value}})}/></label>{([['opening',g.grade==='6th'?'Typing.com / opening':'Bell Work / opening'],['objective','Learning objective'],['agenda','Today’s Plan'],['successCriteria','Success Looks Like'],['standards','Standards'],['turnIn','Turn In'],['location','Location'],['expectedAnswer','Expected answer · private'],['gradingGuidance','Grading guidance · private'],['resources','Resource links'],['announcements','Announcement']] as [keyof Revision['fields'],string][]).map(([k,l])=><label key={k}>{l}<textarea rows={k==='announcements'?1:2} value={revision.fields[k]??''} disabled={busy||(k==='opening'&&!revision.canEditOpening)} onChange={e=>setRevision({...revision,fields:{...revision.fields,[k]:e.target.value}})}/></label>)}<div className="row"><button className="btn primary" disabled={busy} onClick={relock}>{busy?'Saving…':'Save & lock again'}</button><button className="btn ghost" disabled={busy||!revision.curriculumKey} onClick={saveGuidancePermanently}>Save guidance permanently</button><button className="btn ghost" disabled={busy} onClick={()=>{setRevision(null);setMsg('Editing cancelled. Published lesson unchanged.')}}>Cancel</button></div></div>:<><div className="row"><button className="btn" aria-label={`Previous ${g.grade} grade lesson`} disabled={locked||busy||index<=0} onClick={()=>pick(g.options[index-1].id)}>‹ Prev</button><label style={{flex:1,minWidth:"min(100%,240px)"}}>Instructional day<select value={id} disabled={locked||busy} onChange={e=>pick(e.target.value)}><option value="">Custom / no lesson</option>{g.options.map(o=><option value={o.id} key={o.id}>{o.label}</option>)}</select></label><button className="btn" aria-label={`Next ${g.grade} grade lesson`} disabled={locked||busy||index>=g.options.length-1} onClick={()=>pick(g.options[index+1].id)}>Next ›</button><label className="row"><input type="checkbox" checked={custom} disabled={locked||busy} onChange={e=>setCustom(e.target.checked)}/>Custom</label></div>
 {!locked&&<div className="cockpit-lesson-preview" aria-label={g.grade+' selected lesson preview'}><p><strong>Selected lesson preview</strong></p>
  <p><strong>{g.grade==='6th'?'Typing.com / Opening':'Bell Work'}:</strong> {f.opening||'Not provided'}</p>
  <p><strong>Today’s plan:</strong> {f.agenda||'Not provided'}</p>
  <p><strong>Learning objective:</strong> {f.objective||'Not provided'}</p>
  <p><strong>Success looks like:</strong> {f.successCriteria||'Not provided'}</p>
  <p><strong>Standards:</strong> {f.standards||'Not provided'}</p>
  <p><strong>Turn in:</strong> {f.turnIn||'Not provided'}</p>
  {custom&&<p><strong>Announcement:</strong> {ann||'Not provided'}</p>}
  {opt&&<details><summary>Private lesson guidance and resources</summary><p><strong>Expected answer:</strong> {f.expectedAnswer||'Not provided'}</p><p><strong>Grading guidance:</strong> {f.gradingGuidance||'Not provided'}</p><p><strong>Resource links:</strong> {f.resources||'Not provided'}</p><p><strong>Teacher notes:</strong> {f.teacherNotes||'Not provided'}</p></details>}
 </div>}
 {!custom&&!locked&&opt&&<details className="cockpit-custom morning-edit" open={edited||undefined}><summary>Edit display content{edited?' · unsaved changes':''}</summary><div className="stack qd-form">
  <p className="small muted">Edit what students see, then choose where the change applies. It is saved when you lock in today. Expected answer and grading guidance are private.</p>
  <label>Title<input value={f.title} onChange={e=>setF({...f,title:e.target.value})}/></label>
  {([['opening',g.grade==='6th'?'Typing.com / opening':'Bell Work / opening'],['expectedAnswer','Expected answer · private'],['gradingGuidance','Grading guidance · private'],['objective','Learning objective'],['agenda','Today’s Plan'],['successCriteria','Success Looks Like'],['standards','Standards'],['turnIn','Turn In'],['location','Location'],['resources','Resource links']] as [keyof LessonFields,string][]).map(([k,l])=><label key={k}>{l}<textarea rows={2} value={f[k]??''} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}
  <fieldset className="morning-scope"><legend>Save these edits as</legend>
   <label><input type="radio" name={'scope-'+g.grade} checked={scope==='today'} onChange={()=>setScope('today')}/> <strong>Today only</strong>: today’s displays for {g.grade} grade; the curriculum does not change.</label>
   <label><input type="radio" name={'scope-'+g.grade} checked={scope==='quarter'} onChange={()=>setScope('quarter')}/> <strong>Current quarter</strong>: every {g.grade} grade class for the rest of this quarter.</label>
   <label><input type="radio" name={'scope-'+g.grade} checked={scope==='permanent'} onChange={()=>setScope('permanent')}/> <strong>Permanent curriculum</strong>: future quarters and years. Published work, Bell Work and student work keep their copies.</label>
   {scope==='permanent'&&opt.quarterVersion?<div role="group" aria-label={g.grade+' this quarter'} className="stack"><span className="small">This lesson has a version edited for this quarter. What should the rest of this quarter use?</span>
    <label><input type="radio" name={'qc-'+g.grade} checked={quarterChoice==='apply'} onChange={()=>setQuarterChoice('apply')}/> Also use the permanent change this quarter</label>
    <label><input type="radio" name={'qc-'+g.grade} checked={quarterChoice==='keep'} onChange={()=>setQuarterChoice('keep')}/> Keep this quarter’s version</label></div>:null}
  </fieldset>
  <div className="row"><button type="button" className="btn ghost" disabled={!edited} onClick={()=>setF(opt.fields)}>Reset edits</button>{edited&&<span className="small muted">Preview above shows your edits.</span>}</div>
 </div></details>}
 {custom&&!locked&&<details className="cockpit-custom"><summary>Edit lesson and choose how to save</summary><div className="stack qd-form"><p className="small muted">Save for today only keeps the curriculum unchanged. Save permanently updates the curriculum for future use. Existing student submissions are preserved.</p><label>Title<input value={f.title} onChange={e=>setF({...f,title:e.target.value})}/></label>{g.grade!=='6th'&&<label>Opening type<select value={mode} onChange={e=>setMode(e.target.value)}><option value="written-required">Required Bell Work</option><option value="written-optional">Optional Bell Work</option><option value="other">Other opening</option><option value="none">No Bell Work</option></select></label>}
 {([['opening',g.grade==='6th'?'Typing.com / opening':'Bell Work / opening'],['expectedAnswer','Expected answer · private'],['objective','Learning objective'],['agenda','Today’s Plan'],['successCriteria','Success Looks Like'],['standards','Standards'],['turnIn','Turn In'],['location','Location'],['resources','Resource links'],['gradingGuidance','Grading guidance · private']] as [keyof LessonFields,string][]).map(([k,l])=><label key={k}>{l}<textarea rows={2} value={f[k]??''} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}
 <label>Private teacher notes<textarea rows={2} value={f.teacherNotes} onChange={e=>setF({...f,teacherNotes:e.target.value})}/></label><label>Announcement<textarea rows={1} value={ann} onChange={e=>setAnn(e.target.value)}/></label>{opt&&<div className="row wrap"><button type="button" className="btn ghost" disabled={busy||batchBusy||g.noInstruction||g.partial} onClick={()=>saveEdit(false)}>Save for Today Only</button><button type="button" className="btn ghost" disabled={busy||batchBusy||g.noInstruction||g.partial} onClick={()=>saveEdit(true)}>Save Lesson Permanently</button></div>}</div></details>}
 <div className="row"><button className="btn primary" disabled={locked||busy||batchBusy||g.noInstruction||g.partial} onClick={lock}>{busy?'Saving…':custom?'Save & lock today':edited?'Save ('+SCOPE_TEXT[scope]+') & lock in today':'Lock in today'}</button><button type="button" className="btn ghost" aria-pressed={showing===true} onClick={()=>show()} disabled={!locked&&!g.periods.some(p=>p.title)}>{showing===true?'Showing ':'Show '}{g.grade} Grade on projector</button>{g.periods.filter(p=>p.own&&!p.room&&p.title).map(p=><button key={p.id} type="button" className="btn ghost" aria-pressed={showing===p.id} onClick={()=>show(p.id)}>{showing===p.id?'Showing ':'Show '}{p.label} on projector</button>)}</div></>}{msg&&<p role="status">{msg}</p>}</section>
}
export function DisplayCenter({groups,today,storageKey,cookbook}:{groups:Group[];today:string;storageKey:string;cookbook?:boolean}){
 const router=useRouter(),[plans,setPlans]=useState<Record<string,LockPlan|null>>({}),[completed,setCompleted]=useState<Record<string,boolean>>({}),[batchResults,setBatchResults]=useState<MorningResult[]>([]),[batchBusy,setBatchBusy]=useState(false),batchGuard=useRef(false)
 const onPlan=useCallback((grade:string,plan:LockPlan|null)=>setPlans(current=>({...current,[grade]:plan})),[])
 const onConfirmed=useCallback((grade:string)=>setCompleted(current=>({...current,[grade]:true})),[])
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
 const showGrade=(grade:string,classroomId?:string)=>{if(send({kind:'lesson',grade,scale,...(classroomId?{classroomId}:{})})){try{clearCfuProjector(storageKey)}catch{}present(false)}}
 const showEast=()=>{try{setChoice(showEastTimeProjector(storageKey));setError('')}catch{setError('Browser storage is blocked. Use the same browser for your projector.')}}
 const active=cfuShowing?'cfu':timerShowing||choice?.kind==='timer'?'timer':choice?.kind==='east-time'?'east-time':choice?.grade
 const oneClass=groups.flatMap(g=>g.periods).find(p=>choice?.kind==='lesson'&&p.id===choice.classroomId)
 const ready=(g:Group)=>g.locked||Boolean(completed[g.grade])||g.periods.some(p=>!!p.title)
 const confirmAll=async()=>{
  if(batchGuard.current)return
  if(!confirm('Confirm today’s prepared lessons for each eligible grade? Existing student work is preserved.'))return
  batchGuard.current=true;setBatchBusy(true);setBatchResults([])
  const results=await confirmMorningGrades(groups.map(g=>({grade:g.grade,locked:g.locked||Boolean(completed[g.grade]),partial:g.partial,noInstruction:g.noInstruction,plan:plans[g.grade]??null})),async plan=>{
   const r=await gradeLessonAction('lock',plan);if(r.ok){setCompleted(previous=>({...previous,[plan.grade]:true}));return {ok:true as const}}return {ok:false as const,error:r.error}
  })
  setBatchResults(results);setBatchBusy(false);batchGuard.current=false;router.refresh()
 }
 return <div className="stack">
 <section className="panel stack" aria-label="Shared projector controls">
  <div className="row wrap"><h2>Projector controls</h2><span className="spacer"/><a className="btn primary" href="/display/remote" target="d404-shared-projector">Open shared projector ↗</a></div>
  <p className="small muted">Open the projector once, move it to your extended screen and select Full screen. All Show buttons control that same window.</p>
  <div className="row wrap" role="group" aria-label="Quick projector switch">
   {groups.map(g=><button key={g.grade} type="button" className={'btn '+(active===g.grade?'primary':'ghost')} style={{flex:'1 1 100px',minHeight:52}} aria-pressed={active===g.grade} disabled={!ready(g)} onClick={()=>showGrade(g.grade)} title={ready(g)?'Show '+g.grade+' grade':'Lock today’s lesson first'}>{g.grade} Grade</button>)}
   <button type="button" className={'btn '+(active==='east-time'?'primary':'ghost')} style={{flex:'1 1 100px',minHeight:52}} aria-pressed={active==='east-time'} onClick={showEast}>East Time</button>
   <button type="button" className={'btn '+(active==='timer'?'primary':'ghost')} style={{flex:'1 1 100px',minHeight:52}} aria-pressed={active==='timer'} onClick={()=>present(true)}>Timer</button>
  </div>
  <p role="status"><strong>{active==='cfu'?'Selected projector: Live Checkpoint':active==='timer'?'Selected projector: Timer':active==='east-time'?'Selected projector: East Time':active?'Selected projector: '+active+' Grade'+(oneClass?', '+oneClass.label:''):'Choose a grade, East Time or Timer.'}</strong> <span className="muted">· Switch anytime without closing the projector.</span></p>
  {error&&<p role="alert" className="notice warn">{error}</p>}
  <hr/>
  <div className="row wrap" role="group" aria-label="Display settings" id="display-settings">
   <button type="button" className={'btn '+(tab==='lesson'?'primary':'ghost')} aria-pressed={tab==='lesson'} onClick={()=>setTab('lesson')}>Lesson setup</button>
   <button type="button" className={'btn '+(tab==='timer'?'primary':'ghost')} aria-pressed={tab==='timer'} onClick={()=>setTab('timer')}>Timer settings</button>
   <a className="btn ghost" href="/teacher/east-time?tab=display">East Time settings</a>
   <label>Grade text size <select value={scale} onChange={e=>{const n=Number(e.target.value);setScale(n);if(choice)send({...choice,scale:n})}}>{scales.map(n=><option key={n} value={n}>{Math.round(n*100)}%</option>)}</select></label>
  </div>
  <p className="small muted">Prepare or edit lessons and timer settings below. Changing the settings tab does not change what students see. Starting a timer automatically shows it.</p>
 </section>
 <section className="panel row wrap" aria-label="Morning lesson confirmation" hidden={tab!=='lesson'}>
  <div><h2>Morning Setup</h2><p className="small muted">Prepare each grade once; its periods keep separate rosters and deadlines.</p></div><span className="spacer"/><button className="btn primary" type="button" disabled={batchBusy||!groups.length} onClick={()=>void confirmAll()}>{batchBusy?'Confirming…':'Confirm All Lessons'}</button>
  {batchResults.length>0&&<div role="status" className="stack">{batchResults.map(r=><p key={r.grade}><strong>{r.grade}:</strong> {r.message}</p>)}</div>}
 </section>
 <div className="cockpit-grade-grid" hidden={tab!=='lesson'} style={tab!=='lesson'?{display:'none'}:undefined}>{groups.map(g=><GradeCard key={g.grade+today} g={g} today={today} cookbook={cookbook} showing={active===g.grade&&(oneClass?.id??true)} show={classroomId=>showGrade(g.grade,classroomId)} onPlan={onPlan} onConfirmed={onConfirmed} batchBusy={batchBusy} batchDone={Boolean(completed[g.grade])}/>)}</div>
 <section className="panel stack" hidden={tab!=='timer'} style={tab!=='timer'?{display:'none'}:undefined}>
  <p className="small muted">One classroom timer. Starting it automatically shows the countdown on the shared projector. Reset returns to the last selected classroom display. You can switch to a grade or East Time without stopping the timer.</p>
  <MissionTimer roomKey={roomKey} mode="control"/>
 </section>
 </div>
}
