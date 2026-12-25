// Project assistance tracker (adapted from OASIS). Private teacher data: never exposed to other students,
// the projector, achievements, or game progression. Teachers keep full discretion via exemptions/overrides.
import type { Queryable, Row } from '../db.ts'
import { j } from '../db.ts'
import { activeSeasonId, getConfig, audit, GameError } from './engine.ts'

export function helpSummary(used: number, exempt: number, freeHelps: number, perHelp: number, override: number | null, exemptAll: boolean) {
  const counted = Math.max(0, used - exempt)
  const computed = exemptAll ? 0 : Math.max(0, counted - freeHelps) * perHelp
  return { used, exempt, counted, freeLeft: Math.max(0, freeHelps - counted), deduction: override ?? computed, computed, overridden: override !== null }
}

async function assertProject(q: Queryable, objectiveId: string) {
  const [o] = await q.query<Row>('select id, category from objectives where id = $1', [objectiveId])
  if (!o) throw new GameError('Project not found', 404)
  if (o.category !== 'Project') throw new GameError('Assistance is tracked for projects only')
}

export async function recordHelp(q: Queryable, studentId: string, objectiveId: string, actorId: string, requestId: string | null, exempt = false, note = '') {
  await assertProject(q, objectiveId)
  if (requestId) {
    const [dup] = await q.query<{ id: string }>('select id from project_help where request_id = $1', [requestId])
    if (dup) return { id: dup.id, duplicate: true }
  }
  // Two copies of one press can arrive at the same moment; the second waits here for the first and is then a duplicate.
  const [row] = await q.query<{ id: string }>('insert into project_help(student_id, objective_id, actor_id, exempt, note, request_id) values ($1,$2,$3,$4,$5,$6) on conflict (request_id) do nothing returning id', [studentId, objectiveId, actorId, exempt, note.slice(0, 200), requestId])
  if (!row) {
    const [dup] = await q.query<{ id: string }>('select id from project_help where request_id = $1', [requestId])
    return { id: dup.id, duplicate: true }
  }
  await audit(q, actorId, 'help.record', 'student', studentId, { objectiveId, exempt })
  return { id: row.id, duplicate: false }
}

export async function undoHelp(q: Queryable, helpId: string, actorId: string) {
  const rows = await q.query<{ student_id: string }>('update project_help set undone_at = now() where id = $1 and undone_at is null returning student_id', [helpId])
  if (!rows.length) throw new GameError('That entry was already undone or does not exist')
  await audit(q, actorId, 'help.undo', 'student', rows[0].student_id, { helpId })
}

export async function setHelpExempt(q: Queryable, helpId: string, exempt: boolean, actorId: string) {
  const rows = await q.query<{ student_id: string }>('update project_help set exempt = $2 where id = $1 returning student_id', [helpId, exempt])
  if (!rows.length) throw new GameError('Entry not found', 404)
  await audit(q, actorId, 'help.exempt', 'student', rows[0].student_id, { helpId, exempt })
}

export async function setHelpOverride(q: Queryable, studentId: string, objectiveId: string, deduction: number | null, exemptAll: boolean, note: string, actorId: string) {
  await assertProject(q, objectiveId)
  if (deduction !== null && (!Number.isInteger(deduction) || deduction < 0 || deduction > 100)) throw new GameError('Override must be 0–100')
  await q.query(`insert into help_overrides(student_id, objective_id, deduction_override, exempt_all, note, updated_by) values ($1,$2,$3,$4,$5,$6)
    on conflict (student_id, objective_id) do update set deduction_override = excluded.deduction_override, exempt_all = excluded.exempt_all, note = excluded.note, updated_by = excluded.updated_by, updated_at = now()`,
  [studentId, objectiveId, deduction, exemptAll, note.slice(0, 200), actorId])
  await audit(q, actorId, 'help.override', 'student', studentId, { objectiveId, deduction, exemptAll })
}

export async function campaignProjects(q: Queryable, grade: string) {
  const season = await activeSeasonId(q)
  if (!season) return []
  return q.query<{ id: string; title: string; floor_number: number }>(
    `select id, title, floor_number from objectives
     where season_id = $1 and grade = $2 and category = 'Project'
     order by floor_number desc, title, id`, [season, grade])
}

export async function helpRoster(q: Queryable, classroomId: string, objectiveId: string) {
  const cfg = await getConfig(q)
  const rows = await q.query<Row>(`select s.user_id, s.real_name, s.crawler_name,
      count(h.id) filter (where h.undone_at is null)::int as used,
      count(h.id) filter (where h.undone_at is null and h.exempt)::int as exempt,
      (select h2.id from project_help h2 where h2.student_id = s.user_id and h2.objective_id = $2 and h2.undone_at is null order by h2.created_at desc limit 1) as last_id,
      o.deduction_override, coalesce(o.exempt_all, false) as exempt_all, coalesce(o.note, '') as override_note
    from students s join app_users u on u.id = s.user_id and u.active
    left join project_help h on h.student_id = s.user_id and h.objective_id = $2
    left join help_overrides o on o.student_id = s.user_id and o.objective_id = $2
    where s.classroom_id = $1
    group by s.user_id, s.real_name, s.crawler_name, o.deduction_override, o.exempt_all, o.note
    order by s.real_name`, [classroomId, objectiveId])
  return rows.map(r => ({ id: r.user_id as string, name: r.real_name as string, crawler: r.crawler_name as string, lastId: r.last_id as string | null, note: r.override_note as string, exemptAll: r.exempt_all as boolean, ...helpSummary(r.used, r.exempt, cfg.freeHelps, cfg.deductionPerExtraHelp, r.deduction_override, r.exempt_all) }))
}

export async function helpHistory(q: Queryable, studentId: string) {
  return q.query<Row>(`select h.id, h.created_at, h.undone_at, h.exempt, h.note, o.title from project_help h join objectives o on o.id = h.objective_id where h.student_id = $1 order by h.created_at desc limit 100`, [studentId])
}

export { j }
