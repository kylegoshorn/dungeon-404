'use client'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { phaseAction } from '@/app/actions/classroom-phase'
import { PHASES, type Phase } from '@/lib/classroom/phase-labels'

export function ClassroomPhase({ classroomId, className, phase: initial }: { classroomId: string; className: string; phase: Phase }) {
  const router = useRouter(), [busy, start] = useTransition()
  const [phase, setPhase] = useState<Phase>(initial), [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  useEffect(() => setPhase(initial), [initial]) // another screen changed it: follow the server
  const go = (next: Phase) => start(async () => {
    const r = await phaseAction(classroomId, next)
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setPhase(next); setMsg({ t: `${className}: now “${r.data.label}”. The projector updates within a few seconds; Bell Work deadlines and the Mission Timer are unchanged.` }); router.refresh()
  })
  return <div className="stack">
    <div className="phase-buttons" role="group" aria-label={`Classroom phase for ${className}`}>
      {PHASES.map(([id, label]) => <button key={id} className={'btn' + (phase === id ? ' primary' : ' ghost')} aria-pressed={phase === id} disabled={busy} onClick={() => phase !== id && go(id)}>{label}</button>)}
    </div>
    {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
  </div>
}
