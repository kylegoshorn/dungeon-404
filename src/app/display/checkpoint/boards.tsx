'use client'
import { useCallback, useState } from 'react'
import { usePoll } from '@/lib/client/use-poll'
import { Countdown } from '@/app/teacher/cfu/countdown'

type Board = { id: string; mode: string; kind: string; question: string; choices: string[]; status: string; expiresAt: string | null; serverNow: number; responded: number; expected: number; revealed: boolean; counts: number[] | null; cards: string[]; correctChoice: number | null; classPercent: number | null; understanding: string | null; setOrder: number | null; lesson: { title: string; objective: string } | null }
type Summary = { questions: { order: number; responded: number; expected: number; percent: number | null }[]; percent: number | null; understanding: string | null } | null

export function ProjectorBoards({ classroomId }: { classroomId: string }) {
  const [data, setData] = useState<{ boards: Board[]; summary: Summary } | null>(null)
  const load = useCallback(async () => {
    const r = await fetch(`/api/checkpoint?c=${classroomId}`, { cache: 'no-store' }).catch(() => null)
    if (r?.ok) setData(await r.json())
  }, [classroomId])
  // 3 s while a checkpoint is live, 10 s while standing by; paused if the tab is hidden.
  usePoll(load, () => data?.boards.length ? 3000 : 10000)
  if (!data) return <p className="muted">Loading…</p>
  if (!data.boards.length) return <p className="big">Stand by, crawlers. No checkpoint is live.</p>
  return (
    <div className="stack" style={{ fontSize: '1.4rem' }}>
      {data.boards[0].lesson && <p className="dim">{data.boards[0].lesson.title} — {data.boards[0].lesson.objective}</p>}
      {data.boards.map(b => (
        <section key={b.id} className="panel">
          <div className="row">{b.setOrder ? <strong>Q{b.setOrder}</strong> : null}<span className="chip">{b.mode === 'poll' ? 'Poll' : 'Checkpoint'}</span>
            <Countdown expiresAt={b.expiresAt} serverNow={b.serverNow} status={b.status} /><span className="chip">{b.responded}/{b.expected} answered</span>{b.status !== 'open' && <span className="chip">Closed</span>}</div>
          <p><strong>{b.question}</strong></p>
          {b.choices.length > 0 && <ul className="list">{b.choices.map((c, i) => <li key={i}>{c}{b.revealed && b.correctChoice === i ? ' ✔' : ''}{b.counts ? ` — ${b.counts[i]}` : ''}</li>)}</ul>}
          {b.revealed && b.classPercent !== null && <p>Class: {b.classPercent}% · {b.understanding}</p>}
          {b.cards.length > 0 && <ul className="list">{b.cards.map((c, i) => <li key={i}>“{c}”</li>)}</ul>}
        </section>
      ))}
      {data.summary?.percent != null && <p className="big">Objective set: {data.summary.percent}% · {data.summary.understanding}</p>}
    </div>
  )
}
