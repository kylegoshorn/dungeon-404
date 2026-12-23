'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { previewKey } from '@/lib/cfu/projector-preview'
import { usePoll } from '@/lib/client/use-poll'
import { Countdown } from '@/app/teacher/cfu/countdown'
import { ResultBars } from '@/components/checkpoint-results'
import {ProjectorHallAvatar} from '@/components/projector-hall-avatar'
import {checkpointPhase,checkpointQuip,type CheckpointPhase} from '@/lib/hall/checkpoint-quips'

type Board = { id: string; mode: string; kind: string; question: string; choices: string[]; status: string; expiresAt: string | null; serverNow: number; responded: number; expected: number; revealed: boolean; counts: number[] | null; cards: string[]; correctChoice: number | null; classPercent: number | null; understanding: string | null; setOrder: number | null; lesson: { title: string; objective: string } | null }
type Summary = { questions: { order: number; responded: number; expected: number; percent: number | null }[]; percent: number | null; understanding: string | null } | null

function CheckpointHall({phase,seed}:{phase:CheckpointPhase;seed:string}){
 const quip=checkpointQuip(phase,seed)
 return <aside className="cfu-projector-hall" aria-label="H.A.L.L. Monitor">
  <div className="cfu-hall-avatar"><ProjectorHallAvatar mood={quip.mood}/></div>
  <div className="cfu-hall-message"><strong>H.A.L.L. MONITOR</strong><p>{quip.text}</p></div>
 </aside>
}

export function ProjectorBoards({ classroomId }: { classroomId: string }) {
  type Data={boards:Board[];summary:Summary;preview?:{question:string;lesson:string;kind:string}|null}
  const [data,setData]=useState<Data|null>(null)
  const selected=useRef<string|null>(null),request=useRef(0)
  const key=previewKey(classroomId)
  const load = useCallback(async () => {
    const id=++request.current
    let preview:string|null=null;try{preview=localStorage.getItem(key)}catch{}
    if(preview!==selected.current){selected.current=preview;setData(null)}
    const r=await fetch('/api/checkpoint?c='+encodeURIComponent(classroomId)+(preview?'&preview='+encodeURIComponent(preview):''),{cache:'no-store'}).catch(()=>null)
    if(r?.ok){const next=await r.json();if(id===request.current)setData(next)}
  }, [classroomId,key])
  useEffect(()=>{const onStorage=(e:StorageEvent)=>{if(e.key===key||e.key===null)void load()};window.addEventListener('storage',onStorage);void load();return()=>{window.removeEventListener('storage',onStorage);request.current++}},[key,load])
  usePoll(load, () => data?.boards.some(b=>b.status==='open') ? 1000 : 3000,{immediate:false})
  if (!data) return <p className="muted">Loading…</p>
  if(data.preview)return <div className="stack cfu-projector-boards"><section className="cfu-projector-question panel"><div className="cfu-projector-kicker">QUESTION PREVIEW · WAIT FOR LAUNCH</div><p className="dim">{data.preview.lesson}</p><h2>{data.preview.question}</h2><p className="cfu-projector-status">Get ready. Answer choices appear when your teacher launches the checkpoint.</p></section><CheckpointHall phase="preview" seed={data.preview.question}/></div>
  if (!data.boards.length) return <div className="stack"><p className="big">Stand by, crawlers. No checkpoint is live.</p><CheckpointHall phase="standby" seed={classroomId}/></div>
  return (
    <div className="stack cfu-projector-boards">
      {data.boards[0].lesson && <p className="dim">{data.boards[0].lesson.title} — {data.boards[0].lesson.objective}</p>}
      {data.boards.map(b => (
        <section key={b.id} className="panel cfu-projector-question">
          <div className="row">{b.setOrder ? <strong>Q{b.setOrder}</strong> : null}<span className="chip">{b.mode === 'poll' ? 'Poll' : 'Checkpoint'}</span>
            <Countdown large expiresAt={b.expiresAt} serverNow={b.serverNow} status={b.status} /><span className="chip">{b.responded}/{b.expected} answered</span>{b.status !== 'open' && <span className="chip">Closed</span>}</div>
          <h2>{b.question}</h2>
          {b.counts&&b.choices.length>0?<ResultBars large label="Class results" choices={b.choices} counts={b.counts} correct={b.revealed?b.correctChoice:null} responded={b.responded} expected={b.expected}/>:b.choices.length>0&&<div className="cfu-projector-choices">{b.choices.map((c,i)=><div key={i} className="cfu-projector-choice"><div className="row"><strong>{String.fromCharCode(65+i)}.</strong><span>{c}</span></div></div>)}</div>}
          {b.revealed && b.classPercent !== null && <p>Class: {b.classPercent}% · {b.understanding}</p>}
          {b.cards.length > 0 && <ul className="list">{b.cards.map((c, i) => <li key={i}>“{c}”</li>)}</ul>}
        </section>
      ))}
      {data.summary?.percent != null && <p className="big">Objective set: {data.summary.percent}% · {data.summary.understanding}</p>}
      <CheckpointHall phase={checkpointPhase(false,data.boards)} seed={data.boards.map(b=>b.id+':'+b.expiresAt).join('|')}/>
    </div>
  )
}
