'use client'
// The Live Checkpoint comes to the student: it opens over whatever crawler page is showing, on every device in the class.
// The page underneath stays mounted, so typed work is exactly where it was afterwards. The server decides what is open,
// what is accepted and when time is up; this only shows it, and it always lets go (answered, expired, cancelled, signed
// out, or no connection after the time has passed).
import {useCallback,useEffect,useRef,useState} from 'react'
import {submitCheckpointAction} from '@/app/actions/cfu'
import {Countdown} from '@/app/teacher/cfu/countdown'
import {usePoll,CHECKPOINT_WAKE} from '@/lib/client/use-poll'
import * as hall from '@/lib/client/hall'
import {answered,boardKey,overlayView} from '@/lib/cfu/overlay'
import {HallAvatar} from './hall-avatar'
import {SignOutButton} from './announcer'
import './checkpoint-overlay.css'

type Board={id:string;mode:string;kind:string;question:string;choices:string[];status:string;expiresAt:string|null;serverNow:number;round:number;attempt:number;setOrder:number|null;reflectionBonusXp:number;lesson:{title:string}|null}
type Item={board:Board;own:{attempt:number;answer:string|null;text:string|null}|null}
type Waiting={id:string;question:string;lesson:string;kind:string}
const DONE={answered:['Answer locked in!','Results appear on the board when your teacher shows them.'],expired:['Time is up','This question has closed. No answer was recorded this time.'],cancelled:['Your teacher ended this question','Nothing else to do here.']} as const
const RETURN_AFTER=6
// The Bell Work draft prefix: signing out on a shared iPad clears these too.
const draftKey=(b:Board)=>`d404:bell-draft:checkpoint:${b.id}:${b.round}`

export function CheckpointOverlay(){
 const [items,setItems]=useState<Item[]>([]),[waiting,setWaiting]=useState<Waiting|null>(null),[minimized,setMinimized]=useState<string|null>(null),[facing,setFacing]=useState<string|null>(null),[pick,setPick]=useState<number>()
 const [sending,setSending]=useState<string|null>(null),[msg,setMsg]=useState(''),[text,setText]=useState(''),[lostAt,setLostAt]=useState<number|null>(null),[signedOut,setSignedOut]=useState(false),[left,setLeft]=useState(RETURN_AFTER),[now,setNow]=useState(0),[seenAt,setSeenAt]=useState(0)
 const dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),lock=useRef(false),opener=useRef<Element|null>(null)
 const load=useCallback(async():Promise<Item[]|null>=>{
  const r=await fetch('/api/checkpoint',{cache:'no-store'}).catch(()=>null)
  if(r?.status===401){setSignedOut(true);return null}
  if(!r?.ok){setLostAt(t=>t??Date.now());return null}
  const d=await r.json() as {items:Item[];waiting:Waiting|null}
  setLostAt(null);setSeenAt(Date.now());setSignedOut(false);setItems(d.items);setWaiting(d.waiting);return d.items
 },[])
 const unanswered=items.some(i=>i.board.status==='open'&&!answered(i))
 usePoll(load,()=>unanswered?2000:waiting?1500:items.some(i=>i.board.status==='open')?3000:items.some(i=>i.board.expiresAt&&i.board.serverNow-Date.parse(i.board.expiresAt)<600000)?6000:120000,{wake:CHECKPOINT_WAKE})
 useEffect(()=>{if(lostAt===null)return;const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[lostAt])
 const current=items.filter(i=>i.board.status==='open'&&!answered(i))
 // Offline, the deadline is measured on this device from the last answer the server gave.
 const lostAndExpired=lostAt!==null&&current.every(i=>i.board.expiresAt===null||now>seenAt+Date.parse(i.board.expiresAt)-i.board.serverNow+5000)
 const view=signedOut&&(facing||unanswered)?{kind:'signed-out' as const}:overlayView({items,waitingId:waiting?.id??null,minimized,facing,pick,lostAndExpired})
 const shown=view.kind!=='hidden',item=view.kind==='answer'?items[view.index]:null,b=item?.board,key=b?boardKey(b):null
 // Remember which question this device is facing, so its ending can be explained before the page returns.
 useEffect(()=>{if(key){setFacing(key);setMsg('');try{setText(sessionStorage.getItem(draftKey(b!))??'')}catch{setText('')}}},[key]) // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{hall.hold('cfu-overlay',shown);return()=>hall.hold('cfu-overlay',false)},[shown])
 useEffect(()=>{const d=dialog.current;if(!d)return
  if(shown&&!d.open){opener.current=document.activeElement;d.showModal()}
  if(!shown&&d.open){d.close();if(opener.current instanceof HTMLElement&&opener.current.isConnected)opener.current.focus({preventScroll:true})}
 },[shown])
 useEffect(()=>{if(shown)heading.current?.focus({preventScroll:true})},[shown,view.kind,key])
 useEffect(()=>{if(view.kind!=='done')return;setLeft(RETURN_AFTER);const t=setInterval(()=>setLeft(n=>n-1),1000);return()=>clearInterval(t)},[view.kind])
 const back=()=>{setFacing(null);setPick(undefined);setMsg('')}
 useEffect(()=>{if(view.kind==='done'&&left<=0)back()},[left,view.kind])
 const send=async(answer:string|null,body:string|null)=>{if(!b||lock.current)return;lock.current=true;setSending(answer??'text');setMsg('')
  const mine=boardKey(b),r=await submitCheckpointAction({id:b.id,round:b.round,attempt:b.attempt,answer,text:body}).catch(()=>null)
  // A dropped reply may still have been saved: look before asking the student to try again.
  const latest=await load(),saved=latest?.some(i=>boardKey(i.board)===mine&&answered(i))
  if(r?.ok||saved){try{sessionStorage.removeItem(draftKey(b))}catch{}}
  else setMsg(r?r.error:'Not sent yet: the connection dropped. Tap your answer again.')
  setSending(null);lock.current=false
 }
 const open=items.map((i,index)=>({i,index})).filter(x=>x.i.board.status==='open')
 return <>
  {waiting&&minimized===waiting.id&&view.kind==='hidden'&&<button type="button" className="cko-pill" onClick={()=>setMinimized(null)}>Live Checkpoint is about to start</button>}
  <dialog ref={dialog} className="cko" aria-labelledby="cko-h" onCancel={e=>e.preventDefault()} onClose={()=>{if(shown)dialog.current?.showModal()}}>
   {shown&&<div className="cko-in">
    <div className="cko-top"><strong>LIVE CHECKPOINT</strong>{open.length>1&&<span className="chip">{open.filter(x=>answered(x.i)).length} of {open.length} answered</span>}<span className="spacer"/>{b&&<Countdown large expiresAt={b.expiresAt} serverNow={b.serverNow} status={b.status} onExpire={()=>setTimeout(()=>void load(),500)}/>}</div>
    {view.kind==='waiting'&&waiting&&<>{waiting.lesson&&<p className="cko-lesson">{waiting.lesson}</p>}<h2 id="cko-h" ref={heading} tabIndex={-1}>{waiting.question}</h2>
     <div className="cko-center"><HallAvatar mood="neutral" size={96} decorative/><p className="cko-wait" role="status"><i aria-hidden/>Read and think. Your teacher is about to start.</p><p className="cko-lesson">{waiting.kind==='short'?'You will write your answer when it starts.':'The answer choices appear when it starts.'}</p>
     <button type="button" className="btn ghost" onClick={()=>setMinimized(waiting.id)}>Keep working until it starts</button></div></>}
    {view.kind==='answer'&&b&&<>
     {open.length>1&&<nav className="row" aria-label="Questions">{open.map(({i,index},n)=><button type="button" key={i.board.id} className={'btn sm '+(index===view.index?'primary':'ghost')} aria-current={index===view.index?'step':undefined} disabled={answered(i)||sending!==null} onClick={()=>setPick(index)}>Q{i.board.setOrder??n+1}{answered(i)?' ✓':''}</button>)}</nav>}
     {b.lesson&&<p className="cko-lesson">{b.lesson.title}</p>}<h2 id="cko-h" ref={heading} tabIndex={-1}>{b.question}</h2>
     {b.kind==='short'?<form className="stack" onSubmit={e=>{e.preventDefault();if(text.trim())void send(null,text)}}><label>Your answer<textarea maxLength={500} value={text} disabled={sending!==null} onChange={e=>{setText(e.target.value);try{sessionStorage.setItem(draftKey(b),e.target.value)}catch{}}}/></label><button className="btn primary" disabled={sending!==null||!text.trim()}>{sending?'Sending…':'Submit answer'}</button>{b.reflectionBonusXp?<p className="cko-lesson">+{b.reflectionBonusXp} XP bonus for a reflection in the first 60 seconds. You can still answer after that.</p>:null}</form>
     :<div className="cko-choices" role="group" aria-label="Answer choices">{b.choices.map((c,i)=><button type="button" key={c} className={'cko-choice'+(sending===c?' sending':'')} disabled={sending!==null} onClick={()=>void send(c,null)}><b aria-hidden>{String.fromCharCode(65+i)}</b><span>{c}{sending===c?' · sending…':''}</span></button>)}</div>}
     {msg&&<p className="cko-msg" role="alert">{msg}</p>}{lostAt!==null&&<p className="cko-msg" role="status">Reconnecting… Stay on this screen.</p>}
     <details className="cko-help"><summary>Something wrong?</summary><div className="row"><button type="button" className="btn ghost" onClick={()=>location.reload()}>Reload this page</button><SignOutButton className="btn ghost" label="Sign out"/></div></details>
    </>}
    {view.kind==='done'&&<div className="cko-center"><HallAvatar mood={view.reason==='answered'?'excited':'neutral'} size={110} decorative/><h2 id="cko-h" ref={heading} tabIndex={-1}>{DONE[view.reason][0]}</h2><p className="cko-lesson" role="status">{DONE[view.reason][1]}</p><button type="button" className="btn primary" onClick={back}>Return to my page</button><p className="cko-lesson" aria-hidden>Returning in {Math.max(0,left)} s</p></div>}
    {view.kind==='offline'&&<div className="cko-center"><h2 id="cko-h" ref={heading} tabIndex={-1}>Connection lost</h2><p className="cko-lesson">The time for this question has passed and this device cannot reach the server. Your other work is still on your page.</p><button type="button" className="btn primary" onClick={()=>{setItems([]);back()}}>Return to my page</button></div>}
    {view.kind==='signed-out'&&<div className="cko-center"><h2 id="cko-h" ref={heading} tabIndex={-1}>Please sign in again</h2><p className="cko-lesson">Your sign-in ended. Sign in and the checkpoint opens again if there is time.</p><a className="btn primary" href="/">Sign in</a><button type="button" className="btn ghost" onClick={()=>{setSignedOut(false);setItems([]);back()}}>Stay on my page</button></div>}
   </div>}
  </dialog>
 </>
}
