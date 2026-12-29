'use client'
import type { CalendarPlan } from '@/lib/calendar/academic'
import { dayText } from './dates'
import { takenBackText } from '@/lib/bell-work/school-day-model'

const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
type Row = CalendarPlan['pacing'][number]['classes'][number]

/** What saving would do, in the teacher's words: lessons first, then bell times, then anything that needs attention. */
export function Effects({ plan }: { plan: CalendarPlan }) {
  const lessons = plan.pacing.flatMap(p => {
    const groups = new Map<string, { title: string; row: Row }>()
    for (const c of p.classes) {
      const same = p.classes.filter(x => x.grade === c.grade).every(x => JSON.stringify([x.changes, x.overflow]) === JSON.stringify([c.changes, c.overflow]))
      groups.set(same ? c.grade : c.name, { title: same ? `${c.grade} grade` : c.name, row: c })
    }
    return [...groups.values()].filter(g => g.row.changes.length || g.row.overflow).sort((a, b) => a.title.localeCompare(b.title))
  })
  const bell = new Map<string, Set<string>>()
  for (const b of plan.bell) for (const c of b.classes) if (c.bellKind || c.custom) bell.set(c.effect, (bell.get(c.effect) ?? new Set()).add(c.name))
  const moving = plan.bellWork.filter(b => !b.opened), kept = plan.bellWork.filter(b => b.opened)
  const nothing = !plan.pacing.length && !plan.bell.length && !plan.semesters && !plan.schoolYear?.changes.length
  if (nothing) return <p className="notice">Nothing would change. The calendar already works this way.</p>
  return (
    <div className="ac-effects">
      {plan.schoolYear?.changes.length ? <ul>{plan.schoolYear.changes.map(c => <li key={c}>{c}</li>)}</ul> : null}
      <h4>Lessons</h4>
      {lessons.length ? lessons.map(({ title, row }) => <details key={title}>
        <summary><strong>{title}</strong>: {n(row.changes.length, 'lesson')} {row.changes.length === 1 ? 'gets a new date' : 'get new dates'}{row.overflow ? <span className="ac-warn"> · {n(row.overflow, 'lesson')} without a date: the quarter is full</span> : null}</summary>
        <table><thead><tr><th scope="col">Lesson</th><th scope="col">From</th><th scope="col">To</th></tr></thead>
          <tbody>{row.changes.map((m, i) => <tr key={i}><td>{m.label}</td><td>{dayText(m.before)}</td><td>{dayText(m.after)}</td></tr>)}</tbody></table>
      </details>) : <p>No lesson dates change.</p>}
      {plan.needs.map(x => <p key={x.name + x.day + x.label} className="notice warn"><strong>{x.name}</strong> still needs “{x.label}” from {dayText(x.day)}. The other classes of the grade keep their dates, so plan a makeup day for this class.</p>)}
      {plan.bell.length > 0 && <><h4>Bell Work times</h4>
        {bell.size ? <ul>{[...bell].map(([effect, names]) => <li key={effect}><strong>{effect}</strong>: {[...names].join(', ')}</li>)}</ul> : <p>No bell times change.</p>}</>}
      {plan.takenBack.map(w => <p key={w.name + w.day} className="notice">{dayText(w.day)} · {takenBackText(w)}</p>)}
      {plan.returning.map(w => <p key={w.name + w.day} className="notice">{dayText(w.day)} · <strong>{w.name}</strong>: {w.same ? <>“{w.lesson}” was prepared before this day became Off. It is prepared again as before{w.approved ? `, with ${n(w.approved, 'approved student time')}` : ''}.</> : <>“{w.lesson}” was prepared before this day became Off, but another lesson is planned here now. Prepare that lesson as usual{w.approved ? `; ${n(w.approved, 'approved student time')} will carry over` : ''}.</>}</p>)}
      {moving.length > 0 && <p>Prepared Bell Work moves to the new times: {moving.map(b => b.name).join(', ')}. Times you approved for a student stay as they are.</p>}
      {kept.length > 0 && <p className="notice warn">Bell Work is already open for {kept.map(b => b.name).join(', ')}. It keeps the times it opened with.</p>}
      {plan.summary.warnings.map(w => <p key={w} className="notice warn">{w}</p>)}
      <p className="small muted">Submitted answers, submission times, XP and completed lessons do not change.</p>
    </div>
  )
}
