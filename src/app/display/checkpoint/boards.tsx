'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { previewKey } from '@/lib/cfu/projector-preview'
import { usePoll } from '@/lib/client/use-poll'
import { Countdown } from '@/app/teacher/cfu/countdown'

type Board = { id: string; mode: string; kind: string; question: string; choices: string[]; status: string; expiresAt: string | null; serverNow: number; responded: number; expected: number; revealed: boolean; counts: number[] | null; cards: string[]; correctChoice: number | null; classPercent: number | null; understanding: string | null; setOrder: number | null; lesson: { title: string; objective: string } | null }
type Summary = { questions: { order: number; responded: number; expected: number; percent: number | null }[]; percent: number | null; understanding: string | null } | null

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
  if(data.preview)return <section className="cfu-projector-question panel"><div className="cfu-projector-kicker">QUESTION PREVIEW · WAIT FOR LAUNCH</div><p className="dim">{data.preview.lesson}</p><h2>{data.preview.question}</h2><p className="cfu-projector-status">Get ready. Answer choices appear when your teacher launches the checkpoint.</p></section>
  if (!data.boards.length) return <p className="big">Stand by, crawlers. No checkpoint is live.</p>
  return (
    <div className="stack cfu-projector-boards">
      {data.boards[0].lesson && <p className="dim">{data.boards[0].lesson.title} — {data.boards[0].lesson.objective}</p>}
      {data.boards.map(b => (
        <section key={b.id} className="panel cfu-projector-question">
          <div className="row">{b.setOrder ? <strong>Q{b.setOrder}</strong> : null}<span className="chip">{b.mode === 'poll' ? 'Poll' : 'Checkpoint'}</span>
            <Countdown expiresAt={b.expiresAt} serverNow={b.serverNow} status={b.status} /><span className="chip">{b.responded}/{b.expected} answered</span>{b.status !== 'open' && <span className="chip">Closed</span>}</div>
          <h2>{b.question}</h2>
          {b.choices.length>0&&<div className="cfu-projector-choices">{b.choices.map((c,i)=><div key={i} className={'cfu-projector-choice'+(b.revealed&&b.correctChoice===i?' correct':'')}><div className="row"><strong>{String.fromCharCode(65+i)}.</strong><span>{c}{b.revealed&&b.correctChoice===i?' ✓':''}</span>{b.counts&&<strong>{b.counts[i]}</strong>}</div>{b.counts&&<progress max={Math.max(1,b.responded)} value={b.counts[i]} aria-label={c}/>}</div>)}</div>}
          {b.revealed && b.classPercent !== null && <p>Class: {b.classPercent}% · {b.understanding}</p>}
          {b.cards.length > 0 && <ul className="list">{b.cards.map((c, i) => <li key={i}>“{c}”</li>)}</ul>}
        </section>
      ))}
      {data.summary?.percent != null && <p className="big">Objective set: {data.summary.percent}% · {data.summary.understanding}</p>}
    </div>
  )
}
