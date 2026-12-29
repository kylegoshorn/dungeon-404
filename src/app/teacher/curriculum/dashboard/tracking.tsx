'use client'
import {useEffect,useState,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {Icon,type IconName} from '@/components/navigation/icon'
import {completeGradeAction,missedDayAction,setupGradePlansAction,gradePacingAction} from '@/app/actions/curriculum'
import {gradeTracking,rowKey,type TrackClass} from '@/lib/curriculum/grade-tracking'
type Change={id:string;label:string;before:string|null;after:string|null}
type PreviewRow={id:string;grade?:string;version:number;schedule?:unknown;changes:Change[];warnings:string[];overflow:number}
type Preview={results:PreviewRow[];bellSchedule?:boolean}
type Grade=ReturnType<typeof gradeTracking>[number]
type Adjustment='repeat'|'postpone'|'skip'|'makeup'|'review'|'flex'
type Quarter={id:string;name:string;starts_on:string;ends_on:string}
const fmt=(d:string|null)=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'}):'Unscheduled'
export function CurriculumTracking({classes,quarters,day,today}:{classes:TrackClass[];quarters:Quarter[];day:string;today:string}){
 const router=useRouter(),[busy,start]=useTransition(),[msg,setMsg]=useState<{text:string;error?:boolean}|null>(null)
 const groups=gradeTracking(classes,day),grades=groups.map(g=>g.grade)
 const nextDate=groups.flatMap(g=>g.rows.filter(r=>r.date&&r.date>day).map(r=>r.date!)).sort()[0]
 const startsLater=groups.some(g=>g.rows.length)&&groups.every(g=>g.rows.every(r=>!r.date||r.date>day))
 const [panel,setPanel]=useState<'missed'|'adjust'|'guides'|null>(null)
 useEffect(()=>{if(window.location.hash==='#missed-days')setPanel('missed')},[])
 const [date,setDate]=useState(day),[reason,setReason]=useState<'closure'|'teacher-absence'>('closure'),[selected,setSelected]=useState(grades)
 const [preview,setPreview]=useState<Preview|null>(null)
 const [quarter,setQuarter]=useState(quarters.find(q=>q.starts_on<=day&&q.ends_on>=day)?.id??quarters[0]?.id??'')
 const [adjustGrade,setAdjustGrade]=useState(grades[0]??''),[adjustKey,setAdjustKey]=useState(''),[kind,setKind]=useState<Adjustment>('repeat'),[adjustPreview,setAdjustPreview]=useState<Preview|null>(null)
 const active=groups.find(g=>g.grade===adjustGrade),eligible=active?.rows.filter(r=>r.status!=='skipped')??[]
 const target=eligible.find(r=>rowKey(r)===adjustKey)??eligible.find(r=>r.date===day)??eligible.find(r=>r.status==='planned')
 const targetKey=target?rowKey(target):''
 const ready=selected.length>0&&selected.every(g=>groups.find(x=>x.grade===g)?.aligned)
 const run=(work:()=>Promise<void>)=>start(async()=>{setMsg(null);try{await work()}catch{setMsg({text:'Could not confirm the request. Refresh before retrying.',error:true})}})
 function changed(text:string){setMsg({text});setPreview(null);setAdjustPreview(null);router.refresh()}
 function complete(g:Grade,d:string){
  const rows=g.rows.filter(r=>r.date===d)
  if(!g.aligned||d>today||!rows.some(r=>r.status==='planned')||!confirm('Mark '+g.grade+' grade complete for '+fmt(d)+'? Confirm only after teaching '+rows.map(r=>r.label).join(' + ')+'.'))return
  run(async()=>{const r=await completeGradeAction({grade:g.grade,date:d,versions:g.classes.map(c=>({id:c.id,version:c.version}))});if(r.ok)changed(g.grade+' grade lesson marked complete.');else setMsg({text:r.error,error:true})})
 }
 function missed(apply:boolean){if(!ready||!date||(apply&&!preview))return;run(async()=>{
  const r=await missedDayAction({date,reason,grades:selected,apply,versions:apply?preview!.results.map(x=>({id:x.id,version:x.version})):[],expectedSchedules:apply&&reason==='closure'?preview!.results.map(x=>({id:x.id,config:x.schedule})):undefined})
  if(!r.ok){setMsg({text:r.error,error:true});return}
  if(apply)changed('Missed day saved for '+selected.map(g=>g+' grade').join(', ')+'.');else setPreview(r.data as Preview)
 })}
 function adjust(apply:boolean){if(!active?.aligned||!targetKey||(apply&&!adjustPreview))return;if(apply&&kind==='skip'&&!confirm('Skip this lesson for the entire grade? It remains in the curriculum history.'))return
  run(async()=>{const r=await gradePacingAction({grade:adjustGrade,key:targetKey,kind,apply,versions:apply?adjustPreview!.results.map(x=>({id:x.id,version:x.version})):[]})
   if(!r.ok){setMsg({text:r.error,error:true});return}
   if(apply)changed(adjustGrade+' grade pacing updated.');else setAdjustPreview(r.data as Preview)
  })
 }
 function setup(g:Grade){if(!quarter||!confirm('Create missing '+g.grade+' grade plans for the selected quarter? Existing plans will not be replaced.'))return
  run(async()=>{const r=await setupGradePlansAction({grade:g.grade,quarterId:quarter});if(r.ok)changed(g.grade+' grade setup updated.');else setMsg({text:r.error,error:true})})
 }
 return <section className="curriculum-tracking stack">
  <div className="track-heading"><h2>Instructional progress</h2><span className="muted small">One lesson, one grade.</span></div>
  <div className="track-grades">{groups.map(g=><article key={g.grade} className="track-card"><strong>{g.grade} Grade</strong>{g.aligned?<><div className="track-big">{g.completed}/{g.total}</div><small>Activities completed</small><progress max={g.total||1} value={g.completed} aria-label={g.grade+' completion'}/><strong className={g.behind?'track-warn':startsLater?'muted':'track-good'}>{startsLater?'Quarter not started':g.behind?g.behind+(g.behind===1?' earlier lesson':' earlier lessons')+' not marked taught':g.ahead?g.ahead+' taught early':'Up to date'}</strong><small>{g.flex} open future school days · {g.overflow} unscheduled activities</small></>:<><strong className="track-warn">{g.classes.some(c=>!c.planned)?'Setup needed':'Plans need alignment'}</strong><small>Grade-wide changes are protected until the plans match.</small>{g.classes.some(c=>!c.planned)?<button className="btn ghost" disabled={busy||!quarter} onClick={()=>setup(g)}>Set up grade</button>:<Link href={'/teacher/curriculum/reconcile?grade='+g.grade}>Review plan differences →</Link>}</>}</article>)}</div>
  {groups.some(g=>g.classes.some(c=>!c.planned))&&<label>Quarter for missing grade plans<select value={quarter} disabled={busy} onChange={e=>setQuarter(e.target.value)}>{!quarters.length&&<option value="">Import a pacing guide first</option>}{quarters.map(q=><option key={q.id} value={q.id}>{q.name} · {q.starts_on} – {q.ends_on}</option>)}</select></label>}
  <div className="track-heading"><h2>{day===today?'Today’s teaching checklist':'Teaching checklist · '+fmt(day)}</h2><span className="muted small">{groups.filter(g=>g.todayRows.length&&g.todayRows.every(r=>r.status==='completed')).length}/{groups.length} grades complete</span></div>
  {day>today?<p className="track-note">Preview only · Future lessons can be checked off on or after their teaching date. <Link href="/teacher/curriculum/dashboard">Back to today</Link></p>:startsLater?<p className="track-note">Your quarter has not started yet. {nextDate&&<Link className="btn ghost" href={'/teacher/curriculum/dashboard?d='+nextDate}>Preview first lesson · {fmt(nextDate)} →</Link>}</p>:<p className="small muted">Check off each grade after teaching its lesson.</p>}
  <div className="track-checklist">
  {groups.map(g=>{
   const rs=g.todayRows,done=rs.length>0&&rs.every(r=>r.status==='completed'),hasPublished=rs.some(r=>r.published),partial=rs.some(r=>r.partial)
   return <label key={g.grade} className="track-check"><input type="checkbox" checked={done} disabled={busy||!g.aligned||!rs.length||done||day>today} onChange={()=>complete(g,day)}/><span><strong>{g.grade} Grade</strong><small>{!g.aligned?'Plan setup or alignment needed':rs.length?rs.map(r=>r.label).join(' + '):'No lesson scheduled'}</small></span><span className={done?'track-good':'muted'}>{done?'Complete':!g.aligned?'Review':!rs.length?'No lesson':partial?'Partly recorded':hasPublished?'Ready · not complete':'Pending'}</span></label>
  })}
  </div>
  {groups.some(g=>g.behind>0)&&<details><summary>Earlier unfinished lessons</summary>{groups.flatMap(g=>[...new Set(g.rows.filter(r=>r.status==='planned'&&r.date&&r.date<day).map(r=>r.date!))].map(d=><div className="track-check" key={g.grade+d}><span><strong>{g.grade} Grade · {fmt(d)}</strong><small>{g.rows.filter(r=>r.date===d).map(r=>r.label).join(' + ')}</small></span><button className="btn ghost" disabled={busy||d>today} onClick={()=>complete(g,d)}>Mark complete</button></div>))}</details>}
  <div className="track-heading" id="missed-days" style={{scrollMarginTop:100}}><h2>Adjust the schedule</h2><Link className="btn ghost" href="/teacher/curriculum/calendar">Open the Curriculum Pacing Calendar</Link></div>
  <div className="track-actions">{([
    {name:'School closure',icon:'snow',panel:'missed',value:'closure'},
    {name:'Teacher absence',icon:'people',panel:'missed',value:'teacher-absence'},
    {name:'Repeat lesson',icon:'repeat',panel:'adjust',value:'repeat'},
    {name:'Postpone lesson',icon:'clock',panel:'adjust',value:'postpone'},
    {name:'Insert makeup day',icon:'makeup',panel:'adjust',value:'makeup'},
    {name:'Skip lesson',icon:'skip',panel:'adjust',value:'skip'},
    {name:'Quarter pacing guides',icon:'map',panel:'guides',value:'guides'}
  ] as {name:string;icon:IconName;panel:'missed'|'adjust'|'guides';value:string}[]).map(a=><button key={a.name} type="button" className="track-action" aria-pressed={panel===a.panel&&(a.panel==='guides'||(a.panel==='missed'?reason===a.value:kind===a.value))} disabled={busy} onClick={()=>{setPanel(a.panel);setPreview(null);setAdjustPreview(null);if(a.panel==='missed')setReason(a.value as typeof reason);if(a.panel==='adjust')setKind(a.value as Adjustment)}}><Icon name={a.icon}/><strong>{a.name}</strong></button>)}</div>
  {panel==='missed'&&<div className="track-tool stack"><h3>{reason==='closure'?'School closure / snow day':'Teacher absence'}</h3>
  <div className="row wrap"><label>Date<input type="date" value={date} disabled={busy} onChange={e=>{setDate(e.target.value);setPreview(null)}}/></label><label>Reason<select value={reason} disabled={busy} onChange={e=>{setReason(e.target.value as typeof reason);setPreview(null)}}><option value="closure">School closure / snow day</option><option value="teacher-absence">Teacher absence · lesson not taught</option></select></label></div>
  <div className="row wrap"><button type="button" className="btn ghost" disabled={busy} onClick={()=>{setSelected(grades);setPreview(null)}}>All grades</button><div className="track-select">{grades.map(g=><label key={g} className="track-choice"><input type="checkbox" checked={selected.includes(g)} disabled={busy} onChange={e=>{setSelected(x=>e.target.checked?[...x,g]:x.filter(y=>y!==g));setPreview(null)}}/>{g} Grade</label>)}</div></div>
  <p className="small muted">{reason==='closure'?'School closure shifts movable lessons and sets No school for configured Bell Work schedules. A prepared lesson that has not opened is taken back and moves too.':'Teacher absence shifts movable lessons only. If a substitute taught the lesson, mark it complete instead.'} Published and completed history and existing Bell Work deadlines are preserved.</p>
  {!ready&&selected.length>0&&<p className="notice warn">Set up or align the selected grades before rescheduling.</p>}
  <button type="button" className="btn primary" disabled={busy||!date||!ready} onClick={()=>missed(false)}>Preview missed day · {selected.length} {selected.length===1?'grade':'grades'}</button>
  {preview&&<div className="panel stack"><h3>Review changes · {fmt(date)}</h3>{selected.map(g=><PreviewDetails key={g} label={g+' Grade'} rows={preview.results.filter(r=>r.grade===g)}/>)}<p className="small muted">{preview.bellSchedule?'The configured Bell Work school-day settings will also be updated.':'Bell Work settings will not change.'}</p><div className="row"><button type="button" className="btn primary" disabled={busy} onClick={()=>missed(true)}>Apply missed day</button><button type="button" className="btn ghost" disabled={busy} onClick={()=>setPreview(null)}>Cancel</button></div></div>}
  </div>}
  {panel==='adjust'&&<div className="track-tool stack"><h3>Adjust a grade's lesson plan</h3><div className="row wrap"><label>Grade<select value={adjustGrade} disabled={busy} onChange={e=>{setAdjustGrade(e.target.value);setAdjustKey('');setAdjustPreview(null)}}>{grades.map(g=><option key={g}>{g}</option>)}</select></label><label style={{flex:1,minWidth:180}}>Lesson<select value={targetKey} disabled={busy||!active?.aligned} onChange={e=>{setAdjustKey(e.target.value);setAdjustPreview(null)}}>{!eligible.length&&<option value="">No lessons</option>}{eligible.map(r=><option key={r.id} value={rowKey(r)}>{fmt(r.date)} · {r.label}</option>)}</select></label><label>Change<select value={kind} disabled={busy} onChange={e=>{setKind(e.target.value as Adjustment);setAdjustPreview(null)}}><option value="repeat">Repeat next day</option><option value="postpone">Postpone one day</option><option value="makeup">Insert makeup day after</option><option value="review">Insert review day after</option><option value="flex">Insert flex day after</option><option value="skip">Skip lesson</option></select></label><button className="btn ghost" disabled={busy||!active?.aligned||!targetKey} onClick={()=>adjust(false)}>Preview adjustment</button></div>
  {adjustPreview&&<div className="panel stack"><PreviewDetails label={adjustGrade+' Grade'} rows={adjustPreview.results}/><div className="row"><button className="btn primary" disabled={busy} onClick={()=>adjust(true)}>Apply adjustment</button><button className="btn ghost" disabled={busy} onClick={()=>setAdjustPreview(null)}>Cancel</button></div></div>}
  </div>}
  {msg&&<p role="status" className={msg.error?'notice err':'notice ok'}>{msg.text} {msg.text.includes('updated in another tab')&&<button type="button" className="btn ghost" onClick={()=>window.location.reload()}>Reload schedule</button>}</p>}
  {panel==='guides'&&<div className="track-tool stack"><h3>Quarter pacing guides</h3>
  {groups.map(g=><details key={g.grade}><summary><strong>{g.grade} Grade</strong> · {g.aligned?g.completed+' of '+g.total+' complete':'Setup / alignment needed'}</summary>{g.aligned?<div className="table-wrap"><table><thead><tr><th>Date</th><th>Lesson</th><th>Status</th></tr></thead><tbody>{g.rows.map(r=><tr key={r.id}><td>{r.date?<Link href={'/teacher/curriculum/dashboard?d='+r.date}>{fmt(r.date)}</Link>:fmt(null)}</td><td>{r.label}</td><td>{r.status==='completed'?'✓ Complete':r.partial?'Partly recorded':r.published?'Published':'Planned'}</td></tr>)}</tbody></table></div>:<p>Grade plan not ready. <Link href={'/teacher/curriculum/reconcile?grade='+g.grade}>Review existing plans</Link>.</p>}</details>)}
 </div>}
 </section>
}
function PreviewDetails({label,rows}:{label:string;rows:PreviewRow[]}){
 const first=rows[0],warnings=[...new Set(rows.flatMap(r=>r.warnings))]
 return <details open><summary>{label} · {first?.changes.length??0} date changes{first?.overflow?' · '+first.overflow+' unscheduled':''}</summary>{warnings.map((w,i)=><p key={i} className="notice warn">{w}</p>)}{first?.changes.length?<ul className="changes">{first.changes.map(ch=><li key={ch.id}>{ch.label}: {fmt(ch.before)} → {fmt(ch.after)}</li>)}</ul>:<p className="muted">No lesson dates change.</p>}</details>
}
