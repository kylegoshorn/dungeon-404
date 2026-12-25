'use client'
import {useEffect,useRef,useState,useTransition} from 'react'
import {usePoll} from '@/lib/client/use-poll'
import {sinceClient,CLOCK_CHANGED} from '@/lib/client/school-clock'
import {bellClock,nextBellPoll} from '@/lib/bell-work/clock'
import {bellAction} from '@/app/actions/bell-work'
import {submitWithDraft,clearSubmittedDraft} from '@/lib/bell-work/draft'
import {createCheckinSubmitter} from '@/lib/bell-work/checkin-client'
import * as hall from '@/lib/client/hall'
import {HallAvatar} from './hall-avatar'
import {BellCountdown} from './bell-countdown'
import {bellCard,bellButton,type BellTone} from '@/lib/bell-work/card'
import {buildSegment,choose,hash} from '@/lib/hall/script'
import {LINES} from '@/lib/content/announcer'
import {BELL_SIGNED_OUT} from '@/lib/action-error'
import './bell-work.css'

const reasons = [['still working','I’m here — still working'],['forgot to submit','I’m here — I forgot to submit'],['just arrived','I just arrived'],['technical problem','I’m having a technical problem'],['need help','I need help']]
const time = (value:string) => new Date(value).toLocaleTimeString('en-US',{timeZone:'America/Indiana/Indianapolis',hour:'numeric',minute:'2-digit'})
const ICON:Record<BellTone,string>={waiting:'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',open:'M4 20h4L19 9l-4-4L4 16v4Z','on-time':'m5 12.5 4.5 4.5L19 7.5',late:'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',excused:'M6 12h12',missing:'M12 8v5m0 3v.01M12 3 2.5 20h19L12 3Z',neutral:'M6 12h12'}
const StatusIcon=({tone}:{tone:BellTone})=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[tone]}/></svg>
export function BellWork(){
 const [data,setData]=useState<any>(null),[text,setText]=useState(''),[hasDraft,setHasDraft]=useState(false),[loaded,setLoaded]=useState(''),[loadedQuestion,setLoadedQuestion]=useState(''),[chosen,setChosen]=useState(''),[editingRevision,setEditingRevision]=useState(0),[message,setMessage]=useState(''),[failed,setFailed]=useState(false),[copyMessage,setCopyMessage]=useState(''),[checkReason,setCheckReason]=useState(''),[checkMessage,setCheckMessage]=useState(''),[checking,setChecking]=useState(false),[tick,setTick]=useState(0),[busy,start]=useTransition()
 const sessionRef=useRef('')
 const checkin=useRef(createCheckinSubmitter((reason:string)=>bellAction('checkin',{sessionId:sessionRef.current,reason})))
 const refresh=async()=>{try{const r=await fetch('/api/bell-work',{cache:'no-store'});if(r.ok){const d=await r.json();d.clientAt=Date.now();d.session=d.sessions?.find((s:any)=>s.id===chosen)??d.session;setData(d);if(d.session&&(loaded!==d.session.id||loadedQuestion!==d.session.question)){if(loaded===d.session.id&&loadedQuestion!==d.session.question)setMessage('The teacher corrected the question. Please read the updated prompt.');let draft:string|null=null;try{draft=sessionStorage.getItem(`d404:bell-draft:${d.studentId}:${d.session.id}`)}catch{}setText(draft??d.session.response);setFailed(false);setHasDraft(draft!==null);setEditingRevision(d.session.revision);setLoaded(d.session.id);setLoadedQuestion(d.session.question)}return d}}catch{setMessage('Connection problem — your answer is still here.')}}
 usePoll(refresh,()=>nextBellPoll(data,Date.now()),{wake:CLOCK_CHANGED})
 useEffect(()=>{if(chosen)void refresh()},[chosen])
 useEffect(()=>{const timer=setInterval(()=>setTick(Date.now()),1000);return()=>clearInterval(timer)},[])
 useEffect(()=>()=>hall.hold('bell-work-typing',false),[])
 // An open Bell Work with an unsent typed answer keeps H.A.L.L. waiting, so a student who taps outside the box to
 // close the iPad keyboard never finds the announcement covering Submit Bell Work. Announcements wait; none are lost.
 useEffect(()=>{const s=data?.session;let unsent=false;if(s&&!data.unavailable&&text.trim()&&text!==(s.response??'')){const at=Date.parse(data.now)+sinceClient(data.clientAt,tick||data.clientAt),state=bellClock(at,Date.parse(s.deadline),Date.parse(s.opensAt),Date.parse(s.closesAt)).state;unsent=(state==='open'||state==='late')&&(s.disposition==='required'||s.optional)}hall.hold('bell-work-unsent',unsent)},[data,text,tick])
 useEffect(()=>()=>{hall.hold('bell-work-unsent',false);hall.hold('bell-work-result',false)},[])
 useEffect(()=>{hall.hold('bell-work-submission',busy||checking);return()=>hall.hold('bell-work-submission',false)},[busy,checking])
 // Excused is announced once per Bell Work on this device; H.A.L.L. remembers what it has already played.
 const excusedId=data?.session?.disposition==='excused'&&!data.session.submittedAt?data.session.id as string:null
 useEffect(()=>{if(!excusedId)return;const lib=LINES['bell-excused'],seed=hash(excusedId);hall.enqueue([buildSegment({id:`bell-excused:${excusedId}`,kind:'bell-excused',headline:choose(lib.headline,seed,1),body:choose(lib.body,seed,2),expression:choose(lib.expression,seed,3)})])},[excusedId])
 if(!data||data.unavailable||!data.session)return null
 const s=data.session;sessionRef.current=s.id
 // Derived from the last server response; the server still decides whether a submission is accepted.
 const now=Date.parse(data.now)+sinceClient(data.clientAt,tick||data.clientAt)
 const clock=bellClock(now,Date.parse(s.deadline),Date.parse(s.opensAt),Date.parse(s.closesAt))
 const available=(clock.state==='open'||clock.state==='late')&&(s.disposition==='required'||s.optional)
 const excluded=s.disposition!=='required'&&!s.optional
 const card=bellCard({disposition:s.disposition,optional:s.optional,submittedAt:s.submittedAt,status:s.status,clock:clock.state})
 const button=bellButton({text,saved:s.response,submitted:!!s.submittedAt,busy,failed})
 const submit=()=>start(async()=>{const key=`d404:bell-draft:${data.studentId}:${s.id}`,sent=text;setMessage('');setFailed(false)
  const r=await submitWithDraft(()=>bellAction('submit',{sessionId:s.id,response:sent,revision:editingRevision,question:s.question}),()=>clearSubmittedDraft(sessionStorage,key,sent))
  const done=(revision:number,words:string)=>{setMessage(words);hall.hold('bell-work-typing',false);try{setHasDraft(sessionStorage.getItem(key)!==null)}catch{}setEditingRevision(revision)
   // Give the confirmation a moment to arrive, so it plays before anything else that was waiting.
   hall.hold('bell-work-result',true);hall.nudge();setTimeout(()=>hall.hold('bell-work-result',false),1800)}
  if(r?.ok){done(r.result.revision,r.result.revision>1?'Response saved. Your first submission time and your on-time or late record did not change.':r.result.xpAwarded?`Response saved · +${r.result.xpAwarded} XP`:'Response saved.');await refresh();return}
  // The connection may have dropped after the server saved it. Ask before saying it failed, so nobody submits twice.
  const latest=(await refresh())?.sessions?.find((x:any)=>x.id===s.id)
  if(latest?.submittedAt&&latest.response===sent){try{clearSubmittedDraft(sessionStorage,key,sent)}catch{}done(latest.revision,'Response saved.');return}
  setFailed(!r);setMessage(r?r.error:'Connection problem — your answer is still here and was not sent. Check the Wi-Fi, then press Try again.')
 })
 const sendCheckin=async(reason:string)=>{setCheckReason(reason);setChecking(true);setCheckMessage('');const result=await checkin.current(reason);if(result.kind==='network')setCheckMessage('Connection problem — your selection is still here. Please retry.');else if(result.kind==='result'){setCheckMessage(result.result.ok?'Check-in recorded. Your submission deadline is unchanged.':result.result.error);if(result.result.ok)await refresh()}setChecking(false)}
 return <section className={`panel stack student-bell bw-${card.tone}`} aria-label="Daily Bell Work" onFocusCapture={()=>hall.hold('bell-work-typing',true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))hall.hold('bell-work-typing',false)}}>
  <div className="bw-head"><div><div className="kicker">H.A.L.L. · DAILY PAPERWORK</div><h2>Bell Work · {s.title}</h2></div><p className="bw-status"><StatusIcon tone={card.tone}/>{card.label}</p></div>
  {data.sessions?.length>1&&<label>Bell Work activity<select value={s.id} onChange={e=>{setChosen(e.target.value);setLoaded('');setCheckReason('');setCheckMessage('')}}>{data.sessions.map((x:any)=><option key={x.id} value={x.id}>{x.date}: {x.title}</option>)}</select></label>}
  <p className="student-bell-question">{s.question}</p><p className="bw-detail">{card.detail}{s.submittedAt?` First submitted at ${time(s.submittedAt)}${s.revisedAt?`, last changed at ${time(s.revisedAt)}`:''}.`:''}</p>
  {!excluded&&<>{!s.submittedAt&&<BellCountdown deadline={s.deadline} serverNow={data.now} opensAt={s.opensAt} closesAt={s.closesAt}/>}<p className="bw-times">Opens {time(s.opensAt)} · On-time until {time(s.deadline)} · Closes {time(s.closesAt)} (Indiana time). Times include your approved adjustments.</p></>}
  {s.needsCheckin&&<div className="panel"><HallAvatar mood="neutral" size={56} decorative/><p>The Bell Work deadline has passed. Please confirm your status.</p><div className="row" aria-busy={checking}>{reasons.map(([reason,label])=><button className="btn" key={reason} disabled={checking} aria-pressed={checkReason===reason} onClick={()=>void sendCheckin(reason)}>{label}</button>)}</div>{checkReason&&checkMessage.startsWith('Connection problem')&&<button className="btn" disabled={checking} onClick={()=>void sendCheckin(checkReason)}>Retry check-in</button>}</div>}
  {checkMessage?<p role="status">{checkMessage}</p>:s.checkinReason&&<p className="muted">Your private check-in was recorded.</p>}{s.location&&<p className="notice"><strong>Today’s location:</strong> {s.location}</p>}{s.technicalProblem&&<p className="notice">Your teacher has noted a technical problem.</p>}
  {available?<>{editingRevision!==s.revision&&<p className="notice warn">A newer response is saved. <button className="btn" onClick={()=>setLoaded('')}>Reload saved response</button></p>}<label>Your response<textarea aria-describedby="bell-response-help" aria-busy={busy} maxLength={10000} value={text} onChange={e=>{setText(e.target.value);setFailed(false);if(message)setMessage('');try{sessionStorage.setItem(`d404:bell-draft:${data.studentId}:${s.id}`,e.target.value);setHasDraft(true)}catch{}}}/></label><p id="bell-response-help" className="muted">{s.submittedAt?'You can change your answer until the window closes. Your first submission decides on time or late.':hasDraft?'Draft saved on this device. It is not sent until you press Submit Bell Work.':'Your draft saves on this device as you type.'}</p><button type="button" className={`btn bw-submit is-${button.state}`} disabled={button.disabled} aria-busy={busy} onClick={submit}>{button.label}</button></>:!excluded&&<><p className="muted">{clock.state==='waiting'?'The submission window has not opened.':'Submission window closed. Ask your teacher about an exception.'}</p>{hasDraft&&<><label>Your unsent draft — you can select and copy it<textarea readOnly value={text}/></label><button className="btn" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(text);setCopyMessage("Draft copied.")}catch{setCopyMessage("Select your draft and use your device’s copy command.")}}}>Copy draft</button>{copyMessage&&<p role="status">{copyMessage}</p>}</>}</>}
  <p className={message?`bw-message${failed||!/^Response saved/.test(message)?' err':''}`:'sr-only'} role="status">{busy?'Submitting your answer…':message}{!busy&&message===BELL_SIGNED_OUT&&<> <button type="button" className="btn sm" onClick={()=>window.location.assign('/')}>Sign in again</button></>}</p>
 </section>
}
