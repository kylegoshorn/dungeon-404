'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { helpRecordAction, helpUndoAction } from '@/app/actions/teacher'

type Crawler = { id: string; name: string; counted: number; deduction: number; freeLeft: number; exemptAll: boolean }
type Props = {
  classroomId: string; projectId: string; projects: { id: string; title: string }[]
  roster: Crawler[]; cells: (string | null)[]; layout: { cols: number; seats: number[] }
}

export function HelpSeats({ classroomId, projectId, projects, roster, cells, layout }: Props) {
  const router = useRouter()
  const [exempt, setExempt] = useState(false)
  const [last, setLast] = useState<{ id: string; name: string } | null>(null)
  const [message, setMessage] = useState('')
  const [pending, start] = useTransition()
  const lock = useRef(false)
  const retry = useRef<{ key: string; request: string } | null>(null)
  const byId = new Map(roster.map(student => [student.id, student]))
  const unseated = roster.filter(student => !cells.includes(student.id))

  function submit(work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    start(async () => {
      try { await work() }
      catch { setMessage('Could not confirm the save. Retry the same action.'); router.refresh() }
      finally { lock.current = false }
    })
  }

  function record(student: Crawler) {
    submit(async () => {
      const key = student.id + ':' + exempt
      const request = retry.current?.key === key ? retry.current.request : crypto.randomUUID()
      retry.current = { key, request }
      const result = await helpRecordAction(student.id, projectId, request, exempt)
      if (!result.ok) { setMessage(result.error); return }
      retry.current = null
      setLast({ id: result.data.id, name: student.name })
      setMessage(`${exempt ? 'Exempt assistance' : 'Assistance'} saved for ${student.name}.`)
      router.refresh()
    })
  }

  function undo() {
    if (!last) return
    submit(async () => {
      const result = await helpUndoAction(last.id)
      if (!result.ok) { setMessage(result.error); return }
      setLast(null)
      setMessage('Assistance entry undone for ' + last.name + '.')
      router.refresh()
    })
  }

  return <section className="stack" aria-label="Private project assistance">
    <div className="bulkbar">
      <label>Project <select value={projectId} disabled={pending} onChange={event =>
        router.push((location.pathname === '/teacher/xp' ? '/teacher/xp?tab=seating&' : '/teacher/seating?') + new URLSearchParams({ c: classroomId, mode: 'help', p: event.target.value }))}>
        {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
      </select></label>
      <label><input type="checkbox" checked={exempt} disabled={pending} onChange={event => setExempt(event.target.checked)} /> Exempt requests</label>
      <button className="btn sm" disabled={pending || !last} onClick={undo}>Undo last help</button>
      <Link className="btn sm ghost" href={{ pathname: '/teacher/help', query: { c: classroomId, p: projectId } }}>Overrides &amp; history</Link>
    </div>
    <p className="dim">{exempt ? 'Tap a seat to record an exempt request.' : 'Tap a seat to record project help.'} Deductions are private suggestions for Canvas.</p>
    <p role="status" aria-live="polite">{message}</p>
    <div className="seatgrid" style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}>
      {cells.map((id, index) => {
        const student = id ? byId.get(id) : undefined
        if (!layout.seats.includes(index)) return <div key={index} className="seat floor" aria-hidden />
        if (!student) return <div key={index} className="seat empty">Empty</div>
        return <button key={index} className="seat" disabled={pending} onClick={() => record(student)}>
          <span><strong>{student.name}</strong><br />{student.counted} counted · {student.freeLeft} free<br />
            {student.exemptAll ? 'Exempt' : `Canvas −${student.deduction}`}</span>
        </button>
      })}
      <div className="teacher-desk">FRONT OF ROOM · TEACHER DESK</div>
    </div>
    {unseated.length > 0 && <div className="row"><strong>Unseated</strong>
      {unseated.map(student => <button key={student.id} className="btn sm" disabled={pending} onClick={() => record(student)}>{student.name}</button>)}
    </div>}
  </section>
}
