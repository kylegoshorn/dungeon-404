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
export type SeatInfo = { bell: string | null; disposition?: string | null; exceptionNote?: string; responseStatus?:string|null; response?:string|null; submittedAt?:string|null; revisedAt?:string|null; revision?:number|null; revisionStatus?:string|null; deadline?:string; closesAt?:string; recentXp?:{delta:number;reason:string}[]; checkin?:string|null; technical?:boolean; attendance: string | null; attendanceNote?: string; attendanceVersion?:string|null; help: { counted: number; freeLeft: number; deduction: number; overridden: boolean; lastId: string | null; exemptAll?: boolean } | null }

type Mode='xp'|'help'|'attendance'|'excuse'
const shortName=(name:string)=>{const parts=name.trim().split(/\s+/);return parts.length>1?parts[0]+' '+parts[parts.length-1][0]+'.':parts[0]}
const indiana=(v:string)=>new Date(v).toLocaleString('en-US',{timeZone:'America/Indiana/Indianapolis',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})
/** Bell Work words for one student. `bell` already holds the first submission's punctuality (punctuality.ts). */
const BELL_LABEL:Record<string,[string,string]>={'on time':['on-time','On time'],late:['late','Late'],'makeup submitted':['makeup','Makeup submitted'],excused:['excused','Excused'],missing:['missing','Missing'],'not required':['excused','Not required'],'not yet submitted':['waiting','Not submitted yet']}
const bellTile=(d?:SeatInfo)=>{const [key,label]=BELL_LABEL[d?.bell??'']??['none','No Bell Work'];return {key,label}}
type Student = { user_id: string; real_name: string; crawler_name: string; xp: number; level: number; xp_today: number }

export function Seating({ classroomId, roster, cells: initial, version: v0, layout, quick, maxCustom, reasons, info = {}, sessionId = null, nonBellDay=null, project = null, projects = [], freeHelps = 3, initialMode='xp', className='Classroom',live=false,focusStudent,grade='',picker=null,bellPanels=null,bellAlerts=0 }: {
  classroomId: string; roster: Student[]; cells: (string | null)[]; version: number; layout: { rows: number; cols: number; seats: number[] }; quick: number[]; maxCustom: number; reasons: string[]
  info?: Record<string, SeatInfo>; sessionId?: string | null; nonBellDay?:string|null; project?: { id: string; title: string } | null; freeHelps?: number; projects?: {id:string;title:string}[]; initialMode?:Mode; className?:string;live?:boolean;focusStudent?:string;grade?:string; picker?:ReactNode; bellPanels?:ReactNode; bellAlerts?:number
}) {
  const router = useRouter()
  const [filter,setFilter]=useState<BellFilter>('all')
  const [mode,setMode]=useState<Mode>(initialMode),[inspect,setInspect]=useState(false),[exempt,setExempt]=useState(false)
  const [lastHelp,setLastHelp]=useState<{id:string;sid:string}|null>(null)
  // Teach Live: 7th/8th get exactly Award XP, Bell Work and Project Help; 6th grade gets Award XP and Project Help.
  const sixth=grade==='6th'
  const modeList=(live?(sixth?[{id:'xp',name:'Award XP',icon:'star'},{id:'help',name:'Project Help',icon:'people'}]:[{id:'xp',name:'Award XP',icon:'star'},{id:'excuse',name:'Bell Work',icon:'check'},{id:'help',name:'Project Help',icon:'people'}]):[{id:'xp',name:'Award XP',icon:'star'},{id:'excuse',name:'Bell Work',icon:'check'},{id:'help',name:'Project Help',icon:'people'},{id:'attendance',name:'Attendance',icon:'check'}]) as {id:Mode;name:string;icon:'star'|'check'|'people'}[]
  const [excuseIds,setExcuseIds]=useState<string[]>([]),[lastExcuseBatch,setLastExcuseBatch]=useState<{studentId:string;before:{disposition:string;note:string}}[]>([])
  const liveExcuse=live&&!sixth&&mode==='excuse'&&!inspect
  const [lastExcuse,setLastExcuse]=useState<{sid:string;disposition:string;note:string}|null>(null)
  const [lastAttendance,setLastAttendance]=useState<{sid:string;status:string;note:string;version:string}|null>(null)
  const [absenceMode,setAbsenceMode]=useState(false),[absentIds,setAbsentIds]=useState<string[]>([]),[absentVersions,setAbsentVersions]=useState<Record<string,string|null>>({}),[lastBatch,setLastBatch]=useState<any[]>([])
  const [exceptionNote,setExceptionNote]=useState(''),[exceptionDeadline,setExceptionDeadline]=useState(''),[exceptionClose,setExceptionClose]=useState('')
  const actionLock=useRef(false)
  useEffect(()=>{setMode(initialMode)},[initialMode])
  // Private tools belong to a student, not a seat, so students without a seat have them too.
  const [seatStudent,setSeatStudent]=useState<string|null>(null)
  const openedFocus=useRef<string|null>(null)
  useEffect(()=>{setExceptionNote('');setExceptionDeadline('');setExceptionClose('')},[seatStudent])
  const [cells, setCells] = useState(initial)
  const [version, setVersion] = useState(v0)
  const [xp, setXp] = useState<Record<string, number>>(Object.fromEntries(roster.map(r => [r.user_id, r.xp])))
  const [amount, setAmount] = useState(quick[0] ?? 1)
  const [custom, setCustom] = useState('')
  const [reason, setReason] = useState('')
  const [arrange, setArrange] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const [history, setHistory] = useState<{ requestId: string; id: string; label: string; delta:number; revision:{xp:number;events:number;undone:number} }[]>([])
  const xpRequests=useRef(new Map<string,string>()),awarding=useRef(new Set<string>()),lastTap=useRef<{key:string;at:number}|null>(null)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [names, setNames] = useState<'real' | 'crawler'>('real')
  const [pending, start] = useTransition()
  useEffect(()=>{setXp(Object.fromEntries(roster.map(r=>[r.user_id,r.xp])))},[roster])
  useEffect(()=>{setLastHelp(null)},[project?.id])
  useEffect(()=>{setLastAttendance(null);setLastBatch([]);setLastExcuse(null);setSeatStudent(null);setAbsenceMode(false);setAbsentIds([])},[sessionId,nonBellDay])
  useEffect(()=>{if(focusStudent&&openedFocus.current!==focusStudent){if(roster.some(r=>r.user_id===focusStudent)){openedFocus.current=focusStudent;setSeatStudent(focusStudent)}}},[focusStudent,roster])
  useEffect(()=>{if(!dirty&&v0>version){setCells(initial);setVersion(v0)}},[initial,v0,dirty,version])
  const byId = new Map(roster.map(r => [r.user_id, r]))
  const unseated = roster.filter(r => !cells.includes(r.user_id))

  const swap = (i: number) => {
    if (picked === null) { setPicked(i); return }
    const next = [...cells]; [next[picked], next[i]] = [next[i], next[picked]]; setCells(next); setPicked(null); setDirty(true)
  }
  /** A second touch on the same student within this time is a double tap, not a second decision. */
  const doubleTap=(key:string)=>{const now=performance.now(),last=lastTap.current;if(last&&last.key===key&&now-last.at<700)return true;lastTap.current={key,at:now};return false}
  const award = async (sid: string) => {
    const n = custom ? Math.trunc(Number(custom)) : amount
    if (!n || Math.abs(n) > maxCustom) { setMsg({ t: `Amount must be between -${maxCustom} and ${maxCustom}`, err: true }); return }
    if (awarding.current.has(sid) || doubleTap('xp:'+sid)) return
    // One award per student at a time; an unconfirmed award keeps its request id, so a retry can never pay twice.
    const key = JSON.stringify([sid, n, reason]), requestId = xpRequests.current.get(key) ?? crypto.randomUUID()
    xpRequests.current.set(key, requestId); awarding.current.add(sid)
    setXp(x => ({ ...x, [sid]: Math.max(0, (x[sid] ?? 0) + n) }))
    setFlash(sid); setTimeout(() => setFlash(f => (f === sid ? null : f)), 600)
    const label = `${n > 0 ? '+' : ''}${n} → ${byId.get(sid)?.real_name}`
    try {
      const r = await (live ? awardLiveXpAction : awardXpAction)({ studentIds: [sid], delta: n, reason, requestId })
      if (!r.ok) { xpRequests.current.delete(key); setMsg({ t: r.error, err: true }); setXp(x => ({ ...x, [sid]: Math.max(0, (x[sid] ?? 0) - n) })); return }
      xpRequests.current.delete(key)
      setXp(x => ({ ...x, [sid]: r.data[0].xp }))
      if (!r.data[0].duplicate) setHistory(h => [{ requestId, id: sid, label, delta: n, revision: r.data[0].revision }, ...h].slice(0, 10))
      setMsg({ t: label + (r.data[0].levelsGained ? ' · LEVEL UP!' : '') })
    } catch { setXp(x => ({ ...x, [sid]: Math.max(0, (x[sid] ?? 0) - n) })); setMsg({ t: 'Could not confirm the award. Retry the same action to avoid a duplicate.', err: true }) }
    finally { awarding.current.delete(sid) }
  }
  const undo = () => {
    const last = history[0]; if (!last || awarding.current.size) return
    start(async () => {
      const r = await undoRequestAction(last.requestId, [last.id],{[last.id]:last.revision})
      if (!r.ok) { setMsg({ t: r.error, err: true }); return }
      const now = r.data.revisions[last.id]
      // The undo itself moved this student's ledger on; earlier awards to them can still be undone in turn.
      setHistory(h => h.slice(1).map(x => x.id === last.id && now ? { ...x, revision: now } : x))
      if (now) setXp(x => ({ ...x, [last.id]: now.xp }))
      setMsg({ t: `Undone: ${last.label}` }); router.refresh()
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
  const beginAbsence=()=>{setAbsentIds([]);setSeatStudent(null);setInspect(false);setMsg(null);setAbsenceMode(true)}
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
  const [bellNote,setBellNote]=useState<string|null>(null)
  useEffect(()=>setBellNote(null),[seatStudent])
  const disposition=(sid:string,value:string,note:string,done:string)=>runPrivate(async()=>{const r=await bellAction('attendance',{sessionId,ids:[sid],kind:'disposition',value,note});setMsg(r.ok?{t:done}:{t:r.error,err:true});if(r.ok){setBellNote(null);router.refresh()}})
  const requireBell=(sid:string)=>disposition(sid,'required',info[sid]?.exceptionNote??'','Bell Work is required again. Attendance unchanged.')
  const saveBellNote=(sid:string)=>disposition(sid,info[sid]!.disposition!,bellNote??'','Private note saved.')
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
  const canExcuse=(sid:string)=>!!sessionId&&info[sid]?.disposition==='required'&&!info[sid]?.responseStatus
  /** One tap on a student, seated or not. Student Tools ON always opens the private menu; OFF does the mode's own action. */
  const act=(sid:string)=>{
    if(absenceMode){toggleAbsent(sid);return}
    if(inspect||mode==='attendance'){setSeatStudent(sid);return}
    if(mode==='xp'){void award(sid);return}
    if(mode==='help'){if(!project){setMsg({t:'Create a project before recording help.',err:true});return}if(!pending&&!doubleTap('help:'+sid))recordHelp(sid,exempt);return}
    if(!live){excuseBell(sid);return}
    // Bell Work: work still owed can be excused; anything already answered or decided opens for review.
    if(canExcuse(sid))toggleExcuse(sid);else setSeatStudent(sid)
  }
  const seatAction=(i:number)=>{const sid=cells[i];if(arrange){swap(i);return}if(!sid||dirty)return;act(sid)}
  const switchMode=(next:Mode)=>{setMode(next);setInspect(false);setExcuseIds([]);setFilter('all');setMsg(null)}
  const awardLabel=(Number(custom||amount)>0?'+':'')+(custom||amount)
  /** What a tile shows. Each mode shows only its own information. */
  const tile=(sid:string)=>{
    const s=byId.get(sid)!,d=info[sid],help=d?.help
    if(absenceMode||mode==='attendance'){const a=d?.attendance;return {value:absentIds.includes(sid)?'Absent · unsaved':a?a[0].toUpperCase()+a.slice(1):'Unavailable'}}
    if(mode==='xp')return {value:Number(xp[sid]??s.xp).toLocaleString()+' XP'}
    if(mode==='help'){
      if(!project||!help)return {value:'No project'}
      if(help.exemptAll)return {big:'Exempt',value:'No limit for this student'}
      const left=freeHelps-help.counted
      return {big:String(left).replace('-','−'),low:left<=0,over:left<0,value:left>0?(left===1?'help left':'helps left'):left===0?'none left':'over the limit',spoken:left+' helps remaining',note:help.deduction>0?`Private deduction ${help.deduction}${help.overridden?' (set by you)':''}`:help.overridden?'No deduction (set by you)':''}
    }
    if(excuseIds.includes(sid))return {value:'Excuse · unsaved'}
    const b=bellTile(d)
    return {value:b.label,bell:b.key,note:[d?.checkin?'Check-in: '+d.checkin:null,d?.technical?'Technical problem':null].filter(Boolean).join(' · ')}
  }
  const tapHint=(sid:string)=>absenceMode?'Toggle absence selection':inspect||mode==='attendance'?'Open student tools':mode==='xp'?'Award '+awardLabel+' XP':mode==='help'?(exempt?'Record exempt help':'Record help'):!live?'Excuse Bell Work':canExcuse(sid)?'Select to excuse Bell Work':'Review Bell Work'
  const tileClass=(sid:string)=>{const d=info[sid],t=tile(sid);return [filter!=='all'&&!matchesBellFilter(filter,d)?'cockpit-dimmed':'',flash===sid?'flash':'',mode==='attendance'&&d?.attendance?'attendance-'+d.attendance.replace(' ','-'):'',absentIds.includes(sid)||excuseIds.includes(sid)?'absence-selected':'',mode==='excuse'&&live?'bell-'+t.bell:'',mode==='excuse'&&d?.checkin==='need help'&&!d?.responseStatus?'needs-help':'',mode==='excuse'&&d?.technical?'tech-issue':'',mode==='help'&&t.over?'help-over':'',mode==='help'&&t.low&&!t.over?'help-low':''].filter(Boolean).join(' ')}
  const tileOff=(sid:string)=>dirty||(mode!=='xp'&&pending)||(mode==='excuse'&&!inspect&&(!sessionId||!info[sid]?.disposition))||(absenceMode&&(!info[sid]?.attendance||info[sid]?.attendance==='absent'))
  const tileBody=(sid:string)=>{const s=byId.get(sid)!,t=tile(sid);return <>
    {mode==='xp'&&!inspect&&<span className="oasis-seat-award" aria-hidden>{awardLabel}</span>}
    <span className="oasis-seat-name">{names==='real'?shortName(s.real_name):s.crawler_name}</span>
    {t.big&&<span className="oasis-seat-help">{t.big}</span>}<span className="oasis-seat-value">{t.value}</span>{t.note&&<span className="oasis-seat-deduction">{t.note}</span>}</>}
  const tileLabel=(sid:string)=>{const s=byId.get(sid)!,t=tile(sid);return `${names==='real'?shortName(s.real_name):s.crawler_name}, ${t.spoken??t.value}${t.note?', '+t.note:''}. ${tapHint(sid)}`}
  const pressed=(sid:string)=>absenceMode?absentIds.includes(sid):liveExcuse?excuseIds.includes(sid):undefined
  const seatInfo = seatStudent ? info[seatStudent] : undefined

  return (
    <div className="stack oasis-seating" data-pending-action={dirty||absenceMode||excuseIds.length>0||pending?'true':undefined}>
      <div className="oasis-modes" role="group" aria-label="Seating chart mode">{modeList.map(m=><button key={m.id} type="button" className={'oasis-mode'+(mode===m.id?' active':'')} aria-pressed={mode===m.id} disabled={arrange||dirty||absenceMode} onClick={()=>switchMode(m.id)}><Icon name={m.icon}/><strong>{m.name}</strong>{m.id==='excuse'&&live&&mode!=='excuse'&&bellAlerts>0&&<span className="oasis-mode-count" aria-label={bellAlerts+' need attention'}>{bellAlerts}</span>}</button>)}</div>
      <Modal open={seatStudent!==null} onClose={()=>setSeatStudent(null)} title="Private student tools">
        {seatStudent && byId.get(seatStudent) && <div className="stack seat-tools">
          <strong>{byId.get(seatStudent)?.real_name}</strong><span className="small muted">{byId.get(seatStudent)?.crawler_name} · {xp[seatStudent]} XP</span>
          {mode==='xp'&&<section className="stack"><h3>Award XP</h3><div className="row"><button className="btn primary" onClick={()=>void award(seatStudent)}>Award {awardLabel} XP{reason ? ` · ${reason}` : ''}</button><span className="small muted">Change the amount in the bar above the chart.</span></div>
            {live&&<><h3>Recent XP</h3>{seatInfo?.recentXp?.length?seatInfo.recentXp.map((x,i)=><p key={i}>{x.delta>0?'+':''}{x.delta} XP · {x.reason}</p>):<p>No XP activity today.</p>}</>}</section>}
          {(mode==='excuse'||mode==='attendance')&&<section className="stack"><h3>Today’s Bell Work</h3>{sessionId ? <><p><strong>{seatInfo?.bell ? bellTile(seatInfo).label : 'Not on today’s roster'}</strong></p>{seatInfo?.response&&<blockquote className="seat-response">{seatInfo.response}</blockquote>}
            {seatInfo?.submittedAt&&<p className="small muted">First submitted {indiana(seatInfo.submittedAt)}{seatInfo.revision&&seatInfo.revision>1&&seatInfo.revisedAt?` · Latest answer ${indiana(seatInfo.revisedAt)} (revision ${seatInfo.revision}${seatInfo.revisionStatus==='late'?', after the cutoff':''})`:''}</p>}
            {seatInfo?.submittedAt&&seatInfo.revision&&seatInfo.revision>1?<p className="small muted">On time or late comes from the first submission. Grade the latest answer shown here.</p>:null}
            {seatInfo?.deadline&&<p className="small muted">This student’s deadline: {indiana(seatInfo.deadline)}</p>}{seatInfo?.checkin&&<p>Student check-in: {seatInfo.checkin}</p>}{seatInfo?.technical&&<p>Technical issue reported</p>}</> : <p className="small muted">No Bell Work session today.</p>}</section>}
          {!live&&(sessionId||nonBellDay) && seatInfo?.attendance != null && <section className="stack"><h3>Attendance (classroom record)</h3><p>Now: <strong>{seatInfo.attendance}</strong></p>
            <div className="row">{['present','absent','late arrival','unconfirmed'].map(v => <button key={v} className="btn sm" aria-pressed={seatInfo.attendance === v} disabled={pending||seatInfo.attendance === v} onClick={()=>markAttendance(seatStudent, v)}>{v === 'late arrival' ? 'Late arrival' : v[0].toUpperCase() + v.slice(1)}</button>)}</div></section>}
          {mode==='excuse'&&live&&sessionId&&<section className="stack"><div className="row wrap">
            {canExcuse(seatStudent)&&<button className="btn sm" disabled={pending} onClick={()=>excuseBell(seatStudent)}>Excuse Bell Work</button>}
            {seatInfo?.disposition==='excused'&&<button className="btn sm" disabled={pending} onClick={()=>requireBell(seatStudent)}>Undo excuse</button>}
            <button className="btn sm" disabled={pending} onClick={()=>technical(seatStudent,!seatInfo?.technical)}>{seatInfo?.technical?'Clear technical issue':'Record technical issue'}</button></div>
            <details><summary>Private note (optional)</summary><div className="stack"><label>Note<textarea value={bellNote??seatInfo?.exceptionNote??''} onChange={e=>setBellNote(e.target.value)} maxLength={500}/></label><div className="row"><button className="btn sm" disabled={pending||bellNote===null||!seatInfo?.disposition} onClick={()=>saveBellNote(seatStudent)}>Save note</button></div></div></details>
            <details><summary>Timing exception or makeup</summary><div className="stack"><p className="small muted">Use Indiana school time. The original response and its on-time or late record stay in history.</p><label>Reason<textarea value={exceptionNote} onChange={e=>setExceptionNote(e.target.value)} maxLength={500}/></label><label>Deadline (Indiana time)<input type="datetime-local" value={exceptionDeadline} onChange={e=>setExceptionDeadline(e.target.value)}/></label><label>Closing time (Indiana time)<input type="datetime-local" value={exceptionClose} onChange={e=>setExceptionClose(e.target.value)}/></label><div className="row"><button className="btn sm" disabled={pending} onClick={()=>exception(seatStudent,'timing')}>Save timing exception</button><button className="btn sm" disabled={pending} onClick={()=>exception(seatStudent,'makeup')}>Create makeup window</button></div></div></details></section>}
          {mode==='help'&&(project && seatInfo?.help ? <section className="stack"><h3>Project help · {project.title}</h3>
            <p>{seatInfo.help.counted} counted · {seatInfo.help.freeLeft} of {freeHelps} free left · private deduction <strong>{seatInfo.help.deduction}</strong> point{seatInfo.help.deduction === 1 ? '' : 's'}{seatInfo.help.overridden ? ' (teacher override)' : ''}</p>
            {seatInfo.help.freeLeft === 0 && !seatInfo.help.exemptAll && <p className="small notice warn">Each further counted request adds to a private deduction. Canvas is never changed for you. Use “Exempt” for a teacher exception.</p>}
            <div className="row"><button className="btn sm" disabled={pending} onClick={()=>recordHelp(seatStudent, false)}>Record help</button><button className="btn sm ghost" disabled={pending} onClick={()=>recordHelp(seatStudent, true)}>Record exempt help</button>
              {seatInfo.help.lastId && <button className="btn sm danger" disabled={pending} onClick={()=>undoHelp(seatStudent, seatInfo.help!.lastId!)}>Undo last help</button>}</div></section>:<p className="small muted">Create a project before recording help.</p>)}
          <section className="row"><Link className="btn" href={'/teacher/student/'+seatStudent+'?c='+classroomId}>Student info &amp; keycards</Link>{mode==='help'&&<Link className="btn ghost" href={'/teacher/help?c='+classroomId+(project ? '&p='+project.id : '')}>Help overrides &amp; history</Link>}{mode==='excuse'&&<Link className="btn ghost" href={'/teacher/bell-work?c='+classroomId}>Bell Work responses</Link>}
            {live&&<button className="btn sm ghost" disabled={pending} onClick={()=>clearLockout(seatStudent)}>Clear sign-in lockout</button>}</section>
          {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
        </div>}
      </Modal>
      {live&&mode==='xp'&&!arrange&&<LiveBulk roster={roster} cells={cells} info={info} reasons={reasons} sixth={sixth}/>}
      <div className="oasis-control-panel">
        {arrange?<p><strong>Arrange seats:</strong> tap two seats to swap. Tap an unseated student to place them.</p>:mode==='xp'?<><span className="oasis-control-label">{live?'INDIVIDUAL XP':'XP PER TAP'}</span><div className="row wrap">{quick.map(n=><button key={n} className={'btn oasis-xp'+(!custom&&amount===n?' active':'')} aria-pressed={!custom&&amount===n} onClick={()=>{setAmount(n);setCustom('')}}>+{n}</button>)}<label>Custom<input aria-label="Custom amount" inputMode="numeric" placeholder={String(amount)} value={custom} onChange={e=>setCustom(e.target.value.replace(/[^\d-]/g,''))} style={{width:90}}/></label><label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="">No reason (optional)</option>{reasons.map(r=><option key={r}>{r}</option>)}</select></label></div></>:mode==='help'?<><div className="row wrap"><label>Project<select value={project?.id??''} disabled={pending||!projects.length} onChange={e=>changeProject(e.target.value)}>{!projects.length&&<option value="">No projects configured</option>}{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label><label className="row"><input type="checkbox" checked={exempt} disabled={pending} onChange={e=>setExempt(e.target.checked)}/> Exempt requests</label></div><p className="small muted">{project?exempt?'Tap a student to record exempt help. It never lowers the number.':'Tap a student to record help. The number is helps left: '+freeHelps+' free, then a private deduction. Canvas is never changed for you.':'Create a project before recording help.'}</p></>:liveExcuse?<div className="oasis-absence-panel stack" aria-label="Excuse Bell Work"><div className="row wrap"><strong>EXCUSE BELL WORK</strong><span className="spacer"/><strong>{excuseIds.length} selected</strong></div><p className="small">{sessionId?'Tap students who still owe work, then excuse them. No reason is needed, and attendance does not change. Tap a student who already answered to review the answer.':'No written Bell Work session is available for this period.'}</p><div className="row wrap"><button type="button" className="btn primary" disabled={pending||!excuseIds.length} onClick={saveExcused}>{pending?'Saving…':'Excuse '+excuseIds.length+' selected'}</button><button type="button" className="btn ghost" disabled={pending||!excuseIds.length} onClick={()=>setExcuseIds([])}>Clear selection</button></div></div>:mode==='excuse'?<p className="small muted">{sessionId?'Tap an assigned student to excuse Bell Work. This does not mark the student absent or change attendance.':'No written Bell Work session is available for this period.'}</p>:<div className="stack">
          <p className="small muted">{sessionId||nonBellDay?'Classroom attendance only. Official school attendance is unchanged.':'Attendance is unavailable for this period.'}</p>
          {absenceMode?<div className="oasis-absence-panel stack"><div className="row wrap"><strong>ABSENT SELECTION LOCKED</strong><span className="spacer"/><strong>{absentIds.length} selected</strong></div><p>Tap absent students to select or deselect them. Already saved absences stay marked. Nothing is saved until you press Save absences.</p><div className="row wrap"><button type="button" className="btn primary" disabled={pending||!absentIds.length} onClick={saveAbsences}>{pending?'Saving…':'Save '+absentIds.length+' '+(absentIds.length===1?'absence':'absences')}</button><button type="button" className="btn ghost" disabled={pending} onClick={cancelAbsence}>Cancel</button></div></div>:<div className="row wrap"><button type="button" className="btn oasis-absence-start" disabled={pending||dirty||!canBatch} onClick={beginAbsence}>Select absent students</button><span className="small muted">Or tap a student for individual attendance corrections.</span></div>}
        </div>}
      </div>
      <div className="row wrap oasis-seat-head"><div><h2>{className} seating chart</h2><p className="muted small">{arrange?'Arrange seats, then save your chart.':inspect?'Student tools are on: tap a student to open their private menu.':mode==='xp'?`Tap a student to award ${awardLabel} XP.`:mode==='help'?(exempt?'Tap a student to record exempt help.':'Tap a student to record one help.'):mode==='excuse'?(live?'Tap a student to select or review.':'Tap a student to excuse Bell Work.'):'Tap a student to review attendance.'}</p></div><span className="spacer"/>
        <button className="btn ghost" disabled={pending||dirty||absenceMode} onClick={()=>router.refresh()}>Refresh</button><button className="btn ghost" disabled={pending||absenceMode} aria-pressed={arrange} onClick={()=>{setArrange(a=>!a);setPicked(null)}}>{arrange?'Done arranging':'Arrange seats'}</button>
        {dirty&&<><button className="btn primary" disabled={pending} onClick={save}>Save chart</button><button className="btn ghost" disabled={pending} onClick={()=>{setCells(initial);setVersion(v0);setDirty(false);setArrange(false);setPicked(null);setMsg({t:"Unsaved seat changes discarded."})}}>Cancel changes</button></>}
        <label>Labels<select value={names} onChange={e=>setNames(e.target.value as 'real'|'crawler')}><option value="real">Names</option><option value="crawler">Crawler tags</option></select></label>
        {!arrange&&!absenceMode&&<button className="btn ghost" aria-pressed={inspect} onClick={()=>setInspect(!inspect)}>{inspect?'Student tools: on':'Student tools: off'}</button>}
      </div>
      {msg&&<p className={`notice ${msg.err?'err':'ok'}`} role="status" aria-live="polite">{msg.t}</p>}
      {mode==='excuse'&&!sixth&&<div className="cockpit-bell-filters" role="group" aria-label="Highlight Bell Work status">
        {([['all','All'],['on-time','On time'],['late','Late'],['excused','Excused'],['not-submitted','Missing or not yet submitted'],['attention','Check-in or technical']] as [BellFilter,string][]).map(([key,label])=><button key={key} type="button" className="btn sm" aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label} · {roster.filter(student=>matchesBellFilter(key,info[student.user_id])).length}</button>)}
      </div>}
      {/* Teach Live: the active classroom selector sits directly above the 26-seat room (nothing in between). */}
      {picker&&<div className="oasis-room-picker">{picker}</div>}
      <div className="oasis-room-scroll"><div className="oasis-room">
        {layout.seats.map(i=>{
          const sid=cells[i],s=sid?byId.get(sid):undefined
          const row=Math.floor(i/layout.cols),col=i%layout.cols,visualCol=layout.cols-1-col
          const style={gridRow:layout.rows-row,gridColumn:visualCol+1+Math.floor(visualCol/2)}
          return <button key={i} type="button" style={style} className={`oasis-seat ${s?'occupied':'empty'} ${s&&!arrange?tileClass(s.user_id):''} ${picked===i?'picked':''}`} aria-pressed={s&&!arrange?pressed(s.user_id):undefined} disabled={arrange?pending:!s||tileOff(s.user_id)} onClick={()=>seatAction(i)} aria-label={s?(arrange?shortName(s.real_name)+'. Select to swap':tileLabel(s.user_id)):'Empty seat '+(row+1)+'-'+(col+1)}>
           <span className="oasis-seat-number">{row+1}·{col+1}</span>{!s?<span className="oasis-seat-name">Empty</span>:arrange?<span className="oasis-seat-name">{names==='real'?shortName(s.real_name):s.crawler_name}</span>:tileBody(s.user_id)}
          </button>
        })}
        <div className="oasis-desk" aria-hidden><span>▰</span><small>TEACHER DESK</small></div>
        <div className="oasis-board">FRONT / BOARD · YOUR VIEW</div>
        <div className="oasis-door" aria-hidden><span>▯</span><small>DOOR</small></div>
      </div><p className="oasis-room-caption">Teacher view · Front of room is at the bottom · {layout.seats.length} seats · Swipe sideways on smaller screens.</p></div>
      <div className="row wrap">{mode==='xp'&&<button className="btn ghost" disabled={pending||!history.length} onClick={undo}>{history.length?'Undo last XP ('+history[0].label+')':'Undo last XP'}</button>}{mode==='excuse'&&!live&&<button className="btn ghost" disabled={pending||!lastExcuse} onClick={undoExcuse}>Undo last Bell Work excuse</button>}{liveExcuse&&<><button className="btn ghost" disabled={pending||!lastExcuseBatch.length} onClick={undoExcuseBatch}>Undo last excused group</button><Link className="btn ghost" href={'/teacher/bell-work?c='+classroomId+'#attendance'}>Accommodations, makeup & exceptions</Link></>}{mode==='help'&&<><button className="btn ghost" disabled={pending||!lastHelp} onClick={()=>lastHelp&&undoHelp(lastHelp.sid,lastHelp.id)}>Undo last help</button><Link className="btn ghost" href={'/teacher/help?c='+classroomId+(project?'&p='+project.id:'')}>Help overrides & history</Link></>}{mode==='attendance'&&!absenceMode&&<>{lastBatch.length>0&&<button className="btn ghost" disabled={pending} onClick={undoBatch}>Undo batch attendance</button>}<button className="btn ghost" disabled={pending||!lastAttendance} onClick={undoAttendance}>Undo last attendance</button><Link className="btn ghost" href={'/teacher/bell-work?c='+classroomId+'#attendance'}>Bell Work recap & exceptions</Link></>}</div>
      {/* Seating is never required: students without a seat work exactly like seated ones, in every mode. */}
      {unseated.length > 0 && <section className="panel oasis-unseated" aria-label="Students without a seat"><div className="panel-title"><h2>Not seated ({unseated.length})</h2></div>
        <div className="oasis-unseated-grid">{unseated.map(s => arrange ? <button key={s.user_id} type="button" className="oasis-seat occupied" disabled={pending} onClick={() => place(s.user_id)}><span className="oasis-seat-name">{shortName(s.real_name)}</span><span className="oasis-seat-value">Tap to seat</span></button>
          : <button key={s.user_id} type="button" className={'oasis-seat occupied '+tileClass(s.user_id)} aria-pressed={pressed(s.user_id)} disabled={tileOff(s.user_id)} onClick={()=>act(s.user_id)} aria-label={tileLabel(s.user_id)}>{tileBody(s.user_id)}</button>)}</div>
        {!arrange && <p className="dim">Tap works the same here. Use “Arrange seats” to give these students a seat.</p>}</section>}
      {live&&mode==='excuse'&&!arrange&&bellPanels}
    </div>
  )
}
