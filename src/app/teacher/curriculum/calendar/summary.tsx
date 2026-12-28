import type { Board } from '@/lib/curriculum/pacing-calendar'
import { paceText } from '@/lib/curriculum/pace-model'
import { dayText } from '../../calendar/dates'

/** Taught, expected and left, with the reason when the calendar (not teaching) moved the plan. */
export function Summary({ board, undated, quarterStart, today }: { undated: number; board: Board; quarterStart: string; today: string }) {
  const p = board.pace, state = p.difference < 0 ? 'behind' : p.difference > 0 ? 'ahead' : 'even', before = today < quarterStart, share = (n: number) => `${p.total ? (100 * n) / p.total : 0}%`
  const shifted = p.originalFinish && p.projectedFinish && p.originalFinish !== p.projectedFinish
  return <section className="panel pp-sum" aria-label="Progress">
    <div className="pp-pace"><strong className={`pp-state ${state}`}>{before ? 'Not started' : paceText(p)}</strong>
      <span className="muted">{before ? `First lesson ${dayText(board.rows.find(r => r.date)?.date ?? null)}` : `The plan expects ${p.expectedBefore === p.expected ? p.expected : `${p.expectedBefore} to ${p.expected}`} taught by today`}</span></div>
    <div className="pp-bar-wrap"><div className="pp-bar" role="img" aria-label={`${p.completed} of ${p.total} lessons taught, ${p.expected} expected by today`}><span className="done" style={{ width: share(p.completed) }} />{!before && p.expected > 0 && p.expected < p.total && <span className="due" style={{ left: share(p.expected) }} />}</div>
      <dl><div><dt>Planned</dt><dd>{p.total}</dd></div><div><dt>Taught</dt><dd>{p.completed}</dd></div><div><dt>Left</dt><dd>{p.remaining}</dd></div>{p.skipped > 0 && <div><dt>Skipped</dt><dd>{p.skipped}</dd></div>}</dl></div>
    <div className="pp-finish"><span>{undated ? 'Can still finish by' : 'Last lesson'} <strong>{dayText(p.projectedFinish)}</strong></span>{shifted ? <span className="muted">Originally {dayText(p.originalFinish)}</span> : <span className="muted">{p.difference < 0 ? 'As originally planned, if the flex days left are used' : 'As originally planned'}</span>}
      {undated > 0 && p.unfit === 0 && <span className="pp-warn">{undated} {undated === 1 ? 'lesson has' : 'lessons have'} no day yet</span>}
      {p.unfit > 0 && <span className="pp-warn">{p.unfit} {p.unfit === 1 ? 'lesson does' : 'lessons do'} not fit in the quarter</span>}
      {p.closed > 0 && <span className="muted">{p.closed} planned {p.closed === 1 ? 'day' : 'days'} lost to the school calendar. This is not counted as behind.</span>}</div>
  </section>
}
