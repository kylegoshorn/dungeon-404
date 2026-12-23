'use client'
import { Modal } from '@/components/ui/dialog'
import Link from 'next/link'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { awardXpAction, awardLiveXpAction, undoRequestAction, saveSeatingAction, helpRecordAction, helpUndoAction } from '@/app/actions/teacher'
import { Icon } from '@/components/navigation/icon'
import { bellAction } from '@/app/actions/bell-work'
import { securityAction } from '@/app/actions/security'
import { schoolInstant } from '@/lib/bell-work/schedule'
import { LiveBulk } from './live-bulk'
import {matchesBellFilter,type BellFilter} from '@/lib/classroom/bell-filter'

/** Private, teacher-only context for one student (never rendered on projector or student screens). */
export type SeatInfo = { bell: string | null; disposition?: string | null; exceptionNote?: string; responseStatus?:string|null; response?:string|null; submittedAt?:string|null; revisedAt?:string|null; revision?:number|null; deadline?:string; closesAt?:string; recentXp?:{delta:number;reason:string}[]; checkin?:string|null; technical?:boolean; attendance: string | null; attendanceNote?: string; attendanceVersion?:string|null; help: { counted: number; freeLeft: number; deduction: number; overridden: boolean; lastId: string | null; exemptAll?: boolean } | null }

type Mode='xp'|'help'|'attendance'|'excuse'
const shortName=(name:string)=>{const parts=name.trim().split(/\s+/);return parts.length>1?parts[0]+' '+parts[parts.length-1][0]+'.':parts[0]}
type Student = { user_id: string; real_name: string; crawler_name: string; xp: number; level: number; xp_today: number }

export function Seating({ classroomId, roster, cells: initial, version: v0, layout, quick, maxCustom, reasons, info = {}, sessionId = null, nonBellDay=null, project = null, projects = [], freeHelps = 3, initialMode='xp', className='Classroom',live=false,focusStudent,grade='',picker=null }: {
  classroomId: string; roster: Student[]; cells: (string | null)[]; version: number; layout: { rows: number; cols: number; seats: number[] }; quick: number[]; maxCustom: number; reasons: string[]
  info?: Record<string, SeatInfo>; sessionId?: string | null; nonBellDay?:string|null; project?: { id: string; title: string } | null; freeHelps?: number; projects?: {id:string;title:string}[]; initialMode?:Mode; className?:string;live?:boolean;focusStudent?:string;grade?:string; picker?:ReactNode
}) {
  const router = useRouter()
  const [filter,setFilter]=useState<BellFilter>('all')
  const [mode,setMode]=useState<Mode>(initialMode),[inspect,setInspect]=useState(live),[exempt,setExempt]=useState(false)
  const [lastHelp,setLastHelp]=useState<{id:string;sid:string}|null>(null)
  // Teach Live: 7th/8th get exactly Award XP, Bell Work Excused and Project Help; 6th grade gets Award XP and Project Help.
  const sixth=grade==='6th'
  const modeList=(live?(sixth?[{id:'xp',name:'Award XP',icon:'star'},{id:'help',name:'Project Help',icon:'people'}]:[{id:'xp',name:'Award XP',icon:'star'},{id:'excuse',name:'Bell Work Excused',icon:'check'},{id:'help',name:'Project Help',icon:'people'}]):[{id:'xp',name:'Award XP',icon:'star'},{id:'excuse',name:'Bell Work Excused',icon:'check'},{id:'help',name:'Project Help',icon:'people'},{id:'attendance',name:'Attendance',icon:'check'}]) as {id:Mode;name:string;icon:'star'|'check'|'people'}[]
  const [excuseIds,setExcuseIds]=useState<string[]>([]),[lastExcuseBatch,setLastExcuseBatch]=useState<{studentId:string;before:{disposition:string;note:string}}[]>([])
  const liveExcuse=live&&!sixth&&mode==='excuse'&&!inspect
  const [lastExcuse,setLastExcuse]=useState<{sid:string;disposition:string;note:string}|null>(null)
  const [lastAttendance,setLastAttendance]=useState<{sid:string;status:string;note:string;version:string}|null>(null)
  const [absenceMode,setAbsenceMode]=useState(false),[absentIds,setAbsentIds]=useState<string[]>([]),[absentVersions,setAbsentVersions]=useState<Record<string,string|null>>({}),[lastBatch,setLastBatch]=useState<any[]>([])
  const [exceptionNote,setExceptionNote]=useState(''),[exceptionDeadline,setExceptionDeadline]=useState(''),[exceptionClose,setExceptionClose]=useState('')
  const actionLock=useRef(false)
  useEffect(()=>{setMode(initialMode)},[initialMode])
  const [studentSeat,setStudentSeat]=useState<number|null>(null)
  const openedFocus=useRef<string|null>(null)
  useEffect(()=>{setExceptionNote('');setExceptionDeadline('');setExceptionClose('')},[studentSeat])
  const [cells, setCells] = useState(initial)
  const [version, setVersion] = useState(v0)
  const [xp, setXp] = useState<Record<string, number>>(Object.fromEntries(roster.map(r => [r.user_id, r.xp])))
  const [amount, setAmount] = useState(quick[0] ?? 1)
  const [custom, setCustom] = useState('')
  const [reason, setReason] = useState('')
  const [arrange, setArrange] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)
  const [flash, setFlash] = useState<number | null>(null)
  const [history, setHistory] = useState<{ requestId: string; id: string; label: string; revision:{xp:number;events:number;undone:number} }[]>([])
  const xpRequest=useRef<{key:string;id:string}|null>(null)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [names, setNames] = useState<'real' | 'crawler'>('real')
  const [pending, start] = useTransition()
  useEffect(()=>{setXp(Object.fromEntries(roster.map(r=>[r.user_id,r.xp])))},[roster])
  useEffect(()=>{setLastHelp(null)},[project?.id])
  useEffect(()=>{setLastAttendance(null);setLastBatch([]);setLastExcuse(null);setStudentSeat(null);setAbsenceMode(false);setAbsentIds([])},[sessionId,nonBellDay])
  useEffect(()=>{if(focusStudent&&openedFocus.current!==focusStudent){const at=initial.indexOf(focusStudent);if(at>=0){openedFocus.current=focusStudent;setStudentSeat(at)}}},[focusStudent,initial])
  useEffect(()=>{if(!dirty&&v0>version){setCells(initial);setVersion(v0)}},[initial,v0,dirty,version])
  const byId = new Map(roster.map(r => [r.user_id, r]))
  const unseated = roster.filter(r => !cells.includes(r.user_id))

  const tap = (i: number) => {
    const sid = cells[i]
    if (arrange) {
      if (picked === null) { setPicked(i); return }
      const next = [...cells]; [next[picked], next[i]] = [next[i], next[picked]]; setCells(next); setPicked(null); setDirty(true); return
    }
    if (!sid) return
    if(live&&!reason.trim()){setMsg({t:'Choose a reason before changing XP.',err:true});return}
    const n = custom ? Math.trunc(Number(custom)) : amount
    if (!n || Math.abs(n) > maxCustom) { setMsg({ t: `Amount must be between -${maxCustom} and ${maxCustom}`, err: true }); return }
    const key=JSON.stringify([sid,n,reason]);if(!live||xpRequest.current?.key!==key)xpRequest.current={key,id:crypto.randomUUID()}
    const requestId = xpRequest.current.id
    setXp(x => ({ ...x, [sid]: Math.max(0, (x[sid] ?? 0) + n) }))
    setFlash(i); setTimeout(() => setFlash(f => (f === i ? null : f)), 600)
    const label = `${n > 0 ? '+' : ''}${n} → ${byId.get(sid)?.real_name}`
    start(async () => {
      try {
      const r = await (live ? awardLiveXpAction : awardXpAction)({ studentIds: [sid], delta: n, reason, requestId })
      if (!r.ok) { setMsg({ t: r.error, err: true }); setXp(x => ({ ...x, [sid]: (x[sid] ?? 0) - n })); return }
      xpRequest.current=null
      setXp(x => ({ ...x, [sid]: r.data[0].xp }))
      if(!r.data[0].duplicate)setHistory(h => [{ requestId, id: sid, label,revision:r.data[0].revision }, ...h].slice(0, 10))
      setMsg({ t: label + (r.data[0].levelsGained ? ' · LEVEL UP!' : '') })
      } catch { setXp(x => ({ ...x, [sid]: Math.max(0,(x[sid] ?? 0) - n) }));setMsg({t:'Could not confirm the award. Retry the same action to avoid a duplicate.',err:true}) }
    })
  }
  const undo = () => {
    const last = history[0]; if (!last) return
    start(async () => {
      const r = await undoRequestAction(last.requestId, [last.id],{[last.id]:last.revision})
      if (r.ok) { setHistory(h => h.slice(1)); setMsg({ t: `Undone: ${last.label}` }); router.refresh() } else setMsg({ t: r.error, err: true })
    })
  }
  const place = (sid: string) => {
    const seat = picked !== null && !cells[picked] && layout.seats.includes(picked) ? picked : layout.seats.find(s => !cells[s])
    if (seat === undefined) { setMsg({ t: 'No empty seats', err: true }); return }
    const next = [...cells]; next[seat] = sid; setCells(next); setPicked(null); setDirty(true)
  }
  const save = () => start(async () => {
    const r = await saveSeatingAction(classroomId, cells, version)
    if (r.ok) { setVersion(r.data.version); setDirty(false); setArrange(false); setMsg({ t: 'Seating chart saved.' }); router.refresh() } else setMsg({ t: r.error, err: true })
  })

  const helpRequest = useRef<{ key: string; id: string } | null>(null)
  const runPrivate=(work:()=>Promise<void>)=>{if(actionLock.current)return;actionLock.current=true;start(async()=>{try{await work()}catch{setMsg({t:'Could not confirm the save. Refresh or retry.',err:true})}finally{actionLock.current=false}})}
  const saveAttendance=(payload:Record<string,unknown>)=>sessionId?bellAction('attendance',{...payload,sessionId,kind:'attendance'}):bellAction('non-bell-attendance',{...payload,classroomId,day:nonBellDay})
  const markAttendance=(sid:string,value:string)=>{if((!sessionId&&!nonBellDay)||!info[sid]?.attendance)return;runPrivate(async()=>{
    const previous={sid,status:info[sid].attendance!,note:info[sid].attendanceNote??''}
    const r=await saveAttendance({ids:[sid],value,note:previous.note})
    setMsg(r.ok?{t:shortName(byId.get(sid)?.real_name??'Student')+': '+value+' saved.'}:{t:r.error,err:true})
    if(r.ok){const saved=r.result?.changes?.[0];if(saved)setLastAttendance({sid,status:saved.before.status,note:saved.before.note,version:saved.version});router.refresh()}
  })}
  const undoAttendance=()=>{if((!sessionId&&!nonBellDay)||!lastAttendance)return;const prev=lastAttendance;runPrivate(async()=>{
   const r=await saveAttendance({ids:[prev.sid],value:prev.status,note:prev.note,expectedVersion:prev.version})
   if(r.ok){setLastAttendance(null);router.refresh();setMsg({t:'Attendance restored.'})}else setMsg({t:r.error,err:true})
  })}
  const canBatch=!!(sessionId||nonBellDay)&&roster.some(s=>info[s.user_id]?.attendance!=null)
  const toggleAbsent=(sid:string)=>{if(info[sid]?.attendance==null||info[sid]?.attendance==='absent')return;setAbsentVersions(v=>({...v,[sid]:info[sid]?.attendanceVersion??null}));setAbsentIds(ids=>ids.includes(sid)?ids.filter(id=>id!==sid):[...ids,sid])}
  const beginAbsence=()=>{setAbsentIds([]);setStudentSeat(null);setInspect(false);setMsg(null);setAbsenceMode(true)}
  const cancelAbsence=()=>{setAbsenceMode(false);setAbsentIds([]);setMsg({t:'Unsaved absence selections cleared.'})}
  const saveAbsences=()=>{if((!sessionId&&!nonBellDay)||!absentIds.length||!absenceMode)return;const ids=[...absentIds];runPrivate(async()=>{
   const r=await saveAttendance({ids,value:'absent',preserveNote:true,...(nonBellDay?{expectedVersions:Object.fromEntries(ids.map(id=>[id,absentVersions[id]??null]))}:{})})
   if(!r.ok){setMsg({t:r.error,err:true});return}
   setAbsentIds([]);setAbsenceMode(false);setLastAttendance(null);setLastBatch(nonBellDay?(r.result?.changes??[]):[]);setMsg({t:ids.length+' classroom '+(ids.length===1?'absence':'absences')+' saved. Other students and official school attendance are unchanged.'});router.refresh()
  })}
  const undoBatch=()=>{if(!nonBellDay||!lastBatch.length)return;runPrivate(async()=>{const r=await bellAction('non-bell-attendance-undo',{classroomId,day:nonBellDay,changes:lastBatch});setMsg(r.ok?{t:'Attendance restored.'}:{t:r.error,err:true});if(r.ok){setLastBatch([]);router.refresh()}})}
  const excuseBell=(sid:string)=>{const previous=info[sid];if(!sessionId||!previous?.disposition||previous.disposition==='excused')return;runPrivate(async()=>{
    const r=await bellAction('attendance',{sessionId,ids:[sid],kind:'disposition',value:'excused',note:previous.exceptionNote??''})
    if(!r.ok){setMsg({t:r.error,err:true});return}
    setLastExcuse({sid,disposition:previous.disposition!,note:previous.exceptionNote??''})
    setMsg({t:shortName(byId.get(sid)?.real_name??'Student')+': Bell Work excused. Attendance unchanged.'});router.refresh()
  })}
  const undoExcuse=()=>{if(!sessionId||!lastExcuse)return;const previous=lastExcuse;runPrivate(async()=>{
    const r=await bellAction('attendance',{sessionId,ids:[previous.sid],kind:'disposition',value:previous.disposition,note:previous.note})
    if(!r.ok){setMsg({t:r.error,err:true});return}
    setLastExcuse(null);setMsg({t:'Bell Work requirement restored. Attendance unchanged.'});router.refresh()
  })}
  const toggleExcuse=(sid:string)=>{const d=info[sid];if(!sessionId||d?.disposition!=='required'||d?.responseStatus)return;setExcuseIds(ids=>ids.includes(sid)?ids.filter(id=>id!==sid):[...ids,sid])}
  const saveExcused=()=>{if(!sessionId||!excuseIds.length)return;const ids=[...excuseIds];runPrivate(async()=>{
    const r=await bellAction('excuse-batch',{sessionId,ids})
    if(!r.ok){setMsg({t:r.error,err:true});return}
    const res=r.result as {changes:{studentId:string;before:{disposition:string;note:string}}[];skipped:{studentId:string;reason:string}[]}
    setExcuseIds([]);setLastExcuseBatch(res.changes)
    setMsg({t:res.changes.length+' Bell Work '+(res.changes.length===1?'requirement':'requirements')+' excused. Nobody else changed; attendance is unchanged.'+(res.skipped.length?' Not changed: '+res.skipped.map(s=>shortName(byId.get(s.studentId)?.real_name??'Student')+' ('+s.reason+')').join(', ')+'.':'')});router.refresh()
  })}
  const undoExcuseBatch=()=>{if(!sessionId||!lastExcuseBatch.length)return;runPrivate(async()=>{
    const r=await bellAction('excuse-batch-undo',{sessionId,changes:lastExcuseBatch})
    setMsg(r.ok?{t:'Bell Work requirements restored.'}:{t:r.error,err:true});if(r.ok){setLastExcuseBatch([]);router.refresh()}
  })}
  const technical=(sid:string,value:boolean)=>{if(!sessionId)return;runPrivate(async()=>{const r=await bellAction('attendance',{sessionId,ids:[sid],kind:'technical',value:String(value)});setMsg(r.ok?{t:value?'Technical issue recorded.':'Technical issue cleared.'}:{t:r.error,err:true});if(r.ok)router.refresh()})}
  const exception=(sid:string,kind:'timing'|'makeup')=>{if(!sessionId)return;let deadline:string,closesAt:string;try{const convert=(v:string)=>{const [day,time]=v.split('T');return schoolInstant(day,time).toISOString()};deadline=convert(exceptionDeadline);closesAt=convert(exceptionClose)}catch{setMsg({t:'Enter valid Indiana deadline and closing times.',err:true});return}runPrivate(async()=>{const r=await bellAction('attendance',{sessionId,ids:[sid],kind,value:'',note:exceptionNote,deadline,closesAt});setMsg(r.ok?{t:kind==='makeup'?'Makeup window saved.':'Timing exception saved.'}:{t:r.error,err:true});if(r.ok)router.refresh()})}
  const clearLockout=(sid:string)=>{const why=prompt('Why are you clearing this student’s sign-in lockout?');if(!why?.trim())return;runPrivate(async()=>{const r=await securityAction('clear-lockout',{studentId:sid,reason:why});setMsg(r.ok?{t:'Sign-in lockout cleared.'}:{t:r.error,err:true});if(r.ok)router.refresh()})}
  const recordHelp=(sid:string,exempt:boolean)=>{if(!project||!info[sid]?.help)return;runPrivate(async()=>{
    const key=project.id+':'+sid+':'+exempt
    const request=helpRequest.current?.key===key?helpRequest.current.id:crypto.randomUUID()
    helpRequest.current={key,id:request}
    const r=await helpRecordAction(sid,project.id,request,exempt)
    if(!r.ok){setMsg({t:r.error,err:true});return}
    helpRequest.current=null;setLastHelp({id:r.data.id,sid})
    setMsg({t:(exempt?'Exempt help':'Project help')+' recorded for '+shortName(byId.get(sid)?.real_name??'Student')+'.'});router.refresh()
  })}
  const undoHelp=(sid:string,helpId:string)=>runPrivate(async()=>{
    const r=await helpUndoAction(helpId)
    setMsg(r.ok?{t:'Help entry undone for '+shortName(byId.get(sid)?.real_name??'Student')+'.'}:{t:r.error,err:true})
    if(r.ok){setLastHelp(null);router.refresh()}
  })
  function changeProject(id:string){if(dirty){setMsg({t:'Save the seating chart before changing projects.',err:true});return}const prefix=live?'/teacher/teach-live?':location.pathname==='/teacher/xp'?'/teacher/xp?tab=seating&':'/teacher/seating?';router.push(prefix+new URLSearchParams({c:classroomId,mode:'help',p:id}))}
  const seatAction=(i:number)=>{const sid=cells[i];if(arrange){tap(i);return}if(!sid||pending||dirty)return;if(absenceMode){toggleAbsent(sid);return}if(liveExcuse){toggleExcuse(sid);return}if(live||inspect||mode==='attendance'){setStudentSeat(i);return}if(mode==='excuse'){excuseBell(sid);return}if(mode==='help'){recordHelp(sid,exempt);return}tap(i)}
  const seatStudent = studentSeat !== null ? cells[studentSeat] : null
  const seatInfo = seatStudent ? info[seatStudent] : undefined

  return (
    <div className="stack oasis-seating" data-pending-action={dirty||absenceMode||excuseIds.length>0||pending?'true':undefined}>
      <div className="oasis-modes" role="group" aria-label="Seating chart mode">{modeList.map(m=><button key={m.id} type="button" className={'oasis-mode'+(mode===m.id?' active':'')} aria-pressed={mode===m.id} disabled={pending||arrange||dirty||absenceMode} onClick={()=>{setMode(m.id);setInspect(false);setExcuseIds([]);setMsg(null)}}><Icon name={m.icon}/><strong>{m.name}</strong></button>)}</div>
      <Modal open={studentSeat!==null} onClose={()=>setStudentSeat(null)} title="Private student tools">
        {studentSeat!==null && seatStudent && <div className="stack seat-tools">
          <strong>{byId.get(seatStudent)?.real_name}</strong><span className="small muted">{byId.get(seatStudent)?.crawler_name} · {xp[seatStudent]} XP</span>
          {(mode==='xp'||inspect)&&<section className="stack"><h3>Award XP</h3><div className="row"><button className="btn primary" disabled={pending} onClick={()=>tap(studentSeat)}>Award {custom || amount} XP{reason ? ` · ${reason}` : ''}</button><span className="small muted">Change the amount in the bar above the chart.</span></div></section>}
          <section className="stack"><h3>Today’s Bell Work</h3>{sessionId ? <><p>{seatInfo?.bell ?? 'Not on today’s roster'}</p>{seatInfo?.response&&<p>{seatInfo.response}</p>}{seatInfo?.submittedAt&&<p className="small muted">Submitted {new Date(seatInfo.submittedAt).toLocaleString('en-US',{timeZone:'America/Indiana/Indianapolis'})}{seatInfo.revision&&seatInfo.revision>1?` · Revision ${seatInfo.revision}`:''}{seatInfo.revisedAt?` · Last revised ${new Date(seatInfo.revisedAt).toLocaleString('en-US',{timeZone:'America/Indiana/Indianapolis'})}`:''}</p>}{seatInfo?.deadline&&<p className="small muted">Individual deadline: {new Date(seatInfo.deadline).toLocaleString('en-US',{timeZone:'America/Indiana/Indianapolis'})}</p>}{seatInfo?.checkin&&<p>Student check-in: {seatInfo.checkin}</p>}{seatInfo?.technical&&<p>Technical issue reported</p>}</> : <p className="small muted">No Bell Work session today.</p>}</section>
          {!live&&(sessionId||nonBellDay) && seatInfo?.attendance != null && <section className="stack"><h3>Attendance (classroom record)</h3><p>Now: <strong>{seatInfo.attendance}</strong></p>
            <div className="row">{['present','absent','late arrival','unconfirmed'].map(v => <button key={v} className="btn sm" aria-pressed={seatInfo.attendance === v} disabled={pending||seatInfo.attendance === v} onClick={()=>markAttendance(seatStudent, v)}>{v === 'late arrival' ? 'Late arrival' : v[0].toUpperCase() + v.slice(1)}</button>)}</div></section>}
          {live&&sessionId&&seatInfo?.disposition==='required'&&<button className="btn sm" disabled={pending} onClick={()=>excuseBell(seatStudent)}>Excuse Bell Work</button>}
          {live&&sessionId&&<button className="btn sm" disabled={pending} onClick={()=>technical(seatStudent,!seatInfo?.technical)}>{seatInfo?.technical?'Clear technical issue':'Record technical issue'}</button>}
          {live&&sessionId&&<details><summary>Timing exception or makeup</summary><div className="stack"><p className="small muted">Use Indiana school time. The original response and attendance remain in history.</p><label>Reason<textarea value={exceptionNote} onChange={e=>setExceptionNote(e.target.value)} maxLength={500}/></label><label>Deadline (Indiana time)<input type="datetime-local" value={exceptionDeadline} onChange={e=>setExceptionDeadline(e.target.value)}/></label><label>Closing time (Indiana time)<input type="datetime-local" value={exceptionClose} onChange={e=>setExceptionClose(e.target.value)}/></label><div className="row"><button className="btn sm" disabled={pending} onClick={()=>exception(seatStudent,'timing')}>Save timing exception</button><button className="btn sm" disabled={pending} onClick={()=>exception(seatStudent,'makeup')}>Create makeup window</button></div></div></details>}
          {live&&<section><h3>Recent XP</h3>{seatInfo?.recentXp?.length?seatInfo.recentXp.map((x,i)=><p key={i}>{x.delta>0?'+':''}{x.delta} XP · {x.reason}</p>):<p>No XP activity today.</p>}</section>}
          {live&&<button className="btn sm ghost" disabled={pending} onClick={()=>clearLockout(seatStudent)}>Clear sign-in lockout</button>}
          {(mode==='help'||inspect)&&project && seatInfo?.help && <section className="stack"><h3>Project help · {project.title}</h3>
            <p>{seatInfo.help.counted} counted · {seatInfo.help.freeLeft} of {freeHelps} free left · private deduction <strong>{seatInfo.help.deduction}</strong> point{seatInfo.help.deduction === 1 ? '' : 's'}{seatInfo.help.overridden ? ' (teacher override)' : ''}</p>
            {seatInfo.help.freeLeft === 0 && <p className="small notice warn">The next counted request adds a 1-point project deduction (for you to apply in Canvas). Use “Exempt” for a teacher exception.</p>}
            <div className="row"><button className="btn sm" disabled={pending} onClick={()=>recordHelp(seatStudent, false)}>Record help</button><button className="btn sm ghost" disabled={pending} onClick={()=>recordHelp(seatStudent, true)}>Record exempt help</button>
              {seatInfo.help.lastId && <button className="btn sm danger" disabled={pending} onClick={()=>undoHelp(seatStudent, seatInfo.help!.lastId!)}>Undo last help</button>}</div></section>}
          <section className="row"><Link className="btn" href={'/teacher/student/'+seatStudent+'?c='+classroomId}>Student info &amp; keycards</Link><Link className="btn ghost" href={'/teacher/help?c='+classroomId+(project ? '&p='+project.id : '')}>Help overrides &amp; history</Link><Link className="btn ghost" href={'/teacher/bell-work?c='+classroomId}>Bell Work responses</Link></section>
          {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
        </div>}
      </Modal>
      {live&&<LiveBulk roster={roster} cells={cells} info={info} reasons={reasons} sixth={sixth}/>}
      <div className="oasis-control-panel">
        {arrange?<p><strong>Arrange seats:</strong> tap two seats to swap. Tap an unseated student to place them.</p>:mode==='xp'?<><span className="oasis-control-label">{live?'INDIVIDUAL XP':'XP PER TAP'}</span><div className="row wrap">{quick.map(n=><button key={n} className={'btn oasis-xp'+(!custom&&amount===n?' active':'')} aria-pressed={!custom&&amount===n} onClick={()=>{setAmount(n);setCustom('')}}>+{n}</button>)}<label>Custom<input aria-label="Custom amount" inputMode="numeric" placeholder={String(amount)} value={custom} onChange={e=>setCustom(e.target.value.replace(/[^\d-]/g,''))} style={{width:90}}/></label><label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="">{live?'Choose a reason':'(none)'}</option>{reasons.map(r=><option key={r}>{r}</option>)}</select></label></div></>:mode==='help'?<><div className="row wrap"><label>Project<select value={project?.id??''} disabled={pending||!projects.length} onChange={e=>changeProject(e.target.value)}>{!projects.length&&<option value="">No projects configured</option>}{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label><label className="row"><input type="checkbox" checked={exempt} disabled={pending} onChange={e=>setExempt(e.target.checked)}/> Exempt requests</label></div><p className="small muted">{project?exempt?'Tap a student to record exempt help.':'Tap a student to record help. '+freeHelps+' free requests; additional counted requests create private Canvas deductions.':'Create a project before recording help.'}</p></>:liveExcuse?<div className="oasis-absence-panel stack" aria-label="Bell Work Excused selection"><div className="row wrap"><strong>BELL WORK EXCUSED</strong><span className="spacer"/><strong>{excuseIds.length} selected</strong></div><p className="small">{sessionId?'Tap absent or excused students. Only the students you select change: nobody is marked present, attendance and accommodation notes are unchanged, and students who already submitted are protected.':'No written Bell Work session is available for this period.'}</p><div className="row wrap"><button type="button" className="btn primary" disabled={pending||!excuseIds.length} onClick={saveExcused}>{pending?'Saving…':'Excuse '+excuseIds.length+' selected'}</button><button type="button" className="btn ghost" disabled={pending||!excuseIds.length} onClick={()=>setExcuseIds([])}>Clear selection</button></div></div>:mode==='excuse'?<p className="small muted">{sessionId?'Tap an assigned student to excuse Bell Work. This does not mark the student absent or change attendance.':'No written Bell Work session is available for this period.'}</p>:<div className="stack">
          <p className="small muted">{sessionId||nonBellDay?'Classroom attendance only. Official school attendance is unchanged.':'Attendance is unavailable for this period.'}</p>
          {absenceMode?<div className="oasis-absence-panel stack"><div className="row wrap"><strong>ABSENT SELECTION LOCKED</strong><span className="spacer"/><strong>{absentIds.length} selected</strong></div><p>Tap absent students to select or deselect them. Already saved absences stay marked. Nothing is saved until you press Save absences.</p><div className="row wrap"><button type="button" className="btn primary" disabled={pending||!absentIds.length} onClick={saveAbsences}>{pending?'Saving…':'Save '+absentIds.length+' '+(absentIds.length===1?'absence':'absences')}</button><button type="button" className="btn ghost" disabled={pending} onClick={cancelAbsence}>Cancel</button></div></div>:<div className="row wrap"><button type="button" className="btn oasis-absence-start" disabled={pending||dirty||!canBatch} onClick={beginAbsence}>Select absent students</button><span className="small muted">Or tap a student for individual attendance corrections.</span></div>}
        </div>}
      </div>
      <div className="row wrap oasis-seat-head"><div><h2>{className} seating chart</h2><p className="muted small">{arrange?'Arrange seats, then save your chart.':live?'Tap a student’s seat to open private tools.':mode==='xp'?'Tap a seat to award XP.':mode==='help'?'Tap a seat to record assistance.':mode==='excuse'?'Tap a student to excuse Bell Work.':'Tap a seat to review attendance.'}</p></div><span className="spacer"/>
        <button className="btn ghost" disabled={pending||dirty||absenceMode} onClick={()=>router.refresh()}>Refresh</button><button className="btn ghost" disabled={pending||absenceMode} aria-pressed={arrange} onClick={()=>{setArrange(a=>!a);setPicked(null)}}>{arrange?'Done arranging':'Arrange seats'}</button>
        {dirty&&<><button className="btn primary" disabled={pending} onClick={save}>Save chart</button><button className="btn ghost" disabled={pending} onClick={()=>{setCells(initial);setVersion(v0);setDirty(false);setArrange(false);setPicked(null);setMsg({t:"Unsaved seat changes discarded."})}}>Cancel changes</button></>}
        <label>Labels<select value={names} onChange={e=>setNames(e.target.value as 'real'|'crawler')}><option value="real">Names</option><option value="crawler">Crawler tags</option></select></label>
        {!arrange&&!absenceMode&&<button className="btn ghost" aria-pressed={inspect} onClick={()=>setInspect(!inspect)}>{inspect?'Student tools: on':'Student tools'}</button>}
      </div>
      {msg&&<p className={`notice ${msg.err?'err':'ok'}`} role="status" aria-live="polite">{msg.t}</p>}
      {!(live&&sixth)&&<div className="cockpit-bell-filters" role="group" aria-label="Highlight Bell Work status">
        {([['all','All'],['on-time','On time'],['late-checkin','Late / check-in'],['excused','Bell Work excused'],['not-submitted','Not submitted']] as [BellFilter,string][]).map(([key,label])=><button key={key} type="button" className="btn sm" aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label} · {roster.filter(student=>matchesBellFilter(key,info[student.user_id])).length}</button>)}
      </div>}
      {/* Teach Live: the active classroom selector sits directly above the 26-seat room (nothing in between). */}
      {picker&&<div className="oasis-room-picker">{picker}</div>}
      <div className="oasis-room-scroll"><div className="oasis-room">
        {layout.seats.map(i=>{
          const sid=cells[i],s=sid?byId.get(sid):undefined,details=sid?info[sid]:undefined
          const row=Math.floor(i/layout.cols),col=i%layout.cols,visualCol=layout.cols-1-col
          const style={gridRow:layout.rows-row,gridColumn:visualCol+1+Math.floor(visualCol/2)}
          const label=s?(names==='real'?shortName(s.real_name):s.crawler_name):'Empty'
          const attendance=details?.attendance,help=details?.help,selectedAbsent=!!sid&&absentIds.includes(sid)
          const selectedExcuse=!!sid&&excuseIds.includes(sid)
          const value=live&&s&&!arrange&&selectedExcuse?'Excuse · unsaved':live&&s&&!arrange&&sixth?(mode==='help'&&help?(help.exemptAll?'Exempt':help.counted+'/'+freeHelps+' help'):Number(xp[s.user_id]??s.xp).toLocaleString()+' XP'):live&&s&&!arrange&&!selectedAbsent?[details?.bell??'no Bell Work',details?.checkin?'check-in: '+details.checkin:null,details?.technical?'technical problem':null].filter(Boolean).join(' · '):mode==='xp'?(s?Number(xp[s.user_id]??s.xp).toLocaleString()+' XP':''):mode==='help'?help?(help.exemptAll?'Exempt':help.counted+'/'+freeHelps+' used'):'No project':mode==='excuse'?(details?.bell??'Unavailable'):selectedAbsent?'Absent · unsaved':attendance?attendance[0].toUpperCase()+attendance.slice(1):'Unavailable'
          return <button key={i} type="button" style={style} className={`oasis-seat ${s?'occupied':'empty'} ${s&&filter!=='all'&&!matchesBellFilter(filter,details)?'cockpit-dimmed':''} ${flash===i?'flash':''} ${picked===i?'picked':''} ${mode==='attendance'&&attendance?'attendance-'+attendance.replace(' ','-'):''} ${selectedAbsent||selectedExcuse?'absence-selected':''} ${live&&!sixth&&details?.checkin==='need help'&&!details?.responseStatus?'needs-help':''} ${live&&!sixth&&details?.technical?'tech-issue':''}`} aria-pressed={absenceMode&&s?selectedAbsent:liveExcuse&&s?selectedExcuse:undefined} disabled={pending||(!arrange&&(!s||dirty))||(mode==='excuse'&&!arrange&&(!sessionId||!details?.disposition))||(absenceMode&&(!attendance||attendance==='absent'))} onClick={()=>seatAction(i)} aria-label={s?label+', '+value+'. '+(arrange?'Select to swap':absenceMode?'Toggle absence selection':liveExcuse?'Select to excuse Bell Work':inspect||live?'Open student tools':mode==='xp'?'Award XP':mode==='help'?'Record help':mode==='excuse'?'Excuse Bell Work':'Review attendance'):'Empty seat '+(row+1)+'-'+(col+1)}>
           <span className="oasis-seat-number">{row+1}·{col+1}</span>{s&&mode==='xp'&&!arrange&&!inspect&&<span className="oasis-seat-award">{Number(custom||amount)>0?'+':''}{custom||amount}</span>}
           <span className="oasis-seat-name">{label}</span>{s&&<span className="oasis-seat-value">{value}</span>}
           {s&&mode==='help'&&help&&!help.exemptAll&&help.deduction>0&&<span className="oasis-seat-deduction">Canvas −{help.deduction}</span>}
          </button>
        })}
        <div className="oasis-desk" aria-hidden><span>▰</span><small>TEACHER DESK</small></div>
        <div className="oasis-board">FRONT / BOARD · YOUR VIEW</div>
        <div className="oasis-door" aria-hidden><span>▯</span><small>DOOR</small></div>
      </div><p className="oasis-room-caption">Teacher view · Front of room is at the bottom · {layout.seats.length} seats · Swipe sideways on smaller screens.</p></div>
      <div className="row wrap">{mode==='xp'&&<button className="btn ghost" disabled={pending||!history.length} onClick={undo}>Undo last XP</button>}{mode==='excuse'&&!live&&<button className="btn ghost" disabled={pending||!lastExcuse} onClick={undoExcuse}>Undo last Bell Work excuse</button>}{liveExcuse&&<><button className="btn ghost" disabled={pending||!lastExcuseBatch.length} onClick={undoExcuseBatch}>Undo last excused group</button><Link className="btn ghost" href={'/teacher/bell-work?c='+classroomId+'#attendance'}>Accommodations, makeup & exceptions</Link></>}{mode==='help'&&<><button className="btn ghost" disabled={pending||!lastHelp} onClick={()=>lastHelp&&undoHelp(lastHelp.sid,lastHelp.id)}>Undo last help</button><Link className="btn ghost" href={'/teacher/help?c='+classroomId+(project?'&p='+project.id:'')}>Help overrides & history</Link></>}{mode==='attendance'&&!absenceMode&&<>{lastBatch.length>0&&<button className="btn ghost" disabled={pending} onClick={undoBatch}>Undo batch attendance</button>}<button className="btn ghost" disabled={pending||!lastAttendance} onClick={undoAttendance}>Undo last attendance</button><Link className="btn ghost" href={'/teacher/bell-work?c='+classroomId+'#attendance'}>Bell Work recap & exceptions</Link></>}</div>
      {unseated.length === 0 && <p className="muted">Not seated · 0</p>}
      {unseated.length > 0 && <section className="panel"><div className="panel-title"><h2>Not seated ({unseated.length})</h2></div>
        <div className="row">{unseated.map(s => arrange ? <button key={s.user_id} className="btn sm" onClick={() => place(s.user_id)}>{s.real_name}</button> : absenceMode ? <button key={s.user_id} className={'btn '+(absentIds.includes(s.user_id)?'oasis-absence-start':'ghost')} aria-pressed={absentIds.includes(s.user_id)} disabled={pending||!info[s.user_id]?.attendance||info[s.user_id]?.attendance==='absent'} onClick={()=>toggleAbsent(s.user_id)}>{shortName(s.real_name)}{absentIds.includes(s.user_id)?' · selected':info[s.user_id]?.attendance==='absent'?' · absent':''}</button> : <span key={s.user_id} className="chip">{s.real_name}</span>)}</div>
        {!arrange && <p className="dim">Use “Arrange seats” to seat these students.</p>}</section>}
    </div>
  )
}
