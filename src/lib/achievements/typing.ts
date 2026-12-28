// Weekly typing of grade 6. The XP for it comes from the weekly gradebook import and only from there. Here the teacher confirms,
// once a week and for the whole class, who finished: one record in the audit history, no XP, no message, no objective.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { audit, GameError } from '../game/engine.ts'
import { assertClassroom } from '../access.ts'
import { mondayOf } from './weeks.ts'
import type { Evidence, Quarter } from './rules.ts'
import { settledFrom, TYPING_CONFIRM, type SeasonInfo } from './evidence.ts'
import { classContext, type Moment } from './engine.ts'
import { readEvidence } from './evidence.ts'

export const MINUTES_PER_DAY = 3
export type TypingStatus = 'complete' | 'missed' | 'excused'
export type TypingWeek = {
  week: number; monday: string; first: string; last: string; classDays: number; /** three for each class day, so a short week asks for less */ minutes: number
  /** the last class day of the week has come */ ready: boolean; confirmed: boolean
  students: { id: string; status: TypingStatus; /** away for more than half of the week, so excused is the suggestion */ away: boolean }[]
}
/** All weeks of the quarter that have begun, newest first. */
export function typingWeeks(quarter: Quarter, evidence: Map<string, Evidence>): TypingWeek[] {
  const today = quarter.today ?? quarter.through
  return [...new Set(quarter.days.map(d => d.week))].map(week => {
    const days = quarter.days.filter(d => d.week === week).map(d => d.date), first = days[0], last = days.at(-1)!
    const students = [...evidence].filter(([, e]) => e.joined <= last).map(([id, e]) => {
      const away = 2 * days.filter(d => d < e.joined || e.marks[d] === 'absent' || e.marks[d] === 'excused').length > days.length, t = e.typing.find(x => x.week === week)
      return { id, away, status: t?.status ?? (away ? 'excused' as const : 'complete' as const) }
    })
    return { week, monday: mondayOf(first), first, last, classDays: days.length, minutes: MINUTES_PER_DAY * days.length, ready: last <= today, confirmed: [...evidence.values()].some(e => e.typing.some(t => t.week === week)), students }
  }).filter(w => w.first <= today).reverse()
}

export async function confirmTyping(q: Queryable, user: SessionUser, input: { classroomId: string; monday: string; students: Record<string, TypingStatus> }, season: SeasonInfo, m: Moment) {
  await assertClassroom(q, user, input.classroomId)
  // One confirmation of a class at a time, so the newest one is always complete.
  await q.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`typing:${input.classroomId}`])
  const c = await classContext(q, input.classroomId, season, m)
  if (!c || c.room.grade !== '6th') throw new GameError('Weekly typing is confirmed for grade 6.')
  if (season.endsOn && m.today >= settledFrom(season.endsOn)) throw new GameError('This quarter is already settled.')
  const w = typingWeeks(c.quarter, await readEvidence(q, c.quarter, c.room)).find(x => x.monday === input.monday)
  if (!w || !w.ready) throw new GameError('This week is not over yet.')
  const sent = Object.keys(input.students ?? {}), listed = new Set(w.students.map(s => s.id))
  if (sent.length !== listed.size || sent.some(id => !listed.has(id))) throw new GameError('The class list has changed. Look at the week again.')
  if (Object.values(input.students).some(s => !['complete', 'missed', 'excused'].includes(s))) throw new GameError('Invalid status')
  if (w.confirmed && w.students.every(s => s.status === input.students[s.id])) return { changed: false } // pressed twice, or nothing new
  const n = (s: TypingStatus) => Object.values(input.students).filter(x => x === s).length
  await audit(q, user.id, TYPING_CONFIRM, 'classroom', input.classroomId, { season: season.id, week: w.monday, minutes: w.minutes, complete: n('complete'), missed: n('missed'), excused: n('excused'), students: input.students })
  return { changed: true }
}
