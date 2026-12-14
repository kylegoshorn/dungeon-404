// Versioned teacher grading policies for Bell Work. No point value, weekly maximum or late penalty is
// assumed: every number comes from the teacher. A saved version is immutable; edits create a new version,
// and approved grades keep pointing at the version they were approved under.
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { audit, GameError } from '../game/engine.ts'

const treatment = z.object({
  mode: z.enum(['full credit', 'percent of daily', 'points deducted', 'no credit', 'teacher decides']),
  value: z.number().min(0).max(1000).default(0),
}).strict().refine(t => t.mode !== 'percent of daily' || t.value <= 100, 'A percentage must be 0–100')

export const policyConfig = z.object({
  dailyPoints: z.number().positive().max(1000),
  weeklyMax: z.number().positive().max(10000).nullable(),
  late: treatment,
  makeup: treatment,
  excused: z.enum(['exclude from denominator', 'count as full credit']),
  rubric: z.string().trim().min(1, 'Write the rubric Gemini and reviewers should apply').max(4000),
  levels: z.array(z.object({ label: z.string().trim().min(1).max(40), points: z.number().min(0).max(1000), description: z.string().trim().max(400).default('') }).strict()).max(10).default([]),
}).strict().refine(c => c.levels.every(l => l.points <= c.dailyPoints), 'Rubric level points cannot exceed the daily points')

export type PolicyConfig = z.infer<typeof policyConfig>
export type Policy = { id: string; policy_key: string; version: number; owner_id: string; name: string; config: PolicyConfig; created_at: string }

export async function gradingReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>("select to_regclass('public.grading_policies') is not null and to_regclass('public.bell_sessions') is not null as ok")
  return Boolean(r?.ok)
}

function staffOnly(user: SessionUser) { if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required', 403) }

/** Save a policy. With policyKey: creates the next version of a policy the user owns (admins may version any). */
export async function savePolicy(q: Queryable, user: SessionUser, input: { name: string; config: unknown; policyKey?: string | null }) {
  staffOnly(user)
  const name = String(input.name ?? '').trim().slice(0, 80)
  if (!name) throw new GameError('Name the policy')
  const config = policyConfig.parse(input.config)
  let key = input.policyKey ?? null, version = 1
  if (key) {
    const [last] = await q.query<{ version: number; owner_id: string }>('select version, owner_id from grading_policies where policy_key = $1 order by version desc limit 1 for update', [key])
    if (!last) throw new GameError('Policy not found', 404)
    if (last.owner_id !== user.id && user.role !== 'admin') throw new GameError('Only the policy owner can create a new version', 403)
    version = last.version + 1
  }
  const [row] = await q.query<Policy>(
    `insert into grading_policies(policy_key, version, owner_id, name, config) values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5::jsonb) returning *`,
    [key, version, user.id, name, JSON.stringify(config)])
  await audit(q, user.id, 'grading.policy', 'grading-policy', row.id, { version, policyKey: row.policy_key })
  return row
}

/** Latest version of each policy the user can use (own policies; admins see all). */
export async function listPolicies(q: Queryable, user: SessionUser) {
  staffOnly(user)
  return q.query<Policy>(
    `select distinct on (policy_key) * from grading_policies where owner_id = $1 or $2 order by policy_key, version desc`,
    [user.id, user.role === 'admin'])
}

export async function getPolicy(q: Queryable, user: SessionUser, id: string) {
  staffOnly(user)
  const [p] = await q.query<Policy>('select * from grading_policies where id = $1', [id])
  if (!p) throw new GameError('Grading policy not found', 404)
  if (p.owner_id !== user.id && user.role !== 'admin') {
    // A teacher may still read a policy that grades in their own classrooms were approved under.
    const [used] = await q.query(`select 1 from bell_week_grades g join classrooms c on c.id = g.classroom_id where g.policy_id = $1 and c.teacher_id = $2 limit 1`, [id, user.id])
    if (!used) throw new GameError('Grading policy not available', 403)
  }
  return { ...p, config: policyConfig.parse(p.config) }
}

/** Completion-based daily suggestion (never quality). null = the policy leaves it to the teacher. */
export function completionPoints(c: PolicyConfig, status: string): number | null {
  if (status === 'on time') return c.dailyPoints
  if (status === 'missing') return 0
  if (status === 'excused') return c.excused === 'count as full credit' ? c.dailyPoints : null
  const t = status === 'late' ? c.late : status === 'makeup submitted' ? c.makeup : null
  if (!t) return null
  switch (t.mode) {
    case 'full credit': return c.dailyPoints
    case 'no credit': return 0
    case 'percent of daily': return Math.round(c.dailyPoints * t.value) / 100
    case 'points deducted': return Math.max(0, c.dailyPoints - t.value)
    default: return null
  }
}
