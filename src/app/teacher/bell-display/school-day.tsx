'use client'
// School day for a date, for every class at once: Automatic · Normal · Wednesday late start · Two-hour delay · No school.
// Previews each class's bell time and on-time deadline before anything is saved. Sessions already opened for that
// date keep their deadlines (listed, never silently changed).
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { bellAction } from '@/app/actions/bell-work'
import { DAY_KINDS, DAY_LABEL, bellPreview, closureNotice, dayKindOf, tooEarlyNotice, withDayKind, type DayKind } from '@/lib/bell-work/school-day-model'

export type DayClass = { id: string; label: string; config: unknown | null; holidays: string[]; sessions: string[] }
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Indiana/Indianapolis' })

export function SchoolDay({ classes, today }: { classes: DayClass[]; today: string }) {
  const router = useRouter()
  const [day, setDay] = useState(today)
  const withBells = classes.filter(c => c.config)
  const current = withBells.length ? dayKindOf(withBells[0].config, day) : 'automatic'
  const mixed = withBells.some(c => dayKindOf(c.config, day) !== current)
  const [kind, setKind] = useState<DayKind | ''>('')
  const chosen: DayKind = kind || current
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [pending, start] = useTransition()
  const rows = useMemo(() => classes.map(c => {
    if (!c.config) return { c, text: 'No bell times (6th grade opens with Typing.com)', ok: false }
    try {
      const p = bellPreview(withDayKind(c.config, day, chosen), day, c.holidays)
      return { c, ok: p.ok, text: p.ok ? `Bell ${time(p.bell)} · on time until ${time(p.deadline)} · late until ${time(p.closesAt)}` : p.reason }
    } catch (e) { return { c, ok: false, text: e instanceof Error ? e.message : 'Unavailable' } }
  }), [classes, day, chosen])
  const opened = classes.filter(c => c.sessions.includes(day))

  const apply = () => {
    const lines = rows.map(r => `${r.c.label}: ${r.text}`)
    const keep = opened.length ? `\n\nBell Work already prepared (${chosen === 'none' ? 'is taken back unless it has opened; it returns if you open the day again' : 'moves to these times unless it has opened'}): ${opened.map(c => c.label).join(', ')}` : ''
    if (!confirm(`Set ${day} to "${DAY_LABEL[chosen]}" for all ${withBells.length} classes with bell times?\n\n${lines.join('\n')}${keep}`)) return
    start(async () => {
      const r = await bellAction('school-day', { classroomIds: withBells.map(c => c.id), day, kind: chosen, expected: withBells.map(c=>({id:c.id,config:c.config})) })
      setMsg(r.ok ? { t: `${day}: ${DAY_LABEL[chosen]} saved for ${withBells.map(c => c.label).join(', ')}.${closureNotice((r.result ?? []) as Parameters<typeof closureNotice>[0], chosen)}${tooEarlyNotice((r.result ?? []) as { name: string; tooEarly?: number; closed?: number }[])}` } : { t: r.error, err: true })
      if (r.ok) { setKind(''); router.refresh() }
    })
  }

  return <details className="ws-help school-day"><summary>School day: <strong>{mixed ? 'differs by class' : DAY_LABEL[current].split(' (')[0]}</strong>{day === today ? ' today' : ` on ${day}`}</summary>
    <div className="stack">
      <div className="row wrap">
        <label>Date <input type="date" value={day} onChange={e => { setDay(e.target.value || today); setKind('') }} /></label>
        <label>Schedule <select value={chosen} onChange={e => setKind(e.target.value as DayKind)}>{DAY_KINDS.map(k => <option key={k} value={k}>{DAY_LABEL[k]}</option>)}</select></label>
        <button type="button" className="btn primary" disabled={pending || !withBells.length || (!kind && !mixed)} onClick={apply}>Apply to all classes</button>
      </div>
      <ul className="qd-bells">{rows.map(r => <li key={r.c.id}><strong>{r.c.label}</strong> <span className={r.ok ? '' : 'dim'}>{r.text}</span>{r.c.sessions.includes(day) && <span className="chip xs">prepared · {chosen === 'none' ? 'taken back' : 'moves'} unless opened</span>}</li>)}</ul>
      <p className="small muted">Normal days and Wednesdays need nothing: Automatic already uses the Wednesday late start on Wednesdays. Use this for a two-hour delay, no school, or a one-day exception. Each student’s on-time deadline comes from their own class period.</p>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t} {msg.t.includes("updated in another tab")&&<button type="button" className="btn ghost" onClick={()=>window.location.reload()}>Reload schedule</button>}</p>}
    </div>
  </details>
}
