'use client'
// Edit any curriculum day of the grade. Three clearly separate actions:
//   Save for today only      → only the chosen class periods' display today (curriculum unchanged)
//   Save Lesson Permanently   → the reusable curriculum lesson (versioned; kept on future workbook imports)
//   Publish to students       → each chosen period's display + its own Bell Work session (bell times shown first)
import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { gradeLessonAction } from '@/app/actions/grade-display'
import type { LessonFields } from '@/lib/curriculum/lesson-edit-model'

export type EditorPeriod = { id: string; label: string; version: number; plannedLabel: string | null; inSync: boolean; sessionToday: boolean; publishedHere: boolean
  bell: { ok: true; opensAt: string; bell: string; deadline: string; closesAt: string; type: string } | { ok: false; reason: string } | null }
type Props = { grade: string; itemId: string; version: number; dayLabel: string; fields: LessonFields; edited: string[]; periods: EditorPeriod[]; projector: string; written: boolean }

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Indiana/Indianapolis' })
const TYPE: Record<string, string> = { standard: 'normal schedule', wednesday: 'Wednesday schedule', delay: 'two-hour delay' }
const EDIT_LABEL: Record<string, string> = { title: 'Title', objective: 'Objective', bellWork: 'Bell Work', openingRoutine: 'Opening / Typing.com', agenda: 'Today’s Plan', successCriteria: 'Success Looks Like', standards: 'Standards', turnIn: 'Turn In', location: 'Location', teacherNotes: 'Private notes' }

export function LessonEditor(p: Props) {
  const router = useRouter()
  const [f, setF] = useState<LessonFields>(p.fields)
  const [announcements, setAnnouncements] = useState('')
  const [chosen, setChosen] = useState<Set<string>>(() => { const s = p.periods.filter(x => x.inSync); return new Set((s.length ? s : p.periods).map(x => x.id)) })
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [pending, start] = useTransition()
  const dirty = JSON.stringify(f) !== JSON.stringify(p.fields)
  const targets = p.periods.filter(x => chosen.has(x.id))
  const off = targets.filter(x => !x.inSync)
  const set = (k: keyof LessonFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }))
  const sixth = p.grade === '6th'
  const warnSync = off.length ? `\n\nNot on this day in their pacing plans: ${off.map(x => `${x.label} (${x.plannedLabel ?? 'nothing planned today'})`).join(', ')}. Their plans are not changed.` : ''

  const run = (action: 'permanent' | 'today' | 'publish') => {
    if (!f.title.trim()) { setMsg({ t: 'Enter a lesson title.', err: true }); return }
    if (action !== 'permanent' && !targets.length) { setMsg({ t: 'Choose at least one class period.', err: true }); return }
    if (action === 'permanent' && !confirm(`Save “${f.title}” permanently?\n\nEvery future use of ${p.dayLabel} shows these changes, and future workbook imports keep them (any conflict is shown for you to decide). Displays already published, opened Bell Work, responses and grades are not changed.`)) return
    if (action === 'today' && !confirm(`Show this version on the display for ${targets.map(x => x.label).join(', ')} today only?\n\nThe saved curriculum lesson is not changed. No Bell Work is opened.${warnSync}`)) return
    if (action === 'publish') {
      if (dirty) { setMsg({ t: 'Save your changes first (for today only or permanently), then publish.', err: true }); return }
      const lines = targets.map(x => x.sessionToday ? `${x.label}: Bell Work already open today, skipped (no duplicate)` : sixth || !p.written ? `${x.label}: display only (${sixth ? 'Typing.com' : 'no written Bell Work'})` : x.bell?.ok ? `${x.label}: opens ${time(x.bell.opensAt)}, on time until ${time(x.bell.deadline)}, late until ${time(x.bell.closesAt)} (${TYPE[x.bell.type] ?? x.bell.type})` : `${x.label}: ${x.bell?.reason ?? 'no bell times'}`)
      if (!confirm(`Publish ${p.dayLabel} to student devices?\n\n${lines.join('\n')}${warnSync}\n\nEach period gets its own session. Nothing is marked complete and no XP or rewards are given.`)) return
    }
    start(async () => {
      const payload = action === 'permanent' ? { itemId: p.itemId, version: p.version, fields: f }
        : action === 'today' ? { itemId: p.itemId, targets: targets.map(x => ({ classroomId: x.id, version: x.version })), fields: { ...f, announcements } }
        : { itemId: p.itemId, classIds: targets.map(x => x.id) }
      const r = await gradeLessonAction(action, payload)
      if (!r.ok) { setMsg({ t: r.error, err: true }); return }
      if (action === 'permanent') setMsg({ t: r.result.changed.length ? `Saved permanently (version ${r.result.version}).` : 'No changes to save.' })
      else if (action === 'today') setMsg({ t: `Saved for today only: ${r.result.map((x: any) => x.name).join(', ')}. The curriculum lesson is unchanged.` })
      else setMsg({ t: r.result.map((x: any) => `${x.name}: ${x.status === 'skipped' ? 'skipped. ' + x.reason : x.sessionId ? `published, Bell Work on time until ${time(x.deadline)}` : 'published (display only)'}`).join(' · ') })
      router.refresh()
    })
  }

  return <section className="panel stack qd le" aria-label="Edit lesson">
    {p.edited.length > 0 && <p className="small le-edited">✎ Your permanent edits: {p.edited.map(e => EDIT_LABEL[e] ?? e).join(', ')}. Future workbook imports keep them.</p>}
    <form className="stack qd-form" onSubmit={e => { e.preventDefault(); run('permanent') }}>
      <label>Lesson title<input value={f.title} onChange={set('title')} required maxLength={300} /></label>
      <label>Learning objective<textarea rows={2} value={f.objective} onChange={set('objective')} /></label>
      <div className="le-five">
        <label><span className="le-n">1</span> {sixth ? 'Typing.com' : 'Bell Work'}<textarea rows={3} value={f.opening} onChange={set('opening')} /></label>
        <label><span className="le-n">2</span> Today’s Plan<textarea rows={4} value={f.agenda} onChange={set('agenda')} /></label>
        <label><span className="le-n">3</span> Success Looks Like <span className="dim">(one per line)</span><textarea rows={3} value={f.successCriteria} onChange={set('successCriteria')} /></label>
        <label><span className="le-n">4</span> Standards<textarea rows={3} value={f.standards} onChange={set('standards')} /></label>
        <label><span className="le-n">5</span> Turn In <span className="dim">(starts from Assessment / Assignment)</span><textarea rows={2} value={f.turnIn} onChange={set('turnIn')} /></label>
      </div>
      <div className="row wrap le-small">
        <label>Location <span className="dim">(blank = your room)</span><input value={f.location} onChange={set('location')} maxLength={120} /></label>
        <label>Announcement <span className="dim">(today only)</span><input value={announcements} onChange={e => setAnnouncements(e.target.value)} maxLength={600} /></label>
      </div>
      <label>Private teacher notes <span className="dim">(never shown to students)</span><textarea rows={2} value={f.teacherNotes} onChange={set('teacherNotes')} /></label>
      <fieldset className="qd-targets"><legend>Class periods</legend>
        {p.periods.map(x => <label key={x.id} className="le-period"><input type="checkbox" checked={chosen.has(x.id)} onChange={() => setChosen(s => { const n = new Set(s); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return n })} /> {x.label}
          <span className={'small ' + (x.inSync ? 'muted' : 'le-off')}>{x.inSync ? ' · on this day' : ` · plan today: ${x.plannedLabel ?? 'nothing planned'}`}{x.sessionToday ? ' · Bell Work open today' : ''}{x.publishedHere ? ' · published today' : ''}</span></label>)}
      </fieldset>
      <div className="row wrap qd-actions">
        <button type="button" className="btn" disabled={pending} onClick={() => run('today')}>Save for today only</button>
        <button className="btn primary" disabled={pending || !dirty}>Save Lesson Permanently</button>
        <Link className="btn ghost" href={p.projector} target="_blank">Show on projector ↗</Link>
      </div>
      <p className="small muted"><strong>Save for today only</strong> changes the chosen periods’ display today. <strong>Save Lesson Permanently</strong> changes the curriculum lesson for every future use. Neither opens Bell Work.</p>
    </form>
    {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status" aria-live="polite">{msg.t}</p>}
    <section className="qd-bell stack le-publish" aria-label="Publish to students">
      <h3>Publish to students</h3>
      <ul className="qd-bells">{targets.map(x => <li key={x.id}><strong>{x.label}</strong>{' '}
        {x.sessionToday ? <span>Bell Work already open today (left as is)</span> : sixth || !p.written ? <span className="dim">display only · {sixth ? 'Typing.com' : 'no written Bell Work'}</span> : x.bell?.ok ? <span>bell {time(x.bell.bell)} · on time until <strong>{time(x.bell.deadline)}</strong> · late until {time(x.bell.closesAt)} <span className="dim">({TYPE[x.bell.type] ?? x.bell.type})</span></span> : <span className="dim">{x.bell?.reason ?? 'no bell times'}</span>}</li>)}</ul>
      <div className="row"><button type="button" className="btn primary" disabled={pending || !targets.length} onClick={() => run('publish')}>Publish {p.dayLabel} to students</button></div>
      <p className="small muted">Puts this day on each chosen period’s display and opens that period’s own Bell Work (opens 15 minutes before the bell; on time until 3 minutes after; late until class ends). Periods with Bell Work already open are skipped. Lessons are never marked complete here.</p>
    </section>
  </section>
}
