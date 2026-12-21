'use client'
import {useEffect,useRef,useState,useTransition} from 'react'
import {usePoll} from '@/lib/client/use-poll'
import {bellClock,nextBellPoll} from '@/lib/bell-work/clock'
import {bellAction} from '@/app/actions/bell-work'
import {submitWithDraft,clearSubmittedDraft} from '@/lib/bell-work/draft'
import {createCheckinSubmitter} from '@/lib/bell-work/checkin-client'
import * as hall from '@/lib/client/hall'
import {HallAvatar} from './hall-avatar'
import {BellCountdown} from './bell-countdown'

const reasons = [['still working','I’m here — still working'],['forgot to submit','I’m here — I forgot to submit'],['just arrived','I just arrived'],['technical problem','I’m having a technical problem'],['need help','I need help']]
const time = (value:string) => new Date(value).toLocaleTimeString('en-US',{timeZone:'America/Indiana/Indianapolis',hour:'numeric',minute:'2-digit'})
export function BellWork(){
 const [data,setData]=useState<any>(null),[text,setText]=useState(''),[hasDraft,setHasDraft]=useState(false),[loaded,setLoaded]=useState(''),[loadedQuestion,setLoadedQuestion]=useState(''),[chosen,setChosen]=useState(''),[editingRevision,setEditingRevision]=useState(0),[message,setMessage]=useState(''),[copyMessage,setCopyMessage]=useState(''),[checkReason,setCheckReason]=useState(''),[checkMessage,setCheckMessage]=useState(''),[checking,setChecking]=useState(false),[tick,setTick]=useState(0),[busy,start]=useTransition()
 const sessionRef=useRef('')
 const checkin=useRef(createCheckinSubmitter((reason:string)=>bellAction('checkin',{sessionId:sessionRef.current,reason})))
 const refresh=async()=>{try{const r=await fetch('/api/bell-work',{cache:'no-store'});if(r.ok){const d=await r.json();d.clientAt=Date.now();d.session=d.sessions?.find((s:any)=>s.id===chosen)??d.session;setData(d);if(d.session&&(loaded!==d.session.id||loadedQuestion!==d.session.question)){if(loaded===d.session.id&&loadedQuestion!==d.session.question)setMessage('The teacher corrected the question. Please read the updated prompt.');let draft:string|null=null;try{draft=sessionStorage.getItem(`d404:bell-draft:${d.studentId}:${d.session.id}`)}catch{}setText(draft??d.session.response);setHasDraft(draft!==null);setEditingRevision(d.session.revision);setLoaded(d.session.id);setLoadedQuestion(d.session.question)}}}catch{setMessage('Connection problem — your answer is still here.')}}
 usePoll(refresh,()=>nextBellPoll(data,Date.now()))
 useEffect(()=>{if(chosen)void refresh()},[chosen])
 useEffect(()=>{const timer=setInterval(()=>setTick(Date.now()),1000);return()=>clearInterval(timer)},[])
 useEffect(()=>()=>hall.hold('bell-work-typing',false),[])
 // An open Bell Work with an unsent typed answer keeps H.A.L.L. waiting, so a student who taps outside the box to
 // close the iPad keyboard never finds the announcement covering Submit Bell Work. Announcements wait; none are lost.
 useEffect(()=>{const s=data?.session;let unsent=false;if(s&&!data.unavailable&&text.trim()&&text!==(s.response??'')){const at=Date.parse(data.now)+Math.max(0,(tick||data.clientAt)-data.clientAt),state=bellClock(at,Date.parse(s.deadline),Date.parse(s.opensAt),Date.parse(s.closesAt)).state;unsent=(state==='open'||state==='late')&&(s.disposition==='required'||s.optional)}hall.hold('bell-work-unsent',unsent)},[data,text,tick])
 useEffect(()=>()=>hall.hold('bell-work-unsent',false),[])
 useEffect(()=>{hall.hold('bell-work-submission',busy||checking);return()=>hall.hold('bell-work-submission',false)},[busy,checking])
 if(!data||data.unavailable||!data.session)return null
 const s=data.session;sessionRef.current=s.id
 // Derived from the last server response; the server still decides whether a submission is accepted.
 const now=Date.parse(data.now)+Math.max(0,(tick||data.clientAt)-data.clientAt)
 const clock=bellClock(now,Date.parse(s.deadline),Date.parse(s.opensAt),Date.parse(s.closesAt))
 const available=(clock.state==='open'||clock.state==='late')&&(s.disposition==='required'||s.optional)
 const excluded=s.disposition!=='required'&&!s.optional
 const status=excluded?(s.disposition==='excused'?'Excused':s.disposition==='not required'?'Not required':s.disposition):s.submittedAt?`Submitted successfully · ${s.status}`:clock.state==='waiting'?'Not yet open':clock.state==='open'?'Open · on time':clock.state==='late'?'Late submission available':'Closed'
 const sendCheckin=async(reason:string)=>{setCheckReason(reason);setChecking(true);setCheckMessage('');const result=await checkin.current(reason);if(result.kind==='network')setCheckMessage('Connection problem — your selection is still here. Please retry.');else if(result.kind==='result'){setCheckMessage(result.result.ok?'Check-in recorded. Your submission deadline is unchanged.':result.result.error);if(result.result.ok)await refresh()}setChecking(false)}
 return <section className="panel stack student-bell" aria-label="Daily Bell Work" onFocusCapture={()=>hall.hold('bell-work-typing',true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))hall.hold('bell-work-typing',false)}}>
  <div className="kicker">H.A.L.L. · DAILY PAPERWORK</div><h2>Bell Work · {s.title}</h2>
  {data.sessions?.length>1&&<label>Bell Work activity<select value={s.id} onChange={e=>{setChosen(e.target.value);setLoaded('');setCheckReason('');setCheckMessage('')}}>{data.sessions.map((x:any)=><option key={x.id} value={x.id}>{x.date}: {x.title}</option>)}</select></label>}
  <p className="student-bell-question">{s.question}</p><p><strong>{status}</strong>{s.submittedAt?` · First submitted ${time(s.submittedAt)}`:''}</p>
  {!excluded&&<><BellCountdown deadline={s.deadline} serverNow={data.now} opensAt={s.opensAt} closesAt={s.closesAt}/><p className="muted">Opens {time(s.opensAt)} · On-time until {time(s.deadline)} · Closes {time(s.closesAt)} (Indiana time). Times include your approved adjustments.</p></>}
  {s.needsCheckin&&<div className="panel"><HallAvatar mood="neutral" size={56} decorative/><p>The Bell Work deadline has passed. Please confirm your status.</p><div className="row" aria-busy={checking}>{reasons.map(([reason,label])=><button className="btn" key={reason} disabled={checking} aria-pressed={checkReason===reason} onClick={()=>void sendCheckin(reason)}>{label}</button>)}</div>{checkReason&&checkMessage.startsWith('Connection problem')&&<button className="btn" disabled={checking} onClick={()=>void sendCheckin(checkReason)}>Retry check-in</button>}</div>}
  {checkMessage?<p role="status">{checkMessage}</p>:s.checkinReason&&<p className="muted">Your private check-in was recorded.</p>}{s.location&&<p className="notice"><strong>Today’s location:</strong> {s.location}</p>}{s.optional&&<p className="muted">Optional Bell Work: answer if you like. It never counts as missing.</p>}{s.technicalProblem&&<p className="notice">Your teacher has noted a technical problem.</p>}
  {available?<>{editingRevision!==s.revision&&<p className="notice warn">A newer response is saved. <button className="btn" onClick={()=>setLoaded('')}>Reload saved response</button></p>}<label>Your response<textarea aria-describedby="bell-response-help" aria-busy={busy} maxLength={10000} value={text} onChange={e=>{setText(e.target.value);try{sessionStorage.setItem(`d404:bell-draft:${data.studentId}:${s.id}`,e.target.value);setHasDraft(true)}catch{}}}/></label><p id="bell-response-help" className="muted">Revisions keep your original timestamp. Revisions after the cutoff are marked late.</p><button className="btn" disabled={busy||!text.trim()} onClick={()=>start(async()=>{const key=`d404:bell-draft:${data.studentId}:${s.id}`;const r=await submitWithDraft(()=>bellAction('submit',{sessionId:s.id,response:text,revision:editingRevision,question:s.question}),()=>clearSubmittedDraft(sessionStorage,key,text));if(!r){setMessage('Connection problem — your answer is still here.');return}setMessage(r.ok?(r.result.xpAwarded?`Response saved · +${r.result.xpAwarded} XP`:'Response saved · +0 XP'):r.error);if(r.ok){hall.hold('bell-work-typing',false);try{setHasDraft(sessionStorage.getItem(key)!==null)}catch{}setEditingRevision(r.result.revision);await refresh()}})}>{message.startsWith('Connection problem')?'Retry submission':s.revision?'Save revision':'Submit Bell Work'}</button></>:!excluded&&<><p className="muted">{clock.state==='waiting'?'The submission window has not opened.':'Submission window closed. Ask your teacher about an exception.'}</p>{hasDraft&&<><label>Your unsent draft — you can select and copy it<textarea readOnly value={text}/></label><button className="btn" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(text);setCopyMessage("Draft copied.")}catch{setCopyMessage("Select your draft and use your device’s copy command.")}}}>Copy draft</button>{copyMessage&&<p role="status">{copyMessage}</p>}</>}</>}
  {message&&<p role="status">{message}</p>}
 </section>
}
