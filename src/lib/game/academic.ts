// Verified academic evidence only. No XP, login or inferred classroom behavior.
import type { Queryable } from '../db.ts'
export async function academicEligibility(q: Queryable, studentId: string) {
  const [r] = await q.query<{
    project: boolean
    quiz: boolean
    improved: boolean
  }>(
    `select
    exists(select 1 from objective_progress p join objectives o on o.id=p.objective_id join seasons se on se.id=o.season_id and se.status='active'
      where p.student_id=$1 and p.status='complete' and p.verified_by is not null and o.category='Project') as project,
    exists(select 1 from objective_progress p join objectives o on o.id=p.objective_id join seasons se on se.id=o.season_id and se.status='active'
      where p.student_id=$1 and p.status='complete' and p.verified_by is not null and o.category='Quiz') as quiz,
    exists(select 1 from live_responses a join live_questions qa on qa.id=a.question_id
      join live_responses b on b.student_id=a.student_id
      join live_questions qb on qb.id=b.question_id and qb.cfu_lesson_id=qa.cfu_lesson_id
      join cfu_questions bank on bank.id=qb.cfu_question_id
      join seasons se on se.id=qb.season_id and se.status='active'
      where a.student_id=$1 and a.correct=false and b.correct=true and qa.mode='check' and qb.mode='check'
        and qa.cfu_lesson_id is not null and qa.season_id=qb.season_id and qa.round=a.round and qb.round=b.round
        and qb.status in ('closed','archived') and qa.status in ('closed','archived')
        and bank.variant='recheck' and bank.base_question_id=qa.cfu_question_id
        and b.submitted_at>a.submitted_at
        and not exists(select 1 from live_responses newer where newer.question_id=a.question_id and newer.student_id=a.student_id and newer.round=a.round and newer.attempt>a.attempt)
        and not exists(select 1 from live_responses newer where newer.question_id=b.question_id and newer.student_id=b.student_id and newer.round=b.round and newer.attempt>b.attempt)) as improved`,
    [studentId],
  )
  return r
}

export async function checkpointMilestones(q: Queryable, studentId: string) {
  const [r] = await q.query<{
    completed: number
    correct: number
    perfect: boolean
  }>(
    `with answers as (
    select distinct on (x.question_id) x.question_id,x.correct,l.objective_set_id,l.curriculum_order
    from live_responses x join live_questions l on l.id=x.question_id join seasons se on se.id=l.season_id and se.status='active'
    where x.student_id=$1 and x.round=l.round and l.mode='check' and l.correct_choice is not null
      and l.status in ('closed','archived')
    order by x.question_id,x.attempt desc
  ) select count(distinct coalesce(objective_set_id::text,question_id::text))::int completed,count(*) filter(where correct)::int correct,
    exists(select 1 from answers a where a.objective_set_id is not null group by a.objective_set_id
      having count(distinct curriculum_order)=3 and bool_and(correct)
      and count(*)=(select count(*) from live_questions l where l.objective_set_id=a.objective_set_id)) perfect from answers`,
    [studentId],
  )
  return [
    {
      id: 'ach-first-checkpoint',
      name: 'Checkpoint Cleared',
      eligible: r.completed >= 1,
      classified: false,
    },
    {
      id: 'ach-checkpoint-five',
      name: 'Regularly Scheduled Understanding',
      eligible: r.completed >= 5,
      classified: false,
    },
    {
      id: 'ach-checkpoint-ten-correct',
      name: 'The Evidence Department',
      eligible: r.correct >= 10,
      classified: false,
    },
    {
      id: 'ach-checkpoint-perfect-set',
      name: 'Suspiciously Well Prepared',
      eligible: r.perfect,
      classified: true,
    },
  ]
}
