'use client'
import { useState } from 'react'
import type { TeacherView } from '@/lib/achievements/view'
import type { TypingStatus, TypingWeek } from '@/lib/achievements/typing'
import { shortDay } from '@/lib/achievements/rules'
import { confirmTypingAction } from '@/app/actions/achievements'
import type { Act } from './desk'

const LABEL: Record<TypingStatus, string> = { complete: 'Finished', missed: 'Not finished', excused: 'Excused' }, NEXT: Record<TypingStatus, TypingStatus> = { complete: 'missed', missed: 'excused', excused: 'complete' }
/** Grade 6: one tap for the whole class when everybody finished; tap a name first to change it. No XP is given here. */
export function TypingWeeks({ data, anchor, name, who, act, busy }: { data: TeacherView['typing'][number]; /** the place a reminder links to */ anchor: boolean; name: string; who: Map<string, TeacherView['students'][number]>; act: Act; busy: boolean }) {
  const ready = data.weeks.filter(w => w.ready && w.students.length), waiting = ready.filter(w => !w.confirmed), done = ready.filter(w => w.confirmed), next = data.weeks.find(w => !w.ready)
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section className="panel" id={anchor ? 'typing' : undefined} aria-labelledby={`typing-${data.classId}`}>
      <div className="panel-title"><h2 id={`typing-${data.classId}`}>Weekly typing · {name}</h2><span className="chip">{waiting.length ? `${waiting.length} to confirm` : 'all confirmed'}</span></div>
      <p className="muted">Three minutes for each class day. This only counts for badges. The 25 XP come from your weekly gradebook import and are not given again.</p>
      {data.settled ? <p className="notice" role="note">This quarter is settled. Weeks nobody confirmed count for no one and against no one.</p> : <>
        {waiting.slice(0, 1).map(w => <Week key={w.monday} w={w} classId={data.classId} who={who} act={act} busy={busy} />)}
        {waiting.length > 1 && <ul className="aa-weeks" aria-label="Other weeks to confirm">{waiting.slice(1).map(w => <li key={w.monday}><button type="button" className="btn sm" aria-expanded={open === w.monday} onClick={() => setOpen(open === w.monday ? null : w.monday)}>{shortDay(w.first)} to {shortDay(w.last)}</button></li>)}</ul>}
        {waiting.slice(1).filter(w => w.monday === open).map(w => <Week key={w.monday} w={w} classId={data.classId} who={who} act={act} busy={busy} />)}
        {done.length > 0 && <details className="aa-done"><summary>Correct a confirmed week ({done.length})</summary><ul className="aa-weeks">{done.map(w => <li key={w.monday}><button type="button" className="btn sm ghost" aria-expanded={open === w.monday} onClick={() => setOpen(open === w.monday ? null : w.monday)}>{shortDay(w.first)} to {shortDay(w.last)}</button></li>)}</ul>{done.filter(w => w.monday === open).map(w => <Week key={w.monday} w={w} classId={data.classId} who={who} act={act} busy={busy} />)}</details>}
        {!waiting.length && next && <p className="dim">This week asks for {next.minutes} minutes. You can confirm it from {shortDay(next.last)}.</p>}
      </>}
    </section>
  )
}

function Week({ w, classId, who, act, busy }: { w: TypingWeek; classId: string; who: Map<string, TeacherView['students'][number]>; act: Act; busy: boolean }) {
  const [state, setState] = useState<Record<string, TypingStatus>>(() => Object.fromEntries(w.students.map(x => [x.id, x.status])))
  const n = (k: TypingStatus) => Object.values(state).filter(x => x === k).length
  const list = [...w.students].sort((x, y) => (who.get(x.id)?.name ?? '').localeCompare(who.get(y.id)?.name ?? ''))
  return (
    <div className="aa-week">
      <h3>{shortDay(w.first)} to {shortDay(w.last)} <span className="aa-tag">{w.minutes} minutes, {w.classDays} class {w.classDays === 1 ? 'day' : 'days'}</span></h3>
      <p className="dim">Tap a name to change it: finished, not finished, excused. Students who were away most of the week start as excused.</p>
      <ul className="aa-pupils">{list.map(x => <li key={x.id}><button type="button" className={`aa-pupil ${state[x.id]}`} onClick={() => setState({ ...state, [x.id]: NEXT[state[x.id]] })}><span>{who.get(x.id)?.name}</span><em>{LABEL[state[x.id]]}</em></button></li>)}</ul>
      <div className="row"><button type="button" className="btn primary" disabled={busy} onClick={() => act(() => confirmTypingAction({ classroomId: classId, monday: w.monday, students: state }), 'Typing confirmed. Badges follow at the next check.')}>{w.confirmed ? 'Save the correction' : 'Confirm this week'}</button><span className="muted">{n('complete')} finished, {n('missed')} not finished, {n('excused')} excused</span></div>
    </div>
  )
}
