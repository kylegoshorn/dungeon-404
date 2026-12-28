// Cancelling a lesson check. Only a teacher decides that a check does not count; no number of answers ever does it.
//
//   • One decision for the whole check (a question set, or one single question), kept as a record in the audit history. No migration.
//   • The newest record wins, so a cancelled check can be counted again. Nothing is deleted.
//   • Answers, results and the XP for them stay exactly as they are. Only the achievements leave a cancelled check out, for everybody.
//   • Ending, archiving or replacing a check is not cancelling it.
import type { Queryable } from '../db.ts'
import { SCHOOL_ZONE } from '../season/calendar.ts'
import { audit, GameError } from '../game/engine.ts'
import { control, lockClass } from './server.ts'

const ENTITY = 'lesson_check'
/** Ids of all cancelled checks, as text. Fixed SQL without parameters. */
export const CANCELLED_CHECKS = `select d.entity_id from (select distinct on (entity_id) entity_id, action from audit_log where entity_type = '${ENTITY}' and action in ('cfu.cancel','cfu.restore') order by entity_id, id desc) d where d.action = 'cfu.cancel'`

/** `id` is any question of the check. The caller has checked that the class belongs to this teacher. */
export async function setCancelled(q: Queryable, teacherId: string, id: string, cancelled: boolean): Promise<{ changed: boolean }> {
  const [found] = await q.query<{ check: string; room: string; mode: string }>('select coalesce(objective_set_id, id) as check, classroom_id as room, mode from live_questions where id = $1', [id])
  if (!found) throw new GameError('Question not found', 404)
  await lockClass(q, found.room)
  const members = await q.query<{ id: string; status: string }>('select id, status from live_questions where coalesce(objective_set_id, id) = $1 and classroom_id = $2 order by curriculum_order, id', [found.check, found.room])
  if (cancelled) for (const m of members) if (m.status !== 'archived') await control(q, teacherId, m.id, 'archive') // student screens go back at once
  if (found.mode !== 'check') { if (!cancelled) throw new GameError('A poll never counts.'); return { changed: false } }
  const now = (await q.query(`select 1 from (${CANCELLED_CHECKS}) c where c.entity_id = $1`, [found.check])).length > 0
  if (now === cancelled) return { changed: false } // pressed twice
  const [n] = await q.query<{ season: string; roster: number; answered: number }>(`select min(l.season_id::text) as season, (select count(distinct r.student_id)::int from live_roster r where r.question_id = any($1::uuid[])) as roster,
      (select count(distinct a.student_id)::int from live_responses a where a.question_id = any($1::uuid[])) as answered from live_questions l where l.id = any($1::uuid[])`, [members.map(m => m.id)])
  await audit(q, teacherId, cancelled ? 'cfu.cancel' : 'cfu.restore', ENTITY, found.check, { classroom: found.room, season: n.season, questions: members.map(m => m.id), roster: n.roster, answered: n.answered })
  return { changed: true }
}

export type CheckNote = {
  /** the check: a set id or a question id */ check: string; /** one of its questions */ question: string; classId: string; title: string; date: string; closed: boolean
  /** on the class list and not absent or excused that day */ here: number; answered: number; cancelled: boolean
  /** Fewer than a third of the students who were in class answered. Only a hint for the teacher; it changes nothing. */ low: boolean
}
/** What the teacher should know about the lesson checks of some classes since a day, newest first. */
export async function checkNotes(q: Queryable, classIds: string[], since: string, only?: string): Promise<CheckNote[]> {
  const rows = await q.query<Omit<CheckNote, 'low'>>(`with sets as (
      select coalesce(l.objective_set_id, l.id) as id, l.classroom_id, min(l.created_at) as held_at, (min(l.created_at) at time zone '${SCHOOL_ZONE}')::date as day, array_agg(l.id order by l.curriculum_order, l.id) as members, bool_and(l.status in ('closed','archived')) as closed,
        coalesce(min(l.lesson_snapshot->>'lesson_title'), left(min(l.question), 80)) as title
      from live_questions l where l.classroom_id = any($1::uuid[]) and l.mode = 'check' and l.correct_choice is not null and ($3::uuid is null or coalesce(l.objective_set_id, l.id) = $3) group by 1, 2
      having (min(l.created_at) at time zone '${SCHOOL_ZONE}')::date >= $2::date),
    people as (select distinct s.id, s.day, s.classroom_id, r.student_id from sets s join live_roster r on r.question_id = any(s.members)),
    seen as (select p.*, exists (select 1 from sets s join live_responses a on a.question_id = any(s.members) where s.id = p.id and a.student_id = p.student_id) as answered,
        exists (select 1 from bell_sessions b join bell_roster r on r.session_id = b.id left join bell_attendance a on a.session_id = b.id and a.student_id = r.student_id where b.classroom_id = p.classroom_id and b.instructional_date = p.day and r.student_id = p.student_id and (r.disposition = 'excused' or a.status = 'absent'))
        or exists (select 1 from classroom_non_bell_attendance n where n.classroom_id = p.classroom_id and n.instructional_date = p.day and n.student_id = p.student_id and n.status = 'absent') as away from people p)
    select s.id as check, s.members[1] as question, s.classroom_id as "classId", s.title, s.day::text as date, s.closed, (select count(*)::int from seen x where x.id = s.id and (x.answered or not x.away)) as here,
      (select count(*)::int from seen x where x.id = s.id and x.answered) as answered, s.id::text in (${CANCELLED_CHECKS}) as cancelled from sets s order by s.held_at desc`, [classIds, since, only ?? null])
  return rows.map(r => ({ ...r, low: r.closed && !r.cancelled && 3 * r.answered < r.here }))
}
