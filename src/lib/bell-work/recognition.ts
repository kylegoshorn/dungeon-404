// Convergence G: Bell Work recognition. Achievements only: no XP and no reward item, so nothing here
// overlaps the automatic on-time submission XP reward. Every criterion rests on
// teacher-approved grading, so nothing is awarded before grading is reliable, and an unresolved review
// flag holds a response out until the teacher resolves it (a flag is a prompt to look, not proof).
// The achievements ship in 'review' status: none can be earned until an administrator publishes them.
import type { Queryable } from '../db.ts'
import { j } from '../db.ts'
import { punctualitySql } from './punctuality.ts'

export type BellKey = 'first-signal' | 'on-time-streak' | 'full-week' | 'world-complete' | 'quarter-complete' | 'makeup-recovery'
type Def = { id: string; key: BellKey; name: string; rarity: string; description: string; condition: string; announce: string; glyph: string; color: string }

export const ON_TIME_TARGET = 10
export const BELL_ACHIEVEMENTS: Def[] = [
  { id: 'ach-bell-first-signal', key: 'first-signal', name: 'First Signal Received', rarity: 'common', glyph: 'radio', color: '#5fd3c6',
    description: 'Your first Bell Work answer that your teacher approved for credit.', condition: 'First teacher-approved Bell Work response with credit.',
    announce: 'H.A.L.L. logged a clear transmission from your terminal. The archive now knows your handwriting. Digitally.' },
  { id: 'ach-bell-on-time-streak', key: 'on-time-streak', name: 'Before the Bell', rarity: 'uncommon', glyph: 'clock', color: '#f2c14e',
    description: `${ON_TIME_TARGET} Bell Work answers submitted on time and approved for credit.`, condition: `${ON_TIME_TARGET} on-time responses approved with credit.`,
    announce: 'Ten times the doors opened and you were already at your station. H.A.L.L. has stopped double-checking.' },
  { id: 'ach-bell-full-week', key: 'full-week', name: 'Full Week Uplink', rarity: 'uncommon', glyph: 'calendar', color: '#7cc46b',
    description: 'Every required Bell Work activity in a week completed, confirmed by your teacher.', condition: 'A teacher-approved week with no missing Bell Work.',
    announce: 'Every channel this week reported in. H.A.L.L. filed the week under "complete" and did not need a footnote.' },
  { id: 'ach-bell-world-complete', key: 'world-complete', name: 'World Log Complete', rarity: 'rare', glyph: 'map', color: '#6ea8ff',
    description: 'All three weeks of a world completed, confirmed by your teacher.', condition: 'Three teacher-approved complete weeks in the same world.',
    announce: 'Three weeks, one world, zero gaps in the log. H.A.L.L. stamped the world file and slid it into the good drawer.' },
  { id: 'ach-bell-quarter-complete', key: 'quarter-complete', name: 'Quarter Archive Sealed', rarity: 'epic', glyph: 'book', color: '#b46bff',
    description: 'Every week of the quarter completed, confirmed by your teacher.', condition: 'Nine teacher-approved complete weeks in one quarter.',
    announce: 'Nine weeks of Bell Work, every one accounted for. H.A.L.L. sealed the quarter archive with the fancy wax.' },
  { id: 'ach-bell-makeup-recovery', key: 'makeup-recovery', name: 'Signal Recovered', rarity: 'common', glyph: 'refresh', color: '#ff9f6b',
    description: 'Completed approved makeup Bell Work after an excused absence or a technical problem.', condition: 'A makeup response approved with credit, for a day marked absent or a technical problem.',
    announce: 'The day you were away is back in the record. H.A.L.L. patched the gap and noted the repair was done properly.' },
]

/** Insert the definitions if missing (status 'review'; never re-opens one an administrator retired or edited). */
export async function ensureBellAchievements(q: Queryable) {
  for (const [i, a] of BELL_ACHIEVEMENTS.entries())
    await q.query(`insert into content(id, kind, name, rarity, description, data, status, origin, sort_order) values ($1,'achievement',$2,$3,$4,$5::jsonb,'review','library',$6) on conflict (id) do nothing`,
      [a.id, a.name, a.rarity, a.description, j({ category: 'Assignment completion', condition: a.condition, announce: a.announce, glyph: a.glyph, color: a.color, trigger: { type: 'bell-work', key: a.key }, reward: null, xp: 0 }), 900 + i])
}

const CLEAR = `not exists (select 1 from bell_review_flags f where f.session_id = r.session_id and f.student_id = r.student_id and f.resolved_at is null)`
const CREDITED = `join bell_evaluations e on e.session_id = r.session_id and e.student_id = r.student_id and e.points > 0`

/** Which Bell Work recognitions has this student met, from teacher-approved records only? */
export async function bellRecognition(q: Queryable, studentId: string): Promise<Set<BellKey>> {
  const out = new Set<BellKey>()
  const [d] = await q.query<{ credited: number; on_time: number; makeup: number }>(
    `select count(*)::int as credited,
       count(*) filter (where ${punctualitySql('r')} = 'on time' and ro.disposition = 'required')::int as on_time,
       count(*) filter (where ${punctualitySql('r')} = 'makeup submitted' and ro.makeup_id is not null
         and (ro.technical_problem or exists (select 1 from bell_attendance a where a.session_id = r.session_id and a.student_id = r.student_id and a.status = 'absent')))::int as makeup
     from bell_responses r join bell_roster ro on ro.session_id = r.session_id and ro.student_id = r.student_id ${CREDITED}
     where r.student_id = $1 and ${CLEAR}`, [studentId])
  if (d.credited > 0) out.add('first-signal')
  if (d.on_time >= ON_TIME_TARGET) out.add('on-time-streak')
  if (d.makeup > 0) out.add('makeup-recovery')
  // Complete weeks: approved weekly grades whose completion has no missing marker, e.g. "5/5" (late work still completes).
  const weeks = await q.query<{ season_id: string; week: number }>(
    `select distinct season_id, week from bell_week_grades where student_id = $1 and completion ~ '^([0-9]+)/\\1$' and completion !~ '^0/'`, [studentId])
  if (weeks.length) out.add('full-week')
  const bySeason = new Map<string, Set<number>>()
  for (const w of weeks) bySeason.set(w.season_id, (bySeason.get(w.season_id) ?? new Set()).add(Number(w.week)))
  for (const set of bySeason.values()) {
    if ([1, 2, 3].some(world => [0, 1, 2].every(k => set.has(3 * world - 2 + k)))) out.add('world-complete')
    if (set.size >= 9) out.add('quarter-complete')
  }
  return out
}
