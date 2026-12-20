'use client'
import { useEffect, useState, type CSSProperties } from 'react'
import { showEastTimeProjector } from '@/lib/classroom/east-time-projector'
import { availablePrompts, EMPTY_DISPLAY, JOURNAL_PROMPTS, ACTIVITY_OPTIONS, resolveActivity, savedOverride, type ActivityOverride, previousWeek, slideLinks, isSlideImage, MAX_SLIDE_BYTES, isTeamLogo, defaultEastLogo, MAX_LOGO_BYTES, EAST_PROJECTOR_SIZES, DEFAULT_EAST_PROJECTOR_SIZE, eastProjectorSize, worksheetLink, type DisplayState, type MathResource, type Published } from '@/lib/east-time/display-model'

type Props={storageKey:string;teamName:string;date:string;instructional:boolean;projectorHref:string;projector?:boolean;clean?:boolean;projectorStorageKey?:string;projectorTeamId?:string|null}
function read(key:string):DisplayState {
  try {
    const raw=JSON.parse(localStorage.getItem(key)||'null')
    return raw&&typeof raw.slides==='string'&&Array.isArray(raw.resources)&&raw.days&&typeof raw.days==='object'?raw:EMPTY_DISPLAY
  } catch {return EMPTY_DISPLAY}
}
function SlideGraphic({image,link,projector}:{image:string;link:ReturnType<typeof slideLinks>;projector:boolean}){
  const [failed,setFailed]=useState(false)
  return <figure className="et-slide">
    {image&&!failed?<img className="et-slide-image" src={image} alt="Today's team announcements — first slide" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:<div className="et-slide-placeholder" role="status"><span className="et-placeholder-icon" aria-hidden="true">!</span><strong>{image?'Announcement slide unavailable':'Team announcements'}</strong><span>{image?'The teacher can refresh or add a copy of the first slide.':'No announcement slide has been set up yet.'}</span>{!projector&&link&&<a href={link.view} target="_blank" rel="noreferrer">Open Google Slides to check access</a>}</div>}
  </figure>
}
function TeamMark({logo,teamName}:{logo?:string;teamName:string}){
 const [failedLogo,setFailedLogo]=useState<string|null>(null)
 const image=isTeamLogo(logo)?logo:defaultEastLogo(teamName)
 return image&&failedLogo!==image?<div className="et-brand-mark et-brand-logo"><img src={image} alt="" onError={()=>setFailedLogo(image)}/></div>:<div className="et-brand-mark" aria-hidden="true">ET</div>
}
/** The subject mark is decorative; the actual activity name is always visible. */
function ActivityHeading({kind,title}:{kind:'ela'|'math'|'friday';title:string}){
 const mark=kind==='ela'?'✎':kind==='math'?'∑':'✦'
 return <div className="et-activity-heading"><div className="et-activity-mark" aria-hidden="true">{mark}</div><h2>{title}</h2></div>
}
function Screen({teamName,date,day,slideUrl,slideImage,slideVersion,teamLogo,instructional,projector=false,clean=false}:{teamName:string;date:string;day?:Published;slideUrl:string;slideImage?:string;slideVersion?:number;teamLogo?:string;instructional:boolean;projector?:boolean;clean?:boolean}) {
  const [full,setFull]=useState(false),[fullError,setFullError]=useState('')
  useEffect(()=>{const sync=()=>setFull(Boolean(document.fullscreenElement));sync();document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[])
  async function fullscreen(){
    setFullError('')
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
      else setFullError('Use your browser’s full-screen command.')
    }catch{setFullError('Full screen is blocked. Use your browser’s full-screen command.')}
  }
  const slide=slideLinks(slideUrl,slideVersion)
  const image=isSlideImage(slideImage)?slideImage:slide?.image??''
  const mathUrl=day?.math?worksheetLink(day.math.url):null
  const announcementsOnly=day?.kind==='announcements'
  const activityKind=!instructional?'none':day?.kind??'pending'
  return <section className="et-projection" aria-label="East Time classroom display">
    <header className="et-display-head"><div className="et-brand"><TeamMark logo={teamLogo} teamName={teamName}/><div><h1>East Time</h1><p>{teamName}</p></div></div><div className="et-display-date">{new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'})}</div>{projector&&!clean&&<button type="button" className="et-full-button" onClick={()=>void fullscreen()}>{full?'Exit full screen':'⛶ Full screen'}</button>}</header>
    {fullError&&<p className="et-full-error" role="status">{fullError}</p>}
    <div className={'et-projection-body'+(announcementsOnly?' et-announcements-only':'')}>
      <SlideGraphic key={(isSlideImage(slideImage)?'saved-'+(slideVersion??0):slide?.image)??'empty'} image={image} link={slide} projector={projector}/>
      {!announcementsOnly&&<aside className={`et-activity et-activity-${activityKind}`}>
        {!instructional?<><span className="et-activity-label">Schedule</span><h2>No East Time activity today</h2></>:!day?<><span className="et-activity-label">First priority</span><h2>Complete your required classwork.</h2><p>Today's supplemental activity will appear here when published.</p></>:<>
          <div className="et-activity-label">After required classwork</div>
          {day.kind==='ela'?<><ActivityHeading kind="ela" title="ELA Journal"/><div className="et-activity-separator"/><p className="et-prompt">{day.prompt}</p><p className="et-activity-instruction">Write your response in your composition book.</p></>:day.kind==='math'?<><ActivityHeading kind="math" title="Math Practice"/><div className="et-math-count">15 questions</div><div className="et-activity-separator"/><p className="et-prompt">{day.math?.title??'Review last week’s math concepts.'}</p><p className="et-activity-instruction">{mathUrl?'Complete the assigned PDF on your iPad.':'Ask your teacher for today’s worksheet.'}</p>{mathUrl&&<a href={mathUrl} target="_blank" rel="noreferrer">Open assigned worksheet</a>}</>:<><ActivityHeading kind="friday" title="Friday Free Choice"/><div className="et-activity-separator"/><p className="et-prompt">Once all required work is finished, you may use your iPad for fun.</p></>}
          {day.kind!=='friday'&&<div className="et-finish"><strong>Finished everything?</strong><span>Read your library book.</span></div>}
        </>}
      </aside>}
    </div>
  </section>
}
export function EastDisplay({storageKey,teamName,date,instructional,projectorHref,projector=false,clean=false,projectorStorageKey,projectorTeamId}:Props) {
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
  async function uploadSlide(file:File|undefined){
    if(!file)return
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>MAX_SLIDE_BYTES){setMessage('Choose a PNG, JPEG or WebP image under 2 MB.');return}
    try{
      const reader=new FileReader()
      const image=await new Promise<string>((resolve,reject)=>{reader.onload=()=>resolve(String(reader.result??''));reader.onerror=reject;reader.readAsDataURL(file)})
      if(!isSlideImage(image))throw new Error('Invalid image')
      // Reject broken image files before replacing an existing working slide.
      const preview=new Image();preview.src=image;await preview.decode()
      save({...read(storageKey),slideImage:image,slideVersion:Date.now()},'First-slide image saved in this browser. It will appear on the projector.')
    }catch{setMessage('That image could not be opened. Export the first slide again as PNG or JPEG.')}
  }
  async function uploadTeamLogo(file:File|undefined){
    if(!file)return
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>MAX_LOGO_BYTES){setMessage('Choose a PNG, JPEG or WebP logo under 512 KB.');return}
    try{
      const reader=new FileReader()
      const image=await new Promise<string>((resolve,reject)=>{reader.onload=()=>resolve(String(reader.result??''));reader.onerror=reject;reader.readAsDataURL(file)})
      if(!isTeamLogo(image))throw new Error('Invalid logo')
      const preview=new Image();preview.src=image;await preview.decode()
      save({...read(storageKey),teamLogo:image},'Team logo saved. The shared projector will update.')
    }catch{setMessage('That logo could not be opened. Try saving it as a PNG.')}
  }
  function showShared(){
    if(!projectorStorageKey)return
    try{showEastTimeProjector(projectorStorageKey,projectorTeamId);setMessage('East Time selected on the shared projector.')}
    catch{setMessage('Unable to switch projector. Check browser storage permissions.')}
  }
  function saveSlide(){
    if(slides.trim()&&!slideLinks(slides)){setMessage('Use a Google Slides share link.');return}
    save({...data,slides:slides.trim(),slideImage:undefined,slideVersion:Date.now()},'First-slide link saved. The projector will update.')
  }
  const builtInLogo=defaultEastLogo(teamName),customLogo=isTeamLogo(data.teamLogo)?data.teamLogo:undefined,activeLogo=customLogo??builtInLogo
  const pool=availablePrompts(data.days,date)
  const resources=data.resources.filter(r=>r.week===previousWeek(date))
  const chosen=resources.find(r=>r.id===mathId)
  function shuffle(){const options=pool.filter(p=>p!==prompt);if(!options.length){setMessage('No unused alternatives remain.');return}setPrompt(options[Math.floor(Math.random()*options.length)]);setMessage('Draft updated. Publish when ready.')}
  function publish(){
    if(!kind)return
    if(slides.trim()!==data.slides){setMessage('Save the first-slide link first, or cancel the link edit.');return}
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
.et-projection{--et-red:#8c1515;--et-ink:#2e2d29;--et-gold:#d6b887;--et-sand:#eadabd;--et-archway:#5d4b3c;box-sizing:border-box;container-type:inline-size;font-family:Arial,Helvetica,sans-serif;background:#eee7df;color:var(--et-ink);border:clamp(7px,.75vw,13px) solid var(--et-red);border-radius:11px;box-shadow:0 0 0 1px #bba58a,0 10px 28px #2f24242b;overflow:hidden;text-align:left}
/* Original sandstone arcade trim inspired by the Stanford Main Quad.
   These bands live inside the board's safe rectangle, not on top of the slide. */
.et-projection::before,.et-projection::after{content:'';display:block;flex:none;box-sizing:border-box;height:clamp(9px,.85vw,16px);border-block:1px solid #a67d50;background:radial-gradient(ellipse 46% 115% at 50% 100%,#8c1515 0 49%,#a67d50 50% 54%,#e7cfab 55% 73%,transparent 74%) center bottom/clamp(28px,3vw,56px) 100% repeat-x,linear-gradient(#f0dfc5,#d9bc91)}
.et-projection::after{background:radial-gradient(ellipse 46% 115% at 50% 0%,#8c1515 0 49%,#a67d50 50% 54%,#e7cfab 55% 73%,transparent 74%) center top/clamp(28px,3vw,56px) 100% repeat-x,linear-gradient(#d9bc91,#f0dfc5)}
.et-display-head{display:flex;align-items:center;gap:16px;padding:14px 22px;background:radial-gradient(ellipse at 85% 10%,#b83a4b40,transparent 48%),linear-gradient(115deg,#651c32,#8c1515 55%,#820000);color:#fff;flex-wrap:wrap;border-inline:2px solid var(--et-sand);border-bottom:3px double var(--et-gold);box-shadow:0 2px 10px #43202230}
.et-brand{display:flex;align-items:center;gap:12px;min-width:0}
.et-brand-mark{display:grid;place-items:center;flex:none;width:clamp(42px,4cqw,64px);aspect-ratio:1;border:1px solid #e7c88cb3;background:linear-gradient(145deg,#fff3,#fff0);border-radius:12px;box-shadow:inset 0 0 0 3px #ffffff0a;color:#ffedcf;font-family:Georgia,'Times New Roman',serif;font-size:clamp(1.1rem,2cqw,1.75rem);font-weight:800;letter-spacing:-.07em}
.et-brand-logo{background:#fff;box-shadow:none;border:1px solid var(--et-sand);box-sizing:border-box;padding:clamp(4px,.5cqw,8px);width:clamp(44px,4.8cqw,72px);overflow:hidden;flex:none}
.et-brand-logo img{display:block;width:100%;height:100%;min-width:0;min-height:0;object-fit:contain;object-position:center}
.et-brand h1{font-size:clamp(1.35rem,2.8cqw,2.4rem);margin:0;font-weight:800;letter-spacing:-.035em;line-height:1.05;color:#fff}
.et-brand p{margin:3px 0 0;font-size:clamp(.8rem,1.45cqw,1.2rem);color:#ffe8cf;font-weight:600;overflow-wrap:anywhere}
.et-display-date{margin-left:auto;font-size:clamp(.8rem,1.5cqw,1.35rem);font-weight:600;color:#fff9ee;border:1px solid #e7c88c66;border-radius:999px;background:#ffffff09;padding:6px 13px;line-height:1.25}
.et-projection-body{display:grid;grid-template-columns:minmax(0,1.95fr) minmax(0,1fr);gap:clamp(12px,1.5cqw,24px);padding:clamp(12px,1.5cqw,24px);align-items:stretch;min-width:0;border-inline:2px solid var(--et-sand);background:radial-gradient(ellipse at 0% 0%,#d9c8b56b,transparent 68%),linear-gradient(145deg,#f4f0eb,#e7ded4)}
.et-projection-body.et-announcements-only{grid-template-columns:minmax(0,1fr)}
/* A theater-style mat around the untouched first slide; never crop or overlay the actual image. */
.et-slide{margin:0;aspect-ratio:16/9;min-width:0;min-height:0;display:grid;place-items:center;background:linear-gradient(155deg,var(--et-archway),#2f2424);border:2px solid var(--et-red);border-radius:10px;box-shadow:0 0 0 1px #d6b887,0 6px 16px #3e202024;overflow:hidden}
.et-slide-image{display:block;max-width:100%;width:100%;height:100%;min-height:0;object-fit:contain;object-position:center}
.et-slide-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:28px;text-align:center;min-height:225px;color:#e3d8d0;width:100%;box-sizing:border-box}
.et-placeholder-icon{display:grid;place-items:center;width:40px;height:40px;border:1px solid #d7b47a80;border-radius:100%;font-weight:bold;color:#ffdfae;font-size:1.35rem;background:#fff1}
.et-slide-placeholder strong{font-size:clamp(1.15rem,2cqw,1.8rem);color:#fff3e2}
.et-slide-placeholder span:not(.et-placeholder-icon){font-size:clamp(.9rem,1.35cqw,1.2rem)}
.et-slide a{color:#ffdfae;text-decoration:underline;font-weight:bold}
.et-activity a{color:var(--et-task-dark);text-decoration:underline;font-weight:bold}
.et-activity{--et-task-accent:#922a39;--et-task-dark:#6c1728;--et-task-soft:#f3dfe1;--et-task-tint:#fff8f7;display:flex;flex-direction:column;justify-content:flex-start;gap:clamp(10px,1.25cqw,20px);padding:clamp(16px,2cqw,32px);background:radial-gradient(ellipse at 100% 100%,var(--et-task-soft),transparent 56%),linear-gradient(155deg,#fff,var(--et-task-tint));border:1px solid #c9b8ad;border-top:5px solid var(--et-task-accent);border-radius:12px;box-shadow:0 6px 16px #3e202024;min-width:0;overflow-wrap:anywhere}
.et-activity-ela{--et-task-accent:#795078;--et-task-dark:#532d57;--et-task-soft:#ebddef;--et-task-tint:#fdf9fe}
.et-activity-math{--et-task-accent:#307a73;--et-task-dark:#205b53;--et-task-soft:#d8ebe4;--et-task-tint:#f6fbf8}
.et-activity-friday{--et-task-accent:#b37a28;--et-task-dark:#643d13;--et-task-soft:#f4e6c5;--et-task-tint:#fdfaf4;justify-content:center;background:radial-gradient(ellipse at 100% 100%,#e9c98766,transparent 63%),linear-gradient(150deg,#fffdf8,#f8efdc)}
.et-activity-label{align-self:flex-start;background:var(--et-task-soft);color:var(--et-task-dark);padding:7px 10px;border-radius:999px;font-size:clamp(.72rem,1.2cqw,1.1rem);line-height:1.2;font-weight:800;text-transform:uppercase;letter-spacing:.035em}
.et-activity-heading{display:flex;align-items:center;gap:clamp(8px,1cqw,15px);min-width:0}
.et-activity-mark{display:grid;place-items:center;flex:none;width:clamp(32px,3.6cqw,54px);aspect-ratio:1;background:linear-gradient(150deg,var(--et-task-accent),var(--et-task-dark));color:#fff;border:1px solid #00000011;border-radius:10px;box-shadow:0 3px 8px #0002;font-size:clamp(1.15rem,2.5cqw,2.25rem);line-height:1;font-weight:700}
.et-activity h2{margin:0;color:var(--et-task-dark);font-size:clamp(1.5rem,3.05cqw,3rem);font-weight:800;line-height:1.05;letter-spacing:-.035em;min-width:0}
.et-activity p{margin:0;font-size:clamp(1rem,1.7cqw,1.55rem);line-height:1.37}
.et-activity .et-prompt{font-weight:700;font-size:clamp(1.25rem,2.1cqw,2.1rem);line-height:1.3}
.et-activity-separator{height:2px;background:linear-gradient(90deg,var(--et-task-accent) 0 22%,var(--et-task-soft) 22%);border-radius:2px;flex:none}
.et-math-count{align-self:flex-start;border:1px solid #307a7333;background:#e2f1ea;border-radius:6px;padding:4px 9px;font-size:clamp(1.15rem,1.8cqw,1.7rem);font-weight:700;color:var(--et-task-dark)}
.et-activity .et-activity-instruction{color:#565056}
.et-finish{display:grid;gap:4px;margin-top:auto;background:#fbf5e8;border:1px solid #d9c6a3;border-left:4px solid #ba8b41;padding:clamp(10px,1.2cqw,20px);border-radius:7px;color:#523b22;font-size:clamp(1rem,1.55cqw,1.45rem);line-height:1.25}
.et-finish strong{color:#42301d}.et-finish span{font-weight:500}
.et-projector-full{box-sizing:border-box;width:100%;height:100dvh;min-height:0;padding:0;background:radial-gradient(ellipse at 50% 45%,#39242a,#21171a 72%);display:grid;place-items:center;overflow:hidden}
.et-projector-full .et-projection{box-sizing:border-box;display:flex;flex-direction:column;width:var(--et-safe-size,90%);height:var(--et-safe-size,90%);min-height:0;min-width:0;border-radius:10px;overflow:hidden}
.et-projector-full .et-display-head{flex:none;padding:clamp(7px,1.1cqw,15px) clamp(12px,1.5cqw,24px);gap:clamp(8px,1.2cqw,16px);flex-wrap:nowrap}
.et-projector-full .et-brand-mark{width:clamp(30px,3.5cqw,56px)}
.et-projector-full .et-brand-logo{width:clamp(38px,min(4.5cqw,7dvh),66px);padding:clamp(3px,.4cqw,7px)}
.et-projector-full .et-brand h1{font-size:clamp(1.05rem,min(2.5cqw,4dvh),2.2rem)}
.et-projector-full .et-brand p,.et-projector-full .et-display-date{font-size:clamp(.7rem,min(1.35cqw,2.4dvh),1.15rem)}
.et-projector-full .et-display-date{white-space:nowrap;padding:clamp(4px,.45cqw,7px) clamp(7px,.9cqw,14px)}
.et-projector-full .et-projection-body{flex:1 1 0%;min-height:0;min-width:0;grid-template-rows:minmax(0,1fr);overflow:hidden;gap:clamp(8px,1.1cqw,20px);padding:clamp(8px,1.1cqw,20px)}
/* The image never determines the board dimensions: constrain it to the available
   grid cell and preserve its aspect ratio, even for a 4:3 or low-resolution projector. */
.et-projector-full .et-slide{position:relative;aspect-ratio:auto;min-height:0;min-width:0;height:100%;overflow:hidden}
.et-projector-full .et-slide-image{position:absolute;inset:0;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;object-position:center}
.et-projector-full .et-slide-placeholder{min-height:0;max-height:100%;overflow:auto;padding:clamp(5px,1.5cqw,24px)}
.et-projector-full .et-activity{min-height:0;overflow:auto;gap:clamp(5px,min(1.05cqw,2dvh),18px);padding:clamp(9px,1.6cqw,28px)}
.et-projector-full .et-activity-label{font-size:clamp(.65rem,min(1.05cqw,1.8dvh),1rem);padding:5px 8px}
.et-projector-full .et-activity-mark{width:clamp(26px,min(3.3cqw,5.4dvh),48px);font-size:clamp(1rem,min(2.1cqw,3.4dvh),1.9rem);border-radius:8px}
.et-projector-full .et-activity-heading{gap:clamp(6px,.8cqw,13px)}
.et-projector-full .et-activity h2{font-size:clamp(1.1rem,min(2.75cqw,4.5dvh),2.8rem)}
.et-projector-full .et-activity p,.et-projector-full .et-finish,.et-projector-full .et-math-count{font-size:clamp(.85rem,min(1.5cqw,2.8dvh),1.5rem)}
.et-projector-full .et-activity .et-prompt{font-size:clamp(.95rem,min(1.9cqw,3.3dvh),1.9rem)}
.et-projector-full .et-finish{padding:clamp(6px,1cqw,16px)}
.et-full-button{background:#fff;color:#72191b;border:1px solid #fff;border-radius:7px;font:700 .9rem Arial,sans-serif;cursor:pointer;padding:8px 12px;min-height:36px;white-space:nowrap}
.et-full-button:focus-visible{outline:3px solid #edcd95;outline-offset:3px}
.et-full-error{margin:4px 12px;color:#8c1515;font-size:.85rem}
.et-edit-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
.et-edit-grid label{display:flex;flex-direction:column;gap:5px}
.et-edit-grid input,.et-edit-grid select{min-width:0;width:100%;min-height:44px}
.et-resource-list{list-style:none;padding:0;display:grid;gap:8px}
.et-resource-list li{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
@container (max-width:700px){.et-projection-body{grid-template-columns:minmax(0,1fr)}.et-display-head{padding:10px 12px;gap:8px}.et-display-date{font-size:.85rem}.et-slide-image{height:auto;max-height:unset}.et-activity{padding:16px}.et-activity h2{font-size:1.55rem}.et-activity .et-prompt{font-size:1.15rem}}
/* A narrow landscape projector is still a two-column board. Phones stack naturally. */
@media (orientation:landscape) and (min-width:600px){.et-projector-full .et-projection-body:not(.et-announcements-only){grid-template-columns:minmax(0,1.95fr) minmax(0,1fr)}}
@media (orientation:portrait),(max-width:599px){.et-projector-full{display:block;min-height:100dvh;height:auto;padding:12px 0;overflow:visible}.et-projector-full .et-projection{height:auto;min-height:0;margin:0 auto;overflow:visible}.et-projector-full .et-display-head{flex-wrap:wrap}.et-projector-full .et-projection-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto;flex:none;overflow:visible}.et-projector-full .et-slide{aspect-ratio:16/9;height:auto}.et-projector-full .et-activity{overflow:visible}}
@media(prefers-reduced-motion:reduce){.et-projection *{scroll-behavior:auto!important}}
    `}</style>
    {projector?<main id="main" className="et-projector-full" style={{'--et-safe-size':eastProjectorSize(data.projectorSize)+'%'} as CSSProperties}><Screen teamName={teamName} date={date} instructional={instructional} day={data.days[date]} slideUrl={data.slides} slideImage={data.slideImage} slideVersion={data.slideVersion} teamLogo={data.teamLogo} projector clean={clean}/></main>:<div className="stack">
      <div className="page-head"><div><div className="kicker">East Time · projector</div><h2>Daily display</h2></div><div className="row wrap">{projectorStorageKey?<><button type="button" className="btn primary" onClick={showShared}>Show on shared projector</button><a className="btn ghost" href="/display/remote" target="d404-shared-projector">Open shared projector ↗</a></>:<a className="btn primary" href={projectorHref} target="_blank" rel="noopener">Open projector</a>}</div></div>
      <p className="notice">Demo display: settings and published activities stay in this browser. Open the projector on the same computer and browser. Use fictional or approved non-sensitive instructional content only. No student data belongs here.</p>
      <section className="panel stack">
        <div className="row wrap"><label>Projector size <select value={eastProjectorSize(data.projectorSize)} onChange={e=>save({...data,projectorSize:eastProjectorSize(Number(e.target.value))},'Projector size updated.')}>{EAST_PROJECTOR_SIZES.map(n=><option key={n} value={n}>{n}%{n===DEFAULT_EAST_PROJECTOR_SIZE?' (recommended)':''}</option>)}</select></label><span className="small muted">Adjust the whole board, leaving a safe margin for your projector.</span></div>
        <details className="panel more" open={!activeLogo||undefined}><summary>Team logo {customLogo?'· Custom image':builtInLogo?'· Stanford logo':'· ET emblem'}</summary><div className="stack">
          <p className="small muted">Upload a school-approved image to customize the team logo above the announcement slide. It stays in this browser and is displayed unchanged on a white background. Use a colored PNG for the best result.</p>
          <label>Team logo (PNG, JPEG or WebP, up to 512 KB)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void uploadTeamLogo(file)}}/></label>
          {activeLogo&&<div className="row"><img src={activeLogo} alt="Current team logo" style={{width:52,height:52,objectFit:'contain',background:'#fff',borderRadius:6,padding:4}}/>{customLogo&&<button className="btn ghost" type="button" onClick={()=>save({...data,teamLogo:undefined},'Custom logo removed. The default team emblem is restored.')}>Restore default logo</button>}</div>}
        </div></details>
        <details className="panel more" open={(!data.slides&&!data.slideImage)||undefined}><summary>Team announcement slide {data.slideImage?'· Local image':data.slides?'· Link saved':'· Set up once'}</summary><div className="stack">
          <label>Google Slides share link<input type="url" value={slides} onChange={e=>setSlides(e.target.value)} placeholder="https://docs.google.com/presentation/d/…/edit" /></label>
          <p className="muted">Only the first slide is shown, without slideshow controls. Save the existing school-approved link once. Refresh from Google when the announcement changes.</p>
          <div className="row wrap"><button className="btn ghost" onClick={saveSlide}>Save first-slide link</button><button className="btn ghost" onClick={()=>setSlides(data.slides)} disabled={slides===data.slides}>Cancel link edit</button>{data.slides&&<button className="btn ghost" type="button" onClick={()=>save({...data,slideImage:undefined,slideVersion:Date.now()},'Requested a fresh first slide from Google.')}>Refresh from Google</button>}</div>
          <details><summary>Can't load the slide? Use a single image instead.</summary><div className="stack"><p className="small muted">Keep your school's sharing settings. In Google Slides, select slide 1 and download it as PNG or JPEG. Save that image here to display it without loading Google. Replace it when announcements change. Only use approved, non-sensitive content.</p><label>Upload first slide (PNG, JPEG or WebP, up to 2 MB)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void uploadSlide(file)}}/></label>{data.slideImage&&<button className="btn ghost" type="button" onClick={()=>save({...data,slideImage:undefined,slideVersion:Date.now()},'Local slide removed. The projector will use the saved Google link.')}>Remove local image</button>}</div></details>
        </div></details>
        <h3>Today's supplemental activity</h3>
        <label>Activity override<select value={override} onChange={e=>{setOverride(e.target.value as ActivityOverride);setMessage('Draft updated. Publish when ready.')}}>{ACTIVITY_OPTIONS.map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <p className="small muted">Automatic follows the weekday. An override applies only to this date. The supplemental activity changes only when you publish; the saved first slide is always shown.</p>
        {!kind?<p>No supplemental activity on this non-instructional date. Announcements only is available.</p>:kind==='announcements'?<p>Only the team announcement slide will be displayed.</p>:kind==='ela'?<><label>Journal prompt <select value={prompt} onChange={e=>setPrompt(e.target.value)}><option value="">Choose a prompt</option>{pool.map(p=><option key={p}>{p}</option>)}</select></label><div className="row"><button className="btn ghost" onClick={shuffle} disabled={pool.length<2}>Shuffle unused prompt</button><span className="muted">{pool.length} of {JOURNAL_PROMPTS.length} prompts available</span></div></>:kind==='math'?<label>Worksheet from last week (week of {previousWeek(date)})<select value={mathId} onChange={e=>setMathId(e.target.value)}><option value="">No worksheet linked yet</option>{resources.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>:<p>Friday: iPad free choice only after all required work is complete.</p>}
        <div className="row"><button className="btn primary" disabled={!kind} onClick={publish}>Publish today’s display</button><span className="muted">{data.days[date]?'Published · changes require republishing':'Not published'}</span></div>
        {message&&<p role="status" className="notice">{message}</p>}
      </section>
      <details className="panel more"><summary>Manage math worksheet links</summary><div className="stack">
        <p>Save PDFs in a district-approved Google Drive or Canvas location first. Add a link for each 15-question worksheet and the Monday of the week it reviews. Students access the PDF through the school’s existing approved workflow.</p>
        <div className="et-edit-grid"><label>Week reviewed (Monday)<input type="date" value={week} onChange={e=>setWeek(e.target.value)}/></label><label>Worksheet title<input maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Drive or Canvas link<input type="url" value={url} onChange={e=>setUrl(e.target.value)}/></label></div>
        <button className="btn ghost" onClick={addResource}>Add worksheet link</button>
        <ul className="et-resource-list">{data.resources.map(r=><li key={r.id}><span>{r.week} · {r.title}</span><button className="btn sm ghost" onClick={()=>save({...data,resources:data.resources.filter(x=>x.id!==r.id)},'Worksheet removed from the library. Published history remains.')}>Remove</button></li>)}</ul>
      </div></details>
      <h3>Projector preview</h3><Screen teamName={teamName} date={date} instructional={instructional} day={data.days[date]} slideUrl={data.slides} slideImage={data.slideImage} slideVersion={data.slideVersion} teamLogo={data.teamLogo}/>
      <details className="panel more"><summary>Published activity history</summary><ul>{Object.values(data.days).sort((a,b)=>b.date.localeCompare(a.date)).map(d=><li key={d.date}>{d.date} · {d.kind==='ela'?d.prompt:d.kind==='math'?(d.math?.title??'Math practice'):d.kind==='announcements'?'Announcements only':'iPad free choice'}</li>)}</ul></details>
    </div>}
  </>
}
