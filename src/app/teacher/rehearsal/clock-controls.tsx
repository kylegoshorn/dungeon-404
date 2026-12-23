'use client'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { rehearsalClockAction } from '@/app/actions/rehearsal'
import { setRehearsalNow, deviceNow } from '@/lib/client/school-clock'
import type { ClockCommand, ClockMoment } from '@/lib/rehearsal/clock'

const TZ = 'America/Indiana/Indianapolis'
/** Local sandbox only: the page renders this only when the sandbox's clock control exists, and the server checks again. */
export function ClockControls({ state, date, classes, selected, moments }: { state: { now: number; paused: boolean; epoch: number }; date: string; classes: { id: string; name: string }[]; selected: string; moments: [string, string][] }) {
  const router = useRouter(), [busy, start] = useTransition()
  const [day, setDay] = useState(date), [cls, setCls] = useState(selected), [time, setTime] = useState(''), [msg, setMsg] = useState(''), [now, setNow] = useState(state.now), [last, setLast] = useState('')
  useEffect(() => { setRehearsalNow(state); const show = () => setNow(deviceNow()); show(); const t = setInterval(show, 1000); return () => clearInterval(t) }, [state.now, state.paused, state.epoch])
  useEffect(() => setDay(date), [date])
  const send = (cmd: ClockCommand, label: string) => start(async () => {
    setMsg(''); setLast(label)
    const r = await rehearsalClockAction(cmd)
    if (!r.ok) { setMsg(r.error); return }
    router.refresh()
  })
  return <section id="clock" className="card stack rehearsal-clock" aria-label="Rehearsal clock" aria-busy={busy}>
    <div className="rc-now"><div><div className="kicker">Rehearsal clock · fictional students only</div>
      <p className="rc-time" suppressHydrationWarning>{new Date(now).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' })}{state.paused && <span className="chip">Paused</span>}</p>
      <p suppressHydrationWarning>{new Date(now).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p></div>
      <button className={'btn' + (state.paused ? ' primary' : '')} disabled={busy} onClick={() => send({ op: state.paused ? 'resume' : 'pause' }, state.paused ? 'resume' : 'pause')}>{state.paused ? 'Resume clock' : 'Pause clock'}</button></div>
    <div className="row wrap rehearsal-form"><label>Simulated date<input type="date" value={day} min="2026-01-01" max="2028-12-31" onChange={e => setDay(e.target.value)} /></label>
      <label>Class<select value={cls} onChange={e => setCls(e.target.value)}>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
    <div className="rc-group" role="group" aria-label="Jump to a moment"><h2>Jump to</h2><div className="rc-buttons">{moments.map(([id, label]) => <button key={id} className="btn" disabled={busy} onClick={() => send({ op: 'moment', classroomId: cls, date: day, moment: id as ClockMoment }, id)}>{busy && last === id ? 'Moving…' : label}</button>)}</div></div>
    <div className="rc-group" role="group" aria-label="Move forward"><h2>Move forward</h2><div className="rc-buttons">{[1, 5, 15, 60].map(m => <button key={m} className="btn" disabled={busy} onClick={() => send({ op: 'advance', minutes: m }, 'm' + m)}>{m === 60 ? '1 hour' : `${m} min`}</button>)}
      <label className="rc-exact">Exact time<input type="time" value={time} onChange={e => setTime(e.target.value)} /></label><button className="btn" disabled={busy || !time} onClick={() => send({ op: 'time', date: day, time }, 'time')}>Set time</button></div></div>
    {msg && <p className="notice warn" role="alert">{msg}</p>}
    <p className="small muted">Moving the clock changes nothing else: answers, on-time or late records and XP stay as they are. Open iPads and the projector follow within a few seconds.</p>
  </section>
}
