'use client'
import { useState } from 'react'
import { schoolYearName, schoolYearOf, type QuarterSlot } from '@/lib/calendar/academic-model'
import type { CalendarData } from '@/lib/calendar/academic'
import { plainDay } from './dates'
import { Effects } from './effects'
import { useCalendarPlan } from './use-plan'

const empty = (): QuarterSlot[] => [1, 2, 3, 4].map(number => ({ number, start: null, end: null, curriculumQuarterId: null }))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** One school year, four quarters. Dates only: nothing here starts a quarter, resets students or gives rewards. */
export function SchoolYears({ data }: { data: CalendarData }) {
  const current = schoolYearOf(data.today), saved = data.schoolYears ?? []
  const years = [...new Set([...saved.map(y => y.startYear), current, current + 1])].sort()
  const [year, setYear] = useState(current)
  if (!data.schoolYears) return <section className="panel ac-years" aria-labelledby="ac-y"><h2 id="ac-y">School year and quarters</h2><p className="muted">School years need database migration 103 (pending review). Until then, edit quarter dates in <a href="/teacher/curriculum/quarter-setup">Quarter Setup</a>.</p></section>
  const slots = saved.find(y => y.startYear === year)?.slots ?? empty()
  return <section className="panel ac-years" aria-labelledby="ac-y">
    <div className="ac-nav"><h2 id="ac-y">{schoolYearName(year)}</h2>
      <label>School year <select value={year} onChange={e => setYear(Number(e.target.value))}>{years.map(y => <option key={y} value={y}>{schoolYearName(y).replace(' School Year', '')}{y === current ? ' (now)' : ''}</option>)}</select></label></div>
    <Quarters key={year + JSON.stringify(slots)} year={year} saved={slots} data={data} />
  </section>
}

function Quarters({ year, saved, data }: { year: number; saved: QuarterSlot[]; data: CalendarData }) {
  const [slots, setSlots] = useState(saved), plan = useCalendarPlan(), dirty = !same(slots, saved)
  const set = (i: number, patch: Partial<QuarterSlot>) => { plan.clear(); setSlots(slots.map((s, n) => (n === i ? { ...s, ...patch } : s))) }
  const usedElsewhere = new Set((data.schoolYears ?? []).filter(y => y.startYear !== year).flatMap(y => y.slots.map(s => s.curriculumQuarterId)))
  const free = data.quarters.filter(q => !usedElsewhere.has(q.id)), unlinked = free.filter(q => q.end >= data.today && !slots.some(s => s.curriculumQuarterId === q.id))
  return <>
    <ol className="ac-quarters">{slots.map((s, i) => {
      const quarter = data.quarters.find(q => q.id === s.curriculumQuarterId), finished = Boolean(quarter && quarter.end < data.today)
      const status = !s.start || !s.end ? 'Dates needed' : s.end < data.today ? 'Finished' : s.start <= data.today ? 'Now' : 'Coming up'
      return <li key={s.number} className={`q-${status.toLowerCase().replace(' ', '-')}`}>
        <div className="ac-q-h"><h3>Quarter {s.number}</h3><span className="ac-q-s">{status}</span></div>
        <label>Starts<input type="date" value={s.start ?? ''} disabled={finished || Boolean(quarter && quarter.start < data.today)} onChange={e => set(i, { start: e.target.value || null })} /></label>
        <label>Ends<input type="date" value={s.end ?? ''} disabled={finished} onChange={e => set(i, { end: e.target.value || null })} /></label>
        <label>Curriculum<select value={s.curriculumQuarterId ?? ''} onChange={e => { const q = data.quarters.find(x => x.id === e.target.value); set(i, q ? { curriculumQuarterId: q.id, start: q.start, end: q.end } : { curriculumQuarterId: null }) }}>
          <option value="">Not connected</option>{free.map(q => <option key={q.id} value={q.id} disabled={slots.some(x => x !== s && x.curriculumQuarterId === q.id)}>{q.name} ({plainDay(q.start)} to {plainDay(q.end)})</option>)}</select></label>
      </li>
    })}</ol>
    {unlinked.length > 0 && <p className="notice">{unlinked.map(q => `“${q.name}”`).join(' and ')} {unlinked.length === 1 ? 'has' : 'have'} lessons but no place in this school year yet. Choose {unlinked.length === 1 ? 'it' : 'them'} under Curriculum in the right quarter.</p>}
    <p className="small muted">Leave dates empty until you know them. Changing dates here never starts a new quarter, resets students or gives rewards. When a quarter is connected to a curriculum, its lessons follow its dates, and you see every move before you save.</p>
    <div aria-live="polite" className="ac-result">
      {plan.msg && <p className={`notice ${plan.msg.err ? 'err' : 'ok'}`} role={plan.msg.err ? 'alert' : 'status'}>{plan.msg.t}</p>}
      {plan.plan && <Effects plan={plan.plan} />}
    </div>
    <div className="row">
      {plan.plan ? <button type="button" className="btn primary" disabled={plan.busy} onClick={() => plan.save('Quarter dates saved.')}>{plan.busy ? 'Saving…' : 'Save quarter dates'}</button>
        : <button type="button" className="btn primary" disabled={!dirty || plan.busy} onClick={() => plan.preview({ schoolYear: { startYear: year, slots, expected: saved } })}>{plan.busy ? 'Checking…' : 'Check and save dates'}</button>}
      {dirty && <button type="button" className="btn ghost" disabled={plan.busy} onClick={() => { plan.clear(); setSlots(saved) }}>Discard</button>}
    </div>
  </>
}
