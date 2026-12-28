'use client'
// Functional teacher UI for Check for Understanding. Visual design intentionally minimal (redesign pending).
import { usePoll } from '@/lib/client/use-poll'
import { useCallback, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  launchLessonAction, launchAdhocAction, prepareCheckpointAction, controlAction, updateQuestionAction, saveNotesAction, archiveAction, addQuestionAction,
} from '@/app/actions/cfu'
import { Countdown, TimerPresets, useTimerChoice } from './countdown'
import { ResultBars } from '@/components/checkpoint-results'
import {CFU_PROJECTOR_EVENT,cfuProjectorKey,readCfuProjector,setCfuProjector,clearCfuProjector} from '@/lib/classroom/shared-projector'

type RecentLaunch={id:string;status:string}

function showProjector(storageKey:string,classroomId:string,questionId?:string){
 try{setCfuProjector(storageKey,classroomId,questionId);return true}catch{return false}
}
export function OpenProjector({storageKey}:{storageKey:string}){
 const [active,setActive]=useState(false),[error,setError]=useState('')
 useEffect(()=>{
  const read=()=>{try{setActive(Boolean(readCfuProjector(storageKey)))}catch{setActive(false)}}
  const changed=(e:StorageEvent)=>{if(e.key===cfuProjectorKey(storageKey)||e.key===null)read()}
  read();window.addEventListener('storage',changed);window.addEventListener(CFU_PROJECTOR_EVENT,read)
  return()=>{window.removeEventListener('storage',changed);window.removeEventListener(CFU_PROJECTOR_EVENT,read)}
 },[storageKey])
 return <div className="row wrap">
  {active&&<button type="button" className="btn sm primary" onClick={()=>{try{const cls=readCfuProjector(storageKey);clearCfuProjector(storageKey);setError('');if(cls)void prepareCheckpointAction({classroomId:cls,questionId:null}).catch(()=>{})}catch{setError('Browser storage is blocked.')}}}>Return to classroom display</button>}
  {error&&<span role="alert">{error}</span>}
 </div>
}
type AutoInfo={id:string|null;label:string|null;state:'in session'|'next'|'overlap'|'none';start:string|null;end:string|null}
const etTime=(iso:string|null)=>iso?new Intl.DateTimeFormat('en-US',{timeZone:'America/Indiana/Indianapolis',hour:'numeric',minute:'2-digit'}).format(new Date(iso)):''
export function CfuScopePicker({grade,grades,period,periods,tab,group,lessonId,showArchived,mode='manual',pinned=false,activeCount=0,auto,changed=false}:{grade:string;grades:string[];period:string;periods:{id:string;label:string}[];tab:string;group:string;lessonId:string;showArchived:boolean;mode?:'auto'|'manual'|'fallback';pinned?:boolean;activeCount?:number;auto?:AutoInfo;changed?:boolean}){
 const router=useRouter(),[pending,start]=useTransition()
 // Pin an automatic choice so a refresh never moves this page to another class.
 useEffect(()=>{if(mode==='auto'&&!pinned&&period){const q=new URLSearchParams(location.search);q.set('c',period);q.delete('grade');q.set('auto','1');router.replace('/teacher/cfu?'+q)}},[mode,pinned,period]) // eslint-disable-line react-hooks/exhaustive-deps
 const guard=()=>activeCount===0||confirm('A live check is open for this class. It keeps running for its students; switching only changes what you are viewing. Switch anyway?')
 const go=(g:string,c:string,keep:boolean,autoMode=false)=>{
  if(!guard())return
  const q=new URLSearchParams({tab:keep?tab:'bank',g:group})
  if(autoMode){q.set('auto','1');if(c)q.set('c',c)}else q.set(c?'c':'grade',c||g)
  if(keep&&lessonId)q.set('l',lessonId)
  if(showArchived)q.set('archived','1')
  start(()=>router.push('/teacher/cfu?'+q))
 }
 const autoText=!auto?'':auto.state==='in session'?`${auto.label} is in session (${etTime(auto.start)}–${etTime(auto.end)}).`:auto.state==='next'?`Next class: ${auto.label} at ${etTime(auto.start)}.`:auto.state==='overlap'?'Two classes overlap right now.':'No class is scheduled right now.'
 return <section className="panel cfu-scope" aria-label="Grade and class period">
  <div className="row wrap"><strong>Grade</strong>{grades.map(g=><button key={g} type="button" className={'btn sm '+(g===grade?'primary':'ghost')} aria-pressed={g===grade} disabled={pending} onClick={()=>go(g,'',false)}>{g} Grade</button>)}
   <label className="cfu-period">Class period <select value={period} disabled={pending} onChange={e=>go(grade,e.target.value,true)}>{!period&&<option value="">Choose a period</option>}{periods.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
   {mode==='auto'?<span className="class-mode auto" role="status">Automatic</span>:mode==='manual'?<><span className="class-mode manual" role="status">Manual override</span><button type="button" className="btn sm" disabled={pending} onClick={()=>go(grade,'',true,true)}>Return to automatic</button></>:<span className="class-mode manual" role="status">Not scheduled now</span>}
   {autoText&&<span className="small muted">{autoText}</span>}
   {pending&&<span role="status" className="dim">Updating…</span>}
  </div>
  {changed&&auto?.id&&<p className="notice warn" role="alert">{auto.label} is now in session.{activeCount>0?' A live check is still open for this class.':''} <button type="button" className="btn sm primary" disabled={pending} onClick={()=>go(grade,auto.id!,false,true)}>Switch to {auto.label}</button></p>}
 </section>
}
export function LessonPicker({value,options,classroomId,grade,group,showArchived,auto=false}:{value:string;options:{id:string;label:string}[];classroomId:string;grade:string;group:string;showArchived:boolean;auto?:boolean}){
 const router=useRouter(),[pending,start]=useTransition()
 return <div className="cfu-lesson-picker"><label>Lesson <select value={value} disabled={pending} onChange={e=>{
  const q=new URLSearchParams({g:group,tab:'bank',l:e.target.value});q.set(classroomId?'c':'grade',classroomId||grade);if(auto&&classroomId)q.set('auto','1');if(showArchived)q.set('archived','1');start(()=>router.push('/teacher/cfu?'+q))
 }}>{options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>{pending&&<span role="status" className="dim">Loading lesson and questions…</span>}</div>
}

type Res = { ok: boolean; error?: string }
function useAct() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const act = (fn: () => Promise<Res & { data?: unknown }>, ok: string, after?: (data: unknown) => unknown) => start(async () => {
    const r = await fn()
    setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true })
    if (r.ok && after?.(r.data)===false) setMsg({t:'Launched, but browser storage is blocked. Open the shared projector in this browser.',err:true})
    router.refresh()
  })
  const note = msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>
  return { act, pending, note, router }
}

function Thresholds({ ready, review, set }: { ready: number; review: number; set: (r: number, v: number) => void }) {
  return (
    <span className="row" style={{ gap: '.4rem' }}>
      <label>Ready ≥ <input type="number" min={2} max={100} value={ready} onChange={e => set(Number(e.target.value), review)} style={{ width: '4.5rem' }} />%</label>
      <label>Quick review ≥ <input type="number" min={1} max={99} value={review} onChange={e => set(ready, Number(e.target.value))} style={{ width: '4.5rem' }} />%</label>
    </span>
  )
}

export function LaunchSet({ storageKey,classroomId, lessonId, lessonArchived, latest }: { storageKey:string;classroomId: string; lessonId: string; lessonArchived: boolean;latest:RecentLaunch|null }) {
  const { act, pending, note } = useAct()
  const [t, setT] = useState({ ready: 80, review: 60 })
  const [launched,setLaunched]=useState<string|null>(null)
  const [expanded,setExpanded]=useState(false)
  const liveId=launched??latest?.id
  return (
    <div className="stack">
      <div className="row">
        <button className="btn primary" disabled={pending || lessonArchived || !classroomId} title={classroomId ? undefined : 'Choose a class period to launch'} onClick={() => act(() => launchLessonAction({ classroomId, lessonId, questionId: null, ...t }), 'Objective set (Q1–Q3) launched for 90 seconds.',id=>{if(typeof id==='string'){setLaunched(id);setExpanded(true)}return showProjector(storageKey,classroomId)})}>{liveId?'Launch Q1–Q3 again':'Launch Q1–Q3'} · 90s</button>
        {liveId&&<button type="button" className="btn sm ghost" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'▾ Hide set results':'▸ View set results'}</button>}
        <span className="spacer" />
        <details className="cfu-options"><summary>Set options</summary><div className="stack"><Thresholds ready={t.ready} review={t.review} set={(ready, review) => setT({ ready, review })} /><button className="btn sm ghost" disabled={pending} onClick={() => act(() => archiveAction({ kind: 'lesson', id: lessonId, archived: !lessonArchived }), lessonArchived ? 'Lesson restored.' : 'Lesson archived.')}>{lessonArchived ? 'Restore lesson' : 'Archive lesson'}</button></div></details>
      </div>
      {note}
      {expanded&&liveId&&<div className="cfu-inline-results"><LivePanel key={liveId} id={liveId} embedded/></div>}
    </div>
  )
}

export type BankRow = {
  id: string; question_order: number; kind: string; prompt: string; choices: string[]; correct_choice: number | null
  archived: boolean; variant: string; teacher_notes: Record<string, unknown>; updated_at: string
}
const NOTE_FIELDS: [string, string][] = [['use_after', 'When to use'], ['students_need_first', 'Students need first'], ['purpose', 'Purpose'], ['phase', 'Phase'], ['label', 'Label']]

export function BankQuestion({ storageKey,classroomId, lessonId, row, label, point, latest }: { storageKey:string;classroomId: string; lessonId: string; row: BankRow; label: string; point: string;latest:RecentLaunch|null }) {
  const { act, pending, note } = useAct()
  const [timer] = useTimerChoice()
  const [launched,setLaunched]=useState<string|null>(null)
  const liveId=launched??latest?.id
  const [mode, setMode] = useState<'view' | 'edit' | 'notes'>('view')
  const [expanded,setExpanded]=useState(false)
  const [previewMessage,setPreviewMessage]=useState(''),[waiting,setWaiting]=useState(false)
  // Choosing a question puts it on the projector and on every student device in the class: the prompt only, no choices.
  const choose=async()=>{
    const shown=showProjector(storageKey,classroomId,row.id)
    setPreviewMessage('Sending to student screens…')
    const r=await prepareCheckpointAction({classroomId,questionId:row.id}).catch(()=>null)
    setWaiting(Boolean(r?.ok))
    setPreviewMessage(!r?.ok?(r?.error??'Student screens could not be reached. Try again.'):'Student screens are switching to this question (allow about 15 seconds). Choices stay hidden until you launch.'+(shown?'':' Browser storage is blocked, so open the shared projector in this browser.'))
  }
  const cancelWaiting=async()=>{const r=await prepareCheckpointAction({classroomId,questionId:null}).catch(()=>null);if(r?.ok){setWaiting(false);setPreviewMessage('Waiting screens closed. Students are back on their own pages.')}else setPreviewMessage(r?.error??'Could not confirm. Try again.')}
  const [t, setT] = useState({ ready: 80, review: 60 })
  const [draft, setDraft] = useState({ kind: row.kind, prompt: row.prompt, choices: row.choices.join('\n'), correct: row.correct_choice ?? 0 })
  const [notes, setNotes] = useState<Record<string, string>>(Object.fromEntries(NOTE_FIELDS.map(([k]) => [k, String(row.teacher_notes?.[k] ?? '')])))
  const needsReview = row.teacher_notes?.needs_review === true
  const diagnostics = (row.teacher_notes?.diagnostics ?? {}) as Record<string, string>
  const choices = draft.kind === 'boolean' ? ['True', 'False'] : draft.choices.split('\n').map(s => s.trim()).filter(Boolean)
  const notePayload = () => ({ ...Object.fromEntries(Object.entries(notes).filter(([, v]) => v.trim() !== '')), ...(Object.keys(diagnostics).length ? { diagnostics } : {}), ...(row.teacher_notes?.bubble_reference !== undefined ? { bubble_reference: row.teacher_notes.bubble_reference } : {}) })
  return (
    <article className="cfu-question-card" style={{ opacity: row.archived ? .6 : 1 }}>
      <div className="row cfu-question-heading"><button type="button" className="btn sm ghost cfu-question-toggle" aria-expanded={expanded} onClick={()=>{setExpanded(!expanded);if(!expanded&&!liveId&&classroomId&&!row.archived)void choose()}}>{expanded?'▾':'▸'} {label}</button><span className="chip">{row.kind === 'multiple' ? 'Multiple choice' : row.kind === 'boolean' ? 'True / False' : 'Reflection (written)'}</span>
        {liveId&&<span className="chip cfu-data-chip">Results available</span>}{row.archived && <span className="chip warn">archived</span>}{needsReview && <span className="chip warn">teaching point needs review</span>}</div>
      {expanded&&<><p className="cfu-teaching-point"><strong>When to use:</strong> {point}</p>
      {mode === 'view' && <>
        <p className="cfu-prompt">{row.prompt}</p>
        {row.choices.length > 0 && <details className="cfu-options"><summary>Answer choices &amp; private key</summary><ol type="A">{row.choices.map((c, i) => <li key={i}>{c}{i === row.correct_choice ? ' ✔ (key — private)' : ''}{diagnostics[c] ? <span className="dim"> — {diagnostics[c]}</span> : null}</li>)}</ol></details>}
        {(row.teacher_notes?.students_need_first || row.teacher_notes?.purpose) ? <details><summary>Private teaching notes</summary>
          {NOTE_FIELDS.map(([k, l]) => row.teacher_notes?.[k] ? <p key={k}><strong>{l}:</strong> {String(row.teacher_notes[k])}</p> : null)}</details> : null}
        <div className="row">
          <button type="button" className="btn sm ghost" disabled={!classroomId||row.archived} onClick={()=>void choose()}>Show question (waiting)</button>
          {waiting&&<button type="button" className="btn sm" onClick={()=>void cancelWaiting()}>Cancel waiting screens</button>}
          <button className="btn sm primary" disabled={pending || row.archived || !classroomId} title={classroomId ? undefined : 'Choose a class period to launch'} onClick={() => act(() => launchLessonAction({ classroomId, lessonId, questionId: row.id, ...t, seconds: timer }), `${label} launched (${row.kind === 'short' ? 60 : timer} s).`,id=>{if(typeof id==='string'){setLaunched(id);setExpanded(true)}setPreviewMessage('');setWaiting(false);return showProjector(storageKey,classroomId)})}>{liveId?'Launch again':'Launch '+label} · {row.kind==='short'?60:timer}s</button>
          <span className="spacer" />
          <details className="cfu-options"><summary>Question options</summary><div className="row wrap">{row.kind !== 'short' && <Thresholds ready={t.ready} review={t.review} set={(ready, review) => setT({ ready, review })} />}
          <button className="btn xs ghost" onClick={() => setMode('edit')}>Edit</button>
          <button className="btn xs ghost" onClick={() => setMode('notes')}>Teaching point</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => addQuestionAction({ baseId: row.id, variant: 'recheck' }), 'Recheck added (copy — edit it).')}>+ Recheck</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => addQuestionAction({ baseId: row.id, variant: 'alternate' }), 'Alternate added (copy — edit it).')}>+ Alternate</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => addQuestionAction({ baseId: row.id, variant: 'primary' }), 'Extra question added.')}>+ Extra</button>
          <button className="btn xs ghost" disabled={pending} onClick={() => act(() => archiveAction({ kind: 'question', id: row.id, archived: !row.archived }), row.archived ? 'Restored.' : 'Archived.')}>{row.archived ? 'Restore' : 'Archive'}</button></div></details>
        </div>
      </>}
      {mode === 'edit' && <form className="stack" onSubmit={e => { e.preventDefault(); act(() => updateQuestionAction({ id: row.id, updatedAt: row.updated_at, question: { kind: draft.kind, prompt: draft.prompt, choices: draft.kind === 'short' ? [] : choices, correct_choice: draft.kind === 'short' ? null : Number(draft.correct) } }), 'Saved. Review the teaching point if the content changed.', () => setMode('view')) }}>
        <label>Type <select value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value })}><option value="multiple">Multiple choice</option><option value="boolean">True / False</option><option value="short">Reflection (written)</option></select></label>
        <label>Prompt <textarea required maxLength={1000} rows={3} value={draft.prompt} onChange={e => setDraft({ ...draft, prompt: e.target.value })} /></label>
        {draft.kind === 'multiple' && <label>Choices (one per line, 2–6) <textarea rows={4} value={draft.choices} onChange={e => setDraft({ ...draft, choices: e.target.value })} /></label>}
        {draft.kind !== 'short' && <label>Correct answer <select value={draft.correct} onChange={e => setDraft({ ...draft, correct: Number(e.target.value) })}>{choices.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>}
        <div className="row"><button className="btn sm primary" disabled={pending}>Save question</button><button type="button" className="btn sm ghost" onClick={() => setMode('view')}>Cancel</button></div>
      </form>}
      {mode === 'notes' && <form className="stack" onSubmit={e => { e.preventDefault(); act(() => saveNotesAction({ id: row.id, notes: { ...notePayload(), ...(needsReview ? { needs_review: true } : {}) } }), 'Teaching point saved.', () => setMode('view')) }}>
        {NOTE_FIELDS.map(([k, l]) => <label key={k}>{l} <textarea rows={k === 'purpose' ? 3 : 2} value={notes[k]} onChange={e => setNotes({ ...notes, [k]: e.target.value })} /></label>)}
        <div className="row"><button className="btn sm primary" disabled={pending}>Save teaching point</button>
          {needsReview && <button type="button" className="btn sm" disabled={pending} onClick={() => act(() => saveNotesAction({ id: row.id, notes: notePayload(), acknowledge: true }), 'Teaching point marked reviewed.', () => setMode('view'))}>Save &amp; mark reviewed</button>}
          <button type="button" className="btn sm ghost" onClick={() => setMode('view')}>Cancel</button></div>
      </form>}
      {previewMessage&&<p role="status" className="dim">{previewMessage}</p>}
      {note}
      {liveId&&mode==='view'&&<section className="cfu-inline-results" aria-label={label+' live results (private)'}>
        <div className="row"><h3>Live results · private</h3><span className="spacer"/><button type="button" className="btn sm ghost" onClick={()=>setExpanded(false)}>Collapse {label} ↑</button></div>
        <LivePanel key={liveId} id={liveId} embedded/>
      </section>}</>}
    </article>
  )
}

export function AdhocForm({ storageKey,classroomId }: { storageKey:string;classroomId: string }) {
  const { act, pending, note } = useAct()
  const [timer] = useTimerChoice()
  const [liveId,setLiveId]=useState<string|null>(null)
  const [expanded,setExpanded]=useState(false)
  const [f, setF] = useState({ mode: 'check', kind: 'multiple', question: '', choices: 'A\nB\nC\nD', correct: '0', showLive: false, ready: 80, review: 60 })
  const choices = f.kind === 'boolean' ? ['True', 'False'] : f.choices.split('\n').map(s => s.trim()).filter(Boolean)
  const scored = f.mode === 'check' && (f.kind === 'multiple' || f.kind === 'boolean')
  return (
    <div className="stack"><form className="stack" onSubmit={e => { e.preventDefault(); act(() => launchAdhocAction({ classroomId, config: { ...f, choices, correct: scored ? f.correct : null }, seconds: timer }), 'Launched.',id=>{if(typeof id==='string'){setLiveId(id);setExpanded(true)}return showProjector(storageKey,classroomId)}) }}>
      <div className="row">
        <label>Mode <select value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}><option value="check">Live Check (scored)</option><option value="poll">Live Poll (unscored)</option></select></label>
        <label>Type <select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="multiple">Multiple choice</option><option value="boolean">True / False</option><option value="short">Short response</option><option value="confidence">Confidence (10 s)</option></select></label>
        {f.mode === 'poll' && <label><input type="checkbox" checked={f.showLive} onChange={e => setF({ ...f, showLive: e.target.checked })} /> Show results live</label>}
      </div>
      <label>Question <textarea required maxLength={1000} rows={2} value={f.question} onChange={e => setF({ ...f, question: e.target.value })} /></label>
      {f.kind === 'multiple' && <label>Choices (one per line, 2–6) <textarea rows={4} value={f.choices} onChange={e => setF({ ...f, choices: e.target.value })} /></label>}
      {scored && <div className="row"><label>Correct answer <select value={f.correct} onChange={e => setF({ ...f, correct: e.target.value })}>{choices.map((c, i) => <option key={i} value={i}>{c}</option>)}</select></label>
        <Thresholds ready={f.ready} review={f.review} set={(ready, review) => setF({ ...f, ready, review })} /></div>}
      <div className="row"><button className="btn primary" disabled={pending}>Launch {f.mode === 'poll' ? 'Live Poll' : 'Live Check'}</button><span className="dim">Launching archives whatever is currently live for this class.</span></div>
      {note}
    </form>
    {liveId&&<details className="cfu-inline-results" open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}><summary>Quick check results · private</summary>{expanded&&<LivePanel key={liveId} id={liveId} embedded/>}</details>}
    </div>
  )
}

type Board = { id: string; mode: string; kind: string; question: string; choices: string[]; status: string; expiresAt: string | null; serverNow: number; round: number; attempt: number; responded: number; expected: number; revealed: boolean; counts: number[] | null; correctChoice: number | null; classPercent: number | null; understanding: string | null; reflectionBonusXp: number; setOrder: number | null; lesson: { title: string; objective: string } | null }
type View = {
  question: { id: string; round: number; status: string; kind: string; mode: string; show_live: boolean; teacher_notes_snapshot: Record<string, unknown>; objective_set_id: string | null; curriculum_order: number | null }
  board: Board; preview: Board
  roster: { name: string; studentId: string; response: { id: string; choice: number | null; response_text: string | null; correct: boolean | null; attempt: number } | null }[]
  cards: { response_id: string; body: string }[]; bonusStudentIds: string[]
  note?: { cancelled: boolean; low: boolean; here: number; answered: number } | null
  set: { ids: string[]; summary: { questions: { order: number; responded: number; expected: number; percent: number | null }[]; submitted: number; correct: number | null; percent: number | null; understanding: string | null } } | null
}

export function LivePanel({ id,embedded=false }: { id: string;embedded?:boolean }) {
  const { act, pending, note } = useAct()
  const [current, setCurrent] = useState(id)
  const [round, setRound] = useState<number | null>(null)
  const [view, setView] = useState<View | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const load = useCallback(async () => {
    const r = await fetch(`/api/checkpoint?q=${current}${round ? `&round=${round}` : ''}`, { cache: 'no-store' }).catch(()=>null)
    if(!r){setErr('Connection interrupted. Retrying…');return}
    const body = await r.json().catch(() => ({ error: 'Bad response' }))
    if (!r.ok) setErr(body.error ?? 'Unavailable'); else { setErr(null); setView(body) }
  }, [current, round])
  useEffect(() => { void load() }, [load])
  usePoll(load, () => view?.board.status==='open'?1000:3000, { immediate: false }) // paused while the tab is hidden
  if (err) return <p className="notice err">{err}</p>
  if (!view) return <p className="muted">Loading…</p>
  const q = view.question, p = view.preview, b = view.board
  const ctl = (action: string, extra: { responseId?: string; text?: string } = {}, set = false) => act(() => controlAction({ id: current, action, set, ...extra }), `Done: ${action}.`, () => load())
  const cancel = () => act(() => controlAction({ id: current, action: 'cancel' }), q.mode === 'check' ? 'Cancelled. Student screens are back on their own pages. This check does not count for achievements.' : 'Cancelled. Student screens are back on their own pages.', () => load())
  const viewingOld = round !== null && round !== q.round
  const canControl=!viewingOld&&q.status!=='archived'
  const notes = q.teacher_notes_snapshot ?? {}
  const percent=p.expected?Math.min(100,Math.round(100*p.responded/p.expected)):0
  const recommendation=(p.understanding??'').toLowerCase()
  const signal=recommendation.includes('reteach')?'reteach':recommendation.includes('review')?'review':recommendation.includes('ready')?'ready':'neutral'
  return (
    <div className="stack cfu-live">
      <div className="cfu-metrics">
        <div><span>Responses</span><strong>{p.responded}<small> / {p.expected}</small></strong><progress max={100} value={percent} aria-label="Response completion"/></div>
        <div><span>Accuracy · private</span><strong>{p.classPercent===null?'—':p.classPercent+'%'}</strong><small>Of submitted responses</small></div>
        <div className={'cfu-signal '+signal}><span>Next teaching step · private</span><strong>{p.understanding??'Waiting for results'}</strong></div>
      </div>
      {view.set && <div className="row">
        <strong>Objective set:</strong>{view.set.ids.map((sid, i) => <button key={sid} className={`btn xs ${sid === current ? '' : 'ghost'}`} onClick={() => { setCurrent(sid); setRound(null) }}>Q{i + 1}</button>)}
        <span className="spacer" />
        {canControl&&<><button className="btn sm primary" disabled={pending} onClick={()=>ctl('close',{},true)}>End all</button><button className="btn sm" disabled={pending} onClick={()=>ctl('reveal',{},true)}>Reveal all</button><details className="cfu-options"><summary>Set options</summary><div className="row wrap">{(['hide','reopen','reset','archive'] as const).map(a=><button key={a} className="btn xs ghost" disabled={pending} onClick={()=>ctl(a,{},true)}>{a[0].toUpperCase()+a.slice(1)} all</button>)}</div></details></>}
      </div>}
      {view.set && <p className="private">Set result (private): {view.set.summary.correct ?? '—'} correct of {view.set.summary.submitted} submitted{view.set.summary.percent !== null ? ` · ${view.set.summary.percent}%` : ''} {view.set.summary.understanding ?? ''}
        <span className="dim"> · {view.set.summary.questions.map(x => `Q${x.order}: ${x.responded}/${x.expected}${x.percent !== null ? ` ${x.percent}%` : ''}`).join(' · ')}</span></p>}
      {view.note?.cancelled ? <div className="notice row wrap" role="note"><span>You cancelled this check. It does not count for achievements. Answers and XP stay.</span><button className="btn sm" disabled={pending} onClick={() => act(() => controlAction({ id: current, action: 'restore' }), 'This check counts again.', () => load())}>Count it again</button></div>
        : view.note?.low ? <div className="notice warn row wrap" role="note"><span>Only {view.note.answered} of {view.note.here} students in class answered. The check still counts for achievements. Cancel it only if it was a mistake.</span><button className="btn sm" disabled={pending} onClick={cancel}>Cancel this check</button></div> : null}
      <div className="row">
        <span className="chip">{q.mode === 'poll' ? 'Live Poll' : 'Check for Understanding'}</span><span className="chip">{q.status}</span>
        <Countdown large expiresAt={b.expiresAt} serverNow={b.serverNow} status={b.status} onExpire={() => setTimeout(() => load(), 600)} />
        <span className="chip">{p.responded}/{p.expected} responded</span>
        {q.round > 1 && <label>Round <select value={round ?? q.round} onChange={e => setRound(Number(e.target.value))}>{Array.from({ length: q.round }, (_, i) => i + 1).map(r => <option key={r} value={r}>{r}{r === q.round ? ' (current)' : ''}</option>)}</select></label>}
        <span className="dim">{q.status==='archived'?'Archived session · not on projector':'Projector: '+(b.revealed?'results shown':b.counts?'live results shown':'results hidden')}</span>
      </div>
      {(!embedded||view.set)&&<>{p.lesson && <p className="dim">{p.lesson.title} — {p.lesson.objective}</p>}
      <p className="cfu-prompt">{p.question}</p></>}
      {Boolean(notes.use_after || notes.purpose) && <details className="private"><summary>Private teaching point</summary>
        {notes.use_after ? <p><strong>When to use:</strong> {String(notes.use_after)}</p> : null}
        {notes.students_need_first ? <p><strong>Students need first:</strong> {String(notes.students_need_first)}</p> : null}
        {notes.purpose ? <p><strong>Purpose:</strong> {String(notes.purpose)}</p> : null}</details>}
      {p.counts && p.choices.length > 0 && <ResultBars label="Private response distribution" choices={p.choices} counts={p.counts} correct={p.correctChoice} responded={p.responded} expected={p.expected}/>}
      {canControl && <div className="row">
        <button className="btn sm primary" disabled={pending || q.status !== 'open'} onClick={() => ctl('close')}>End responses</button>
        <button className="btn sm" disabled={pending || (q.mode === 'check' && q.status === 'open')} onClick={() => ctl('reveal')}>Reveal results</button>
        {q.status === 'open' && <button className="btn sm" disabled={pending} onClick={() => ctl('reveal_now', {}, !!view.set)}>Reveal now (ends responses)</button>}
        {q.status === 'open' && <button className="btn sm" disabled={pending} onClick={cancel}>Cancel question</button>}
        <details className="cfu-options"><summary>More controls</summary><div className="row wrap"><button className="btn sm ghost" disabled={pending} onClick={() => ctl('hide')}>Hide results</button>
        <button className="btn sm ghost" disabled={pending || q.status !== 'closed'} onClick={() => ctl('reopen')}>Reopen (same round)</button>
        <button className="btn sm ghost" disabled={pending} onClick={() => ctl('reset')}>Reset (new round)</button>
        <button className="btn sm ghost" disabled={pending} onClick={() => ctl('archive')}>Archive</button>
        {q.kind === 'short' && <button className="btn sm ghost" disabled={pending} onClick={() => ctl('clear_cards')}>Clear board</button>}</div></details>
      </div>}
      {view.cards.length > 0 && <div><strong>Approved board cards (anonymous):</strong><ul className="list">{view.cards.map(c => <li key={c.response_id}>{c.body} {canControl && <button className="btn xs ghost" disabled={pending} onClick={() => ctl('remove', { responseId: c.response_id })}>Remove</button>}</li>)}</ul></div>}
      <details className="cfu-roster" open={q.kind==='short'?true:undefined}><summary>Individual responses · private ({p.responded}/{p.expected})</summary><div className="table-wrap"><table>
        <thead><tr><th>Student (private)</th><th>Response</th><th>Result</th>{q.kind === 'short' && <th>Moderate</th>}</tr></thead>
        <tbody>{view.roster.map(r => {
          const resp = r.response
          const answer = resp ? (resp.choice !== null ? p.choices[resp.choice] : resp.response_text) : null
          return (
            <tr key={r.studentId}>
              <td>{r.name}{view.bonusStudentIds.includes(r.studentId) ? <span className="chip">+XP bonus</span> : null}</td>
              <td>{answer ?? <span className="dim">—</span>}{resp && resp.attempt > 1 ? <span className="dim"> (attempt {resp.attempt})</span> : null}</td>
              <td>{resp?.correct === true ? '✔' : resp?.correct === false ? '✘' : ''}</td>
              {q.kind === 'short' && <td>{resp?.response_text && canControl ? <span className="row" style={{ gap: '.3rem' }}>
                <input aria-label={`Board text for ${r.name}`} value={drafts[resp.id] ?? resp.response_text} maxLength={500} onChange={e => setDrafts({ ...drafts, [resp.id]: e.target.value })} />
                <button className="btn xs" disabled={pending} onClick={() => ctl('approve', { responseId: resp.id, text: drafts[resp.id] ?? resp.response_text! })}>{view.cards.some(c => c.response_id === resp.id) ? 'Update' : 'Approve'}</button>
              </span> : null}</td>}
            </tr>)
        })}</tbody>
      </table></div></details>
      {note}
    </div>
  )
}
