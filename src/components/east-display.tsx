'use client'
import { useEffect, useState } from 'react'
import { availablePrompts, EMPTY_DISPLAY, JOURNAL_PROMPTS, ACTIVITY_OPTIONS, resolveActivity, savedOverride, type ActivityOverride, previousWeek, slideLinks, worksheetLink, type DisplayState, type MathResource, type Published } from '@/lib/east-time/display-model'

type Props={storageKey:string;teamName:string;date:string;instructional:boolean;projectorHref:string;projector?:boolean}
function read(key:string):DisplayState {
  try {
    const raw=JSON.parse(localStorage.getItem(key)||'null')
    return raw&&typeof raw.slides==='string'&&Array.isArray(raw.resources)&&raw.days&&typeof raw.days==='object'?raw:EMPTY_DISPLAY
  } catch {return EMPTY_DISPLAY}
}
function Screen({teamName,date,day,slideUrl,instructional,projector=false}:{teamName:string;date:string;day?:Published;slideUrl:string;instructional:boolean;projector?:boolean}) {
  const [full,setFull]=useState(false),[fullError,setFullError]=useState('')
  useEffect(()=>{const sync=()=>setFull(Boolean(document.fullscreenElement));sync();document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[])
  async function fullscreen(target:Element=document.documentElement){
    setFullError('')
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else if(target.requestFullscreen)await target.requestFullscreen()
      else setFullError('Use your browser’s full-screen command.')
    }catch{setFullError('Full screen is blocked. Use your browser’s full-screen command.')}
  }
  const slide=slideLinks(slideUrl)
  const mathUrl=day?.math?worksheetLink(day.math.url):null
  return <section className="et-projection" aria-label="East Time classroom display">
    <header><strong>{teamName}</strong><span>East Time · {new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'})}</span>{projector&&<button type="button" className="et-full-button" onClick={()=>void fullscreen()}>{full?'Exit full screen':'⛶ Full screen'}</button>}</header>{fullError&&<p className="et-full-error" role="status">{fullError}</p>}
    <div className="et-projection-body">
      {slide?<div className="et-slide"><iframe title="Team announcement slides" src={slide.embed} allowFullScreen referrerPolicy="no-referrer" /><div className="et-slide-tools"><a href={slide.view} target="_blank" rel="noreferrer">Open slides separately if sign-in is required</a>{projector&&<button type="button" className="et-slide-full" onClick={e=>{const frame=e.currentTarget.closest(".et-slide")?.querySelector("iframe");if(frame)void fullscreen(frame)}}>⛶ Slide only</button>}</div></div>:<div className="et-slide-placeholder"><strong>Team announcement slides</strong><span>No recurring slide link has been saved.</span></div>}
      {day?.kind!=='announcements'&&<section className="et-activity">
        {!instructional?<h2>No East Time activity scheduled today.</h2>:!day?<><h2>Complete your required classwork first.</h2><p>Today's supplemental activity has not been published.</p></>:<>
          <small>After all required classwork is complete</small>
          {day.kind==='ela'?<><h2>ELA Journal</h2><p className="et-prompt">{day.prompt}</p><p>Write your response in your composition book.</p></>:day.kind==='math'?<><h2>Math Practice · 15 questions</h2><p className="et-prompt">{day.math?.title??'Review last week’s math concepts.'}</p><p>{mathUrl?'Complete the assigned PDF on your iPad.':'Ask your teacher for today’s 15-question worksheet.'}</p>{mathUrl&&<a href={mathUrl} target="_blank" rel="noreferrer">Open assigned worksheet</a>}</>:<><h2>Friday Free Choice</h2><p>Once all required work is finished, you may use your iPad for fun.</p></>}
          {day.kind!=='friday'&&<p className="et-finish">Finished everything? Read your library book.</p>}
        </>}
      </section>}
    </div>
  </section>
}
export function EastDisplay({storageKey,teamName,date,instructional,projectorHref,projector=false}:Props) {
  const [data,setData]=useState<DisplayState>(EMPTY_DISPLAY),[ready,setReady]=useState(false)
  const [slides,setSlides]=useState(''),[prompt,setPrompt]=useState(''),[mathId,setMathId]=useState('')
  const [title,setTitle]=useState(''),[url,setUrl]=useState(''),[week,setWeek]=useState(previousWeek(date)),[message,setMessage]=useState('')
  const [override,setOverride]=useState<ActivityOverride>('auto')
  const kind=resolveActivity(date,instructional,override)
  useEffect(()=>{
    function load(){const d=read(storageKey);setData(d);setOverride(savedOverride(d.days[date]));setSlides(d.slides);setPrompt(d.days[date]?.prompt??availablePrompts(d.days,date)[0]??'');setMathId(d.days[date]?.math?.id??d.resources.find(r=>r.week===previousWeek(date))?.id??'');setWeek(previousWeek(date));setReady(true)}
    load()
    const sync=(e:StorageEvent)=>{if(e.key===storageKey){if(projector)setData(read(storageKey));else load()}}
    window.addEventListener('storage',sync)
    return()=>window.removeEventListener('storage',sync)
  },[storageKey,date,projector])
  function save(next:DisplayState,msg:string){try{localStorage.setItem(storageKey,JSON.stringify(next));setData(next);setMessage(msg);return true}catch{setMessage('Unable to save in this browser. Check storage permissions.');return false}}
  const pool=availablePrompts(data.days,date)
  const resources=data.resources.filter(r=>r.week===previousWeek(date))
  const chosen=resources.find(r=>r.id===mathId)
  function shuffle(){const options=pool.filter(p=>p!==prompt);if(!options.length){setMessage('No unused alternatives remain.');return}setPrompt(options[Math.floor(Math.random()*options.length)]);setMessage('Draft updated. Publish when ready.')}
  function publish(){
    if(!kind)return
    if(slides.trim()!==data.slides){setMessage('Save the recurring slide link first, or cancel the link edit.');return}
    if(kind==='ela'&&!pool.some(p=>p===prompt)){setMessage('Choose an unused journal prompt.');return}
    const snapshot:Published={date,slides:data.slides,kind,activityOverride:override,...(kind==='ela'?{prompt}:{}),...(kind==='math'&&chosen?{math:chosen}:{})}
    save({...data,days:{...data.days,[date]:snapshot}},'Published for today. The projector will update.')
  }
  function addResource(){
    const valid=worksheetLink(url)
    if(!title.trim()||title.trim().length>120||!valid||!/^\d{4}-\d{2}-\d{2}$/.test(week)||new Date(week+'T12:00:00Z').getUTCDay()!==1){setMessage('Use a title, Monday week-start date, and an approved Google Drive or Canvas link.');return}
    const resource:MathResource={id:crypto.randomUUID(),title:title.trim(),url:valid,week}
    if(save({...data,resources:[...data.resources,resource]},'Worksheet link saved.')){if(week===previousWeek(date))setMathId(resource.id);setTitle('');setUrl('')}
  }
  if(!ready)return <div className="et-local-loading">Loading East Time display…</div>
  return <>
    <style>{`
.et-projection{font-family:Arial,Helvetica,sans-serif;background:#f7f5f1;color:#231f20;border:1px solid #d0c6c6;border-radius:12px;overflow:hidden;text-align:left}
.et-projection header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 22px;background:#8c1515;color:#fff}
.et-projection header strong{font-size:clamp(1.3rem,2.4vw,2.25rem);text-transform:uppercase}
.et-projection-body{padding:12px 20px;display:grid;gap:12px}
.et-slide{display:grid;gap:4px;justify-items:center}
.et-slide iframe{display:block;width:min(100%,1000px);height:clamp(220px,47vh,600px);border:0;background:white}
.et-slide a,.et-activity a{color:#8c1515;text-decoration:underline;font-weight:bold}
.et-slide-placeholder{min-height:180px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:white;border:1px solid #ddd;border-radius:8px;font-size:1.25rem;text-align:center}
.et-activity{background:white;border:1px solid #d8c5c5;border-radius:8px;padding:14px 20px;color:#231f20}
.et-activity h2{margin:4px 0 8px;color:#8c1515;font:700 clamp(1.3rem,2.5vw,2rem) Arial,sans-serif}
.et-activity p{margin:5px 0;font-size:clamp(1rem,1.6vw,1.45rem);line-height:1.35;overflow-wrap:anywhere}
.et-activity .et-prompt{font-weight:700;font-size:clamp(1.2rem,2.5vw,2rem)}
.et-activity small{color:#5a5151;text-transform:uppercase;font-weight:bold}
.et-finish{border-top:1px solid #ddd;padding-top:8px;margin-top:10px!important}
.et-projector-full{min-height:100dvh;padding:12px;background:#f7f5f1}
.et-edit-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
.et-edit-grid label{display:flex;flex-direction:column;gap:5px}
.et-edit-grid input,.et-edit-grid select{min-width:0;width:100%;min-height:44px}
.et-resource-list{list-style:none;padding:0;display:grid;gap:8px}
.et-resource-list li{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
@media(max-width:640px){.et-projection-body{padding:8px}.et-activity{padding:10px}.et-slide iframe{height:240px}}

/* Projector only: allocate the remaining vertical space to the actual slide,
   not a fixed 47vh embed. Keep the entire slide and a readable activity below. */
.et-projector-full{box-sizing:border-box;height:100dvh;min-height:100dvh;padding:0;display:flex;flex-direction:column;overflow:auto}
.et-projector-full .et-projection{display:flex;flex:1 0 auto;flex-direction:column;min-height:0;height:100dvh;border:0;border-radius:0;overflow:visible}
.et-projector-full .et-projection header{flex:none;padding:7px 16px;gap:6px}
.et-projector-full .et-projection header strong{font-size:clamp(1.15rem,1.8vw,1.8rem)}
.et-projector-full .et-projection header span{font-size:clamp(.8rem,1.15vw,1rem)}
.et-projector-full .et-projection-body{display:flex;flex-direction:column;flex:1;min-height:0;padding:5px 10px;gap:5px}
.et-projector-full .et-slide{display:flex;flex-direction:column;align-items:center;flex:1;min-height:200px;gap:2px}
.et-projector-full .et-slide iframe{flex:1;min-height:180px;width:100%;max-width:none;height:auto;background:#000}
.et-projector-full .et-slide a{font-size:.72rem;line-height:1.2}
.et-projector-full .et-activity{flex:none;padding:7px 14px}
.et-projector-full .et-activity small{font-size:.7rem}
.et-projector-full .et-activity h2{font-size:clamp(1.05rem,1.55vw,1.65rem);margin:1px 0 3px}
.et-projector-full .et-activity p{margin:2px 0;font-size:clamp(.95rem,1.25vw,1.35rem);line-height:1.22}
.et-projector-full .et-activity .et-prompt{font-size:clamp(1.1rem,1.9vw,1.9rem)}
.et-projector-full .et-finish{padding-top:3px;margin-top:4px!important}
.et-full-button,.et-slide-full{font:700 .85rem Arial,sans-serif;cursor:pointer;border-radius:6px;padding:6px 12px;min-height:32px}
.et-full-button{background:#fff;color:#8c1515;border:1px solid #fff;white-space:nowrap;margin-left:auto}
.et-slide-tools{display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap}
.et-slide-full{background:#fff;color:#8c1515;border:1px solid #8c1515;min-height:26px;padding:3px 8px;font-size:.75rem}
.et-full-error{margin:4px 12px;color:#8c1515;font-size:.85rem}
.et-slide iframe:fullscreen{width:100%;height:100%;background:#000}
@media(max-height:450px){.et-projector-full .et-projection{height:auto}.et-projector-full .et-slide iframe{flex:none;height:60dvh}}

@media(prefers-reduced-motion:reduce){.et-projection *{scroll-behavior:auto!important}}
    `}</style>
    {projector?<main id="main" className="et-projector-full"><Screen teamName={teamName} date={date} instructional={instructional} day={data.days[date]} slideUrl={data.slides} projector/></main>:<div className="stack">
      <div className="page-head"><div><div className="kicker">East Time · projector</div><h2>Daily display</h2></div><a className="btn primary" href={projectorHref} target="_blank" rel="noopener">Open projector</a></div>
      <p className="notice">Demo display: settings and published activities stay in this browser. Open the projector on the same computer and browser. Use fictional or approved non-sensitive instructional content only. No student data belongs here.</p>
      <section className="panel stack">
        <details className="panel more" open={!data.slides||undefined}><summary>Recurring team slides {data.slides?"· Saved":"· Set up once"}</summary><div className="stack"><label>Google Slides share link<input type="url" value={slides} onChange={e=>setSlides(e.target.value)} placeholder="https://docs.google.com/presentation/d/…/edit" /></label>
        <p className="muted">Save once. The same presentation appears every day, even before you publish the supplemental activity. Keep existing school sharing permissions. If embedding is blocked, open it separately.</p>
        <div className="row"><button className="btn ghost" onClick={()=>{if(!slides.trim()||slideLinks(slides))save({...data,slides:slides.trim()},'Recurring slide link saved. It will appear on the projector every day.');else setMessage('Use a Google Slides share link.')}}>Save recurring slide link</button><button className="btn ghost" onClick={()=>setSlides(data.slides)} disabled={slides===data.slides}>Cancel link edit</button></div></div></details>
        <h3>Today's supplemental activity</h3>
        <label>Activity override<select value={override} onChange={e=>{setOverride(e.target.value as ActivityOverride);setMessage('Draft updated. Publish when ready.')}}>{ACTIVITY_OPTIONS.map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <p className="small muted">Automatic follows the weekday. An override applies only to this date. The supplemental activity changes only when you publish; the saved presentation is always shown.</p>
        {!kind?<p>No supplemental activity on this non-instructional date. Announcements only is available.</p>:kind==='announcements'?<p>Only the team slides will be displayed.</p>:kind==='ela'?<><label>Journal prompt <select value={prompt} onChange={e=>setPrompt(e.target.value)}><option value="">Choose a prompt</option>{pool.map(p=><option key={p}>{p}</option>)}</select></label><div className="row"><button className="btn ghost" onClick={shuffle} disabled={pool.length<2}>Shuffle unused prompt</button><span className="muted">{pool.length} of {JOURNAL_PROMPTS.length} prompts available</span></div></>:kind==='math'?<label>Worksheet from last week (week of {previousWeek(date)})<select value={mathId} onChange={e=>setMathId(e.target.value)}><option value="">No worksheet linked yet</option>{resources.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>:<p>Friday: iPad free choice only after all required work is complete.</p>}
        <div className="row"><button className="btn primary" disabled={!kind} onClick={publish}>Publish today’s display</button><span className="muted">{data.days[date]?'Published · changes require republishing':'Not published'}</span></div>
        {message&&<p role="status" className="notice">{message}</p>}
      </section>
      <details className="panel more"><summary>Manage math worksheet links</summary><div className="stack">
        <p>Save PDFs in a district-approved Google Drive or Canvas location first. Add a link for each 15-question worksheet and the Monday of the week it reviews. Students access the PDF through the school’s existing approved workflow.</p>
        <div className="et-edit-grid"><label>Week reviewed (Monday)<input type="date" value={week} onChange={e=>setWeek(e.target.value)}/></label><label>Worksheet title<input maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Drive or Canvas link<input type="url" value={url} onChange={e=>setUrl(e.target.value)}/></label></div>
        <button className="btn ghost" onClick={addResource}>Add worksheet link</button>
        <ul className="et-resource-list">{data.resources.map(r=><li key={r.id}><span>{r.week} · {r.title}</span><button className="btn sm ghost" onClick={()=>save({...data,resources:data.resources.filter(x=>x.id!==r.id)},'Worksheet removed from the library. Published history remains.')}>Remove</button></li>)}</ul>
      </div></details>
      <h3>Projector preview</h3><Screen teamName={teamName} date={date} instructional={instructional} day={data.days[date]} slideUrl={data.slides}/>
      <details className="panel more"><summary>Published activity history</summary><ul>{Object.values(data.days).sort((a,b)=>b.date.localeCompare(a.date)).map(d=><li key={d.date}>{d.date} · {d.kind==='ela'?d.prompt:d.kind==='math'?(d.math?.title??'Math practice'):d.kind==='announcements'?'Announcements only':'iPad free choice'}</li>)}</ul></details>
    </div>}
  </>
}
