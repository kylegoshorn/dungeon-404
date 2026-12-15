'use client'
import { Modal } from '@/components/ui/dialog'
import Link from 'next/link'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { awardXpAction, undoRequestAction, saveSeatingAction, helpRecordAction, helpUndoAction } from '@/app/actions/teacher'
import { bellAction } from '@/app/actions/bell-work'

/** Private, teacher-only context for one student (never rendered on projector or student screens). */
export type SeatInfo = { bell: string | null; attendance: string | null; help: { counted: number; freeLeft: number; deduction: number; overridden: boolean; lastId: string | null } | null }

type Student = { user_id: string; real_name: string; crawler_name: string; xp: number; level: number; xp_today: number }

export function Seating({ classroomId, roster, cells: initial, version: v0, layout, quick, maxCustom, reasons, info = {}, sessionId = null, project = null, freeHelps = 3 }: {
  classroomId: string; roster: Student[]; cells: (string | null)[]; version: number; layout: { rows: number; cols: number; seats: number[] }; quick: number[]; maxCustom: number; reasons: string[]
  info?: Record<string, SeatInfo>; sessionId?: string | null; project?: { id: string; title: string } | null; freeHelps?: number
}) {
  const router = useRouter()
  const [inspect,setInspect]=useState(false)
  const [studentSeat,setStudentSeat]=useState<number|null>(null)
  const [cells, setCells] = useState(initial)
  const [version, setVersion] = useState(v0)
  const [xp, setXp] = useState<Record<string, number>>(Object.fromEntries(roster.map(r => [r.user_id, r.xp])))
  const [amount, setAmount] = useState(quick[0] ?? 1)
  const [custom, setCustom] = useState('')
  const [reason, setReason] = useState(reasons[0] ?? '')
  const [arrange, setArrange] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)
  const [flash, setFlash] = useState<number | null>(null)
  const [history, setHistory] = useState<{ requestId: string; id: string; label: string }[]>([])
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [names, setNames] = useState<'real' | 'crawler'>('real')
  const [, start] = useTransition()
  const byId = new Map(roster.map(r => [r.user_id, r]))
  const unseated = roster.filter(r => !cells.includes(r.user_id))

  const tap = (i: number) => {
    const sid = cells[i]
    if (arrange) {
      if (picked === null) { setPicked(i); return }
      const next = [...cells]; [next[picked], next[i]] = [next[i], next[picked]]; setCells(next); setPicked(null); setDirty(true); return
    }
    if (!sid) return
    const n = custom ? Math.trunc(Number(custom)) : amount
    if (!n || Math.abs(n) > maxCustom) { setMsg({ t: `Amount must be between -${maxCustom} and ${maxCustom}`, err: true }); return }
    const requestId = crypto.randomUUID() // one id per tap: a double-submit can never double-award
    setXp(x => ({ ...x, [sid]: Math.max(0, (x[sid] ?? 0) + n) }))
    setFlash(i); setTimeout(() => setFlash(f => (f === i ? null : f)), 600)
    const label = `${n > 0 ? '+' : ''}${n} → ${byId.get(sid)?.real_name}`
    start(async () => {
      const r = await awardXpAction({ studentIds: [sid], delta: n, reason, requestId })
      if (!r.ok) { setMsg({ t: r.error, err: true }); setXp(x => ({ ...x, [sid]: (x[sid] ?? 0) - n })); return }
      setXp(x => ({ ...x, [sid]: r.data[0].xp }))
      setHistory(h => [{ requestId, id: sid, label }, ...h].slice(0, 10))
      setMsg({ t: label + (r.data[0].levelsGained ? ' · LEVEL UP!' : '') })
    })
  }
  const undo = () => {
    const last = history[0]; if (!last) return
    start(async () => {
      const r = await undoRequestAction(last.requestId, [last.id])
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
    if (r.ok) { setVersion(r.data.version); setDirty(false); setArrange(false); setMsg({ t: 'Seating chart saved.' }) } else setMsg({ t: r.error, err: true })
  })

  const helpRequest = useRef<{ key: string; id: string } | null>(null)
  const markAttendance = (sid: string, value: string) => sessionId && start(async () => {
    const name = byId.get(sid)?.real_name
    const r = await bellAction('attendance', { sessionId, ids: [sid], kind: 'attendance', value, note: '' })
    setMsg(r.ok ? { t: `${name}: attendance “${value}” saved for today. Official school attendance is unchanged.` } : { t: r.error, err: true })
    if (r.ok) router.refresh()
  })
  const recordHelp = (sid: string, exempt: boolean) => project && start(async () => {
    const name = byId.get(sid)?.real_name, key = sid + ':' + exempt
    const request = helpRequest.current?.key === key ? helpRequest.current.id : crypto.randomUUID() // retry-safe: one request id per intent
    helpRequest.current = { key, id: request }
    const r = await helpRecordAction(sid, project.id, request, exempt)
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    helpRequest.current = null
    setMsg({ t: `${exempt ? 'Exempt help' : 'Project help'} recorded for ${name} on ${project.title}.` }); router.refresh()
  })
  const undoHelp = (sid: string, helpId: string) => start(async () => {
    const r = await helpUndoAction(helpId)
    setMsg(r.ok ? { t: `Last help entry undone for ${byId.get(sid)?.real_name}.` } : { t: r.error, err: true })
    if (r.ok) router.refresh()
  })
  const seatStudent = studentSeat !== null ? cells[studentSeat] : null
  const seatInfo = seatStudent ? info[seatStudent] : undefined

  return (
    <div className="stack">
      <div className="row"><button className="btn" aria-pressed={inspect} onClick={()=>setInspect(!inspect)}>{inspect?'Seat action: student tools':'Seat action: quick XP'}</button><span className="muted">Student tools: XP, Bell Work, attendance, project help and student info. Quick XP awards immediately.</span></div>
      <Modal open={studentSeat!==null} onClose={()=>setStudentSeat(null)} title="Private student tools">
        {studentSeat!==null && seatStudent && <div className="stack seat-tools">
          <strong>{byId.get(seatStudent)?.real_name}</strong><span className="small muted">{byId.get(seatStudent)?.crawler_name} · {xp[seatStudent]} XP</span>
          <section className="stack"><h3>Award XP</h3><div className="row"><button className="btn primary" onClick={()=>tap(studentSeat)}>Award {custom || amount} XP{reason ? ` · ${reason}` : ''}</button><span className="small muted">Change the amount in the bar above the chart.</span></div></section>
          <section className="stack"><h3>Today’s Bell Work</h3>{sessionId ? <p>{seatInfo?.bell ?? 'Not on today’s roster'}</p> : <p className="small muted">No Bell Work session today.</p>}</section>
          {sessionId && seatInfo?.attendance != null && <section className="stack"><h3>Attendance (classroom record)</h3><p>Now: <strong>{seatInfo.attendance}</strong></p>
            <div className="row">{['present','absent','late arrival'].map(v => <button key={v} className="btn sm" aria-pressed={seatInfo.attendance === v} disabled={seatInfo.attendance === v} onClick={()=>markAttendance(seatStudent, v)}>{v === 'late arrival' ? 'Late arrival' : v[0].toUpperCase() + v.slice(1)}</button>)}</div></section>}
          {project && seatInfo?.help && <section className="stack"><h3>Project help · {project.title}</h3>
            <p>{seatInfo.help.counted} counted · {seatInfo.help.freeLeft} of {freeHelps} free left · private deduction <strong>{seatInfo.help.deduction}</strong> point{seatInfo.help.deduction === 1 ? '' : 's'}{seatInfo.help.overridden ? ' (teacher override)' : ''}</p>
            {seatInfo.help.freeLeft === 0 && <p className="small notice warn">The next counted request adds a 1-point project deduction (for you to apply in Canvas). Use “Exempt” for a teacher exception.</p>}
            <div className="row"><button className="btn sm" onClick={()=>recordHelp(seatStudent, false)}>Record help</button><button className="btn sm ghost" onClick={()=>recordHelp(seatStudent, true)}>Record exempt help</button>
              {seatInfo.help.lastId && <button className="btn sm danger" onClick={()=>undoHelp(seatStudent, seatInfo.help!.lastId!)}>Undo last help</button>}</div></section>}
          <section className="row"><Link className="btn" href={'/teacher/student/'+seatStudent+'?c='+classroomId}>Student info &amp; keycards</Link><Link className="btn ghost" href={'/teacher/help?c='+classroomId+(project ? '&p='+project.id : '')}>Help overrides &amp; history</Link><Link className="btn ghost" href={'/teacher/bell-work?c='+classroomId}>Bell Work responses</Link></section>
          {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
        </div>}
      </Modal>
      <div className="bulkbar">
        {!arrange ? <>
          <span className="mono">TAP AMOUNT</span>
          {quick.map(n => <button key={n} className="btn sm" aria-pressed={!custom && amount === n} onClick={() => { setAmount(n); setCustom('') }}>+{n}</button>)}
          <input aria-label="Custom amount" inputMode="numeric" placeholder="Custom" value={custom} onChange={e => setCustom(e.target.value.replace(/[^\d-]/g, ''))} style={{ width: 90 }} />
          <label>Reason <select value={reason} onChange={e => setReason(e.target.value)}>{reasons.map(r => <option key={r}>{r}</option>)}<option value="">(none)</option></select></label>
          <span className="spacer" />
          <button className="btn sm danger" disabled={!history.length} onClick={undo}>Undo last tap</button>
        </> : <><strong>Arrange mode:</strong><span>Tap one seat, then another, to swap. Tap an unseated student to place them.</span><span className="spacer" /></>}
        <label>Labels <select value={names} onChange={e => setNames(e.target.value as never)}><option value="real">Names</option><option value="crawler">Crawler tags</option></select></label>
        <button className="btn sm" aria-pressed={arrange} onClick={() => { setArrange(a => !a); setPicked(null) }}>{arrange ? 'Done arranging' : 'Arrange seats'}</button>
        {dirty && <button className="btn sm primary" onClick={save}>Save chart</button>}
      </div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status" aria-live="polite">{msg.t}</p>}
      <div className="seatgrid" style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}>
        {cells.map((sid, i) => {
          const isSeat = layout.seats.includes(i); const s = sid ? byId.get(sid) : null
          if (!isSeat) return <div key={i} className="seat floor" aria-hidden />
          return (
            <button key={i} className={`seat ${s ? '' : 'empty'} ${flash === i ? 'flash' : ''} ${picked === i ? 'picked' : ''}`} onClick={() => !arrange && inspect && s ? setStudentSeat(i) : tap(i)}
              aria-label={s ? `${s.real_name}, ${xp[s.user_id]} XP. ${arrange ? 'Select to swap' : 'Award XP'}` : `Empty seat ${i + 1}`}>
              {s ? <span><span className="nm">{names === 'real' ? s.real_name.split(' ')[0] + ' ' + (s.real_name.split(' ')[1]?.[0] ?? '') + '.' : s.crawler_name}</span><br /><span className="xp">{xp[s.user_id]} XP</span></span> : <span>empty</span>}
            </button>)
        })}
        <div className="teacher-desk">FRONT OF ROOM · TEACHER DESK</div>
      </div>
      {unseated.length > 0 && <section className="panel"><div className="panel-title"><h2>Not seated ({unseated.length})</h2></div>
        <div className="row">{unseated.map(s => arrange ? <button key={s.user_id} className="btn sm" onClick={() => place(s.user_id)}>{s.real_name}</button> : <span key={s.user_id} className="chip">{s.real_name}</span>)}</div>
        {!arrange && <p className="dim">Use “Arrange seats” to seat these students.</p>}</section>}
    </div>
  )
}
