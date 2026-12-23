'use client'
// The student's result panel for the class's latest Live Checkpoint. Answering happens in CheckpointOverlay, which opens
// over any page; while a question is open and unanswered this panel stays out of the way.
// Polls /api/checkpoint. Objective answers are submitted as the exact answer text (display order is irrelevant).
import { deviceNow } from '@/lib/client/school-clock'
import { useCallback, useEffect, useState, useTransition } from 'react'
import { submitCheckpointAction } from '@/app/actions/cfu'
import { Countdown } from '@/app/teacher/cfu/countdown'
import * as hall from '@/lib/client/hall'
import './live-checkpoint.css'
import { usePoll, CHECKPOINT_WAKE } from '@/lib/client/use-poll'

type Board = { id: string; mode: string; kind: string; question: string; choices: string[]; status: string; expiresAt: string | null; serverNow: number; round: number; attempt: number; responded: number; expected: number; revealed: boolean; counts: number[] | null; cards: string[]; correctChoice: number | null; classPercent: number | null; understanding: string | null; xp: number; reflectionBonusXp: number; setOrder: number | null; lesson: { title: string; objective: string } | null }
type Item = { board: Board; own: { choice: number | null; text: string | null; attempt: number; answer: string | null } | null }

export function LiveCheckpoint({standalone=false}:{standalone?:boolean}={}) {
  const [items, setItems] = useState<Item[]>([])
  const [idx, setIdx] = useState(0)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [pending, start] = useTransition()
  const load = useCallback(async () => {
    const r = await fetch('/api/checkpoint', { cache: 'no-store' }).catch(() => null)
    if (!r?.ok) return
    const body = await r.json() as { items: Item[] }
    setItems(body.items)
  }, [])
  // Active checkpoint: 4 s. None: 2-minute safety poll only; the H.A.L.L. feed wakes this panel when one opens.
  usePoll(load, () => items.length ? 5000 : 120000, { wake: CHECKPOINT_WAKE })
  // Pause H.A.L.L. while a timed question is open and still unanswered; queued announcements resume after.
  const timedOpen = items.some(it => it.board.status === 'open' && it.board.expiresAt && Date.parse(it.board.expiresAt) > deviceNow() && !(it.own && it.own.attempt === it.board.attempt))
  useEffect(() => { hall.hold('cfu-answering', timedOpen); return () => hall.hold('cfu-answering', false) }, [timedOpen])
  const result = !items.some(it => it.board.status === 'open' && !(it.own && it.own.attempt === it.board.attempt))
  if (!items.length || !result) return standalone ? <p className="empty-state">Waiting for a live checkpoint from your teacher.</p> : null
  const item = items[Math.min(idx, items.length - 1)], b = item.board
  const open = b.status === 'open'
  const answered = item.own && item.own.attempt === b.attempt
  const send = (answer: string | null, body: string | null) => start(async () => {
    const r = await submitCheckpointAction({ id: b.id, round: b.round, attempt: b.attempt, answer, text: body })
    setMsg(r.ok ? { t: 'Answer saved.' } : { t: r.error, err: true })
    if (r.ok) setText('')
    load()
  })
  return (
    <section className="panel hazard" aria-labelledby="lc-h">
      <div className="row"><h2 id="lc-h" style={{ margin: 0 }}>Live Checkpoint</h2>
        {items.length > 1 && items.map((it, i) => <button key={it.board.id} className={`btn xs ${i === idx ? '' : 'ghost'}`} onClick={() => { setIdx(i); setMsg(null) }}>Q{it.board.setOrder ?? i + 1}{it.own ? ' ✓' : ''}</button>)}
        <span className="spacer" /><Countdown large expiresAt={b.expiresAt} serverNow={b.serverNow} status={b.status} />
        {!open && <span className="chip">Closed</span>}
      </div>
      {b.lesson && <p className="dim">{b.lesson.title}</p>}
      <p style={{ fontSize: '1.15rem' }}><strong>{b.question}</strong></p>
      {b.kind === 'short' ? (
        <form className="stack" onSubmit={e => { e.preventDefault(); if (text.trim()) send(null, text) }}>
          <label className="sr" htmlFor="lc-text">Your response</label>
          <textarea id="lc-text" rows={3} maxLength={1000} value={text} disabled={!open || pending} onChange={e => setText(e.target.value)} placeholder={item.own?.text ? 'Update your response…' : 'Type your response…'} />
          <div className="row"><button className="btn primary" disabled={!open || pending || !text.trim()}>{item.own?.text ? 'Update response' : 'Submit'}</button>
            {b.reflectionBonusXp ? <span className="dim">+{b.reflectionBonusXp} XP bonus for a reflection in the first 60 seconds.</span> : null}</div>
          {item.own?.text && <p className="dim">Saved: “{item.own.text}”</p>}
        </form>
      ) : (
        <div className="lc-choices" role="group" aria-label="Answer choices">
          {b.choices.map((c, i) => {
            const mine = item.own?.answer === c
            const revealed=b.revealed&&!open&&b.correctChoice!==null
            const right = revealed&&b.correctChoice === i
            return <button key={i} className={`btn lc-choice ${right?'lc-right':revealed&&mine?'lc-wrong':mine?'lc-selected':''}`} aria-pressed={mine} disabled={!open || pending || Boolean(answered)}
              onClick={() => send(c, null)}><span>{c}</span>{right?' ✓ Correct':revealed&&mine?' ✕ Your answer':mine?' · Saved':''}{b.counts ? <span className="dim"> ({b.counts[i]})</span> : null}</button>
          })}
        </div>
      )}
      {answered && open && b.kind !== 'short' && <p className="muted">Answer saved — wait for the timer to end.</p>}
      {b.revealed && b.classPercent !== null && <p>Class result: {b.classPercent}% · {b.understanding}</p>}
      {b.cards.length > 0 && <ul className="list">{b.cards.map((c, i) => <li key={i}>{c}</li>)}</ul>}
      {msg && <p className={`notice ${msg.err ? 'err' : 'lc-neutral'}`} role="status">{msg.t}</p>}
    </section>
  )
}
