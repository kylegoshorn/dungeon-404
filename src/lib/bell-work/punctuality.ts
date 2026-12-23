// The single definition of Bell Work punctuality. Punctuality belongs to the FIRST submission: a later revision never
// turns on-time work late, and never turns late work on time. Every screen, count and export reads it from here.
//
// Records written before this rule stored the revision's own timing over the original in bell_responses.status. Those
// rows are not rewritten. Revision 1 in bell_response_revisions has always kept the original answer, server timestamp,
// deadline and timing, so the original punctuality is read from that evidence instead of being recalculated.
//
// The one thing that can change it is a teacher's decision: a makeup the teacher granted after a late submission. The
// original "late" stays in revision 1; the current status is then "makeup submitted".
export type Punctuality = 'on time' | 'late' | 'makeup submitted'

/** SQL: the punctuality of response alias `a` (null when there is no response). `a` is a fixed alias, never user input. */
export const punctualitySql = (a = 'a') => `(select case when v1.status in ('on time','makeup submitted') then v1.status
    when ${a}.status = 'makeup submitted' then ${a}.status else coalesce(v1.status, ${a}.status) end
  from (select 1) one left join bell_response_revisions v1 on v1.response_id = ${a}.id and v1.revision = 1)`

/** SQL: how the latest revision was timed (null when the answer was never revised). Information only, never the status. */
export const revisionPunctualitySql = (a = 'a') => `(select vl.status from bell_response_revisions vl where vl.response_id = ${a}.id and vl.revision = ${a}.revision and vl.revision > 1)`

/** The status after a submission: `original` is revision 1's timing, `current` the stored status, `now` this revision's. */
export function punctualityAfter(original: string | null, current: string | null, now: Punctuality): Punctuality {
  if (!original) return now
  if (original !== 'late') return original as Punctuality
  return now === 'makeup submitted' || current === 'makeup submitted' ? 'makeup submitted' : 'late'
}

type Revision = { revision: number; submitted_at: string; status: string; deadline: string }
/** Which stored revision decides the punctuality: the first submission, or the first makeup when a makeup was granted. */
export function decidingRevision<T extends Revision>(status: string, revisions: T[]): T | undefined {
  const sorted = [...revisions].sort((a, b) => a.revision - b.revision)
  return status === 'makeup submitted' ? sorted.find(r => r.status === 'makeup submitted') ?? sorted[0] : sorted[0]
}
