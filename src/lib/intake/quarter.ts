// Quarterly Setup Wizard: drafts are stored in quarter_plans (060) and change nothing. Activation is an explicit,
// administrator-only step that reuses startSeason (the existing season rules) and the existing season calendar
// (005, season_calendars), and creates any new classrooms. It never deletes data and never runs on its own.
import { createHash } from 'node:crypto'
import type { Queryable, Row } from '../db.ts'
import { j } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError, audit } from '../game/engine.ts'
import { validDate, generateWeeks, validateCalendar } from '../season/calendar.ts'
import { calendarReady } from '../season/server.ts'
import { startSeason, rolloverPreview } from '../season/rollover.ts'
import { quarterAuthority } from '../season/authority.ts'

export const GRADES = ['6th', '7th', '8th'] as const
export type NewClass = { name: string; grade: string; period: string; teacherId: string }
export type QuarterConfig = {
  name: string; reportingPeriod: string; theme: string
  startsOn: string; endsOn: string; holidays: string[]
  grades: string[]
  keepClassrooms: string[]; newClassrooms: NewClass[]
  carryXp: boolean; copyObjectives: boolean
  automationPaused: boolean
  /** Reserved for Dungeon 404 Intelligent Classroom (lesson templates, schedules, rubrics). Stored, never interpreted here. */
  integrations: { lessonTemplates: string | null; schedule: string | null; rubrics: string | null }
}

export const emptyConfig = (): QuarterConfig => ({
  name: '', reportingPeriod: '', theme: '', startsOn: '', endsOn: '', holidays: [], grades: [...GRADES],
  keepClassrooms: [], newClassrooms: [], carryXp: false, copyObjectives: true, automationPaused: true,
  integrations: { lessonTemplates: null, schedule: null, rubrics: null },
})

// An administrator, or the only teacher with active classes (the season is school-wide; src/lib/season/authority.ts).
const admin = async (q: Queryable, user: SessionUser) => {
  await quarterAuthority(q, user).catch(e => { throw new GameError(`Only an administrator can set up a quarter here. ${(e as Error).message}`, 403) })
}
/** A teacher plans only their own classes: new classes are theirs, and only their classes can be kept. */
async function scope(q: Queryable, user: SessionUser, config: QuarterConfig) {
  if (user.role === 'admin') return config
  const own = new Set((await q.query<{ id: string }>('select id from classrooms where teacher_id = $1', [user.id])).map(r => r.id))
  return { ...config, keepClassrooms: config.keepClassrooms.filter(id => own.has(id)), newClassrooms: config.newClassrooms.map(c => ({ ...c, teacherId: user.id })) }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Normalizes untrusted input. Drafts may be incomplete; `problems` lists what blocks activation. */
export function normalizeConfig(raw: unknown): { config: QuarterConfig; problems: string[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const cfg = emptyConfig()
  cfg.name = str(r.name, 80); cfg.reportingPeriod = str(r.reportingPeriod, 40); cfg.theme = str(r.theme, 400)
  cfg.startsOn = str(r.startsOn, 10); cfg.endsOn = str(r.endsOn, 10)
  cfg.holidays = [...new Set((Array.isArray(r.holidays) ? r.holidays : []).map(h => str(h, 10)).filter(Boolean))].sort().slice(0, 60)
  cfg.grades = GRADES.filter(g => Array.isArray(r.grades) && r.grades.includes(g))
  cfg.keepClassrooms = [...new Set((Array.isArray(r.keepClassrooms) ? r.keepClassrooms : []).filter((x): x is string => typeof x === 'string' && UUID.test(x)))].slice(0, 60)
  cfg.newClassrooms = (Array.isArray(r.newClassrooms) ? r.newClassrooms : []).slice(0, 30).map(c => {
    const o = (c ?? {}) as Record<string, unknown>
    return { name: str(o.name, 60), grade: str(o.grade, 3), period: str(o.period, 4).toUpperCase(), teacherId: str(o.teacherId, 36) }
  })
  cfg.carryXp = r.carryXp === true; cfg.copyObjectives = r.copyObjectives !== false; cfg.automationPaused = r.automationPaused !== false
  const ig = (r.integrations ?? {}) as Record<string, unknown>
  cfg.integrations = { lessonTemplates: str(ig.lessonTemplates, 80) || null, schedule: str(ig.schedule, 80) || null, rubrics: str(ig.rubrics, 80) || null }

  const problems: string[] = []
  if (cfg.name.length < 2) problems.push('Step 1: name the quarter (2–80 characters).')
  if (!validDate(cfg.startsOn) || !validDate(cfg.endsOn)) problems.push('Step 2: enter valid start and end dates.')
  else if (cfg.startsOn > cfg.endsOn) problems.push('Step 2: the start date must be before the end date.')
  if (cfg.holidays.some(h => !validDate(h))) problems.push('Step 2: every holiday must be a valid date (YYYY-MM-DD).')
  if (!cfg.grades.length) problems.push('Step 3: choose at least one grade level.')
  cfg.newClassrooms.forEach((c, i) => {
    if (c.name.length < 2 || !GRADES.includes(c.grade as never) || !/^[0-9A-Za-z]{1,4}$/.test(c.period) || !UUID.test(c.teacherId)) problems.push(`Step 4: new class ${i + 1} needs a name, grade, period (1–4 letters/numbers) and teacher.`)
  })
  return { config: cfg, problems }
}

export async function saveQuarterDraft(q: Queryable, user: SessionUser, input: { id?: string | null; config: unknown }) {
  await admin(q, user)
  const n = normalizeConfig(input.config), problems = n.problems
  const config = await scope(q, user, n.config)
  const name = config.name.length >= 2 ? config.name : 'Untitled quarter'
  if (input.id) {
    if (!UUID.test(input.id)) throw new GameError('Invalid plan')
    const [p] = await q.query<{ id: string }>(`update quarter_plans set name = $2, config = $3::jsonb, updated_at = now() where id = $1 and status = 'draft' returning id`, [input.id, name, j(config)])
    if (!p) throw new GameError('That plan is no longer a draft.', 409)
    await audit(q, user.id, 'quarter.draft', 'quarter_plan', p.id, { problems: problems.length })
    return { id: p.id, problems }
  }
  const [p] = await q.query<{ id: string }>(`insert into quarter_plans(name, config, created_by) values ($1,$2::jsonb,$3) returning id`, [name, j(config), user.id])
  await audit(q, user.id, 'quarter.draft', 'quarter_plan', p.id, { created: true })
  return { id: p.id, problems }
}

export async function cancelQuarterDraft(q: Queryable, user: SessionUser, id: string) {
  await admin(q, user)
  if (!UUID.test(id)) throw new GameError('Invalid plan')
  const [p] = await q.query<{ id: string }>(`update quarter_plans set status = 'cancelled', updated_at = now() where id = $1 and status = 'draft' returning id`, [id])
  if (!p) throw new GameError('That plan is no longer a draft.', 409)
  await audit(q, user.id, 'quarter.cancel', 'quarter_plan', id)
}

export async function quarterPlans(q: Queryable, user: SessionUser) {
  await admin(q, user)
  return q.query<Row>(`select p.id, p.name, p.config, p.status, p.created_at, p.updated_at, p.activated_at, s.name as season_name
    from quarter_plans p left join seasons s on s.id = p.activated_season_id order by (p.status = 'draft') desc, p.updated_at desc limit 20`)
}

/** Everything the administrator needs to review before activation. Read-only. */
export async function previewQuarter(q: Queryable, user: SessionUser, raw: unknown) {
  await admin(q, user)
  const n = normalizeConfig(raw), problems = n.problems
  const config = await scope(q, user, n.config)
  let weeks: { start: string; end: string }[] = []
  if (validDate(config.startsOn) && config.holidays.every(validDate)) {
    try { weeks = generateWeeks(config.startsOn, config.holidays) } catch (e) { problems.push(`Step 2: ${(e as Error).message}`) }
    if (weeks.length && validDate(config.endsOn) && weeks[8].end > config.endsOn) problems.push(`Step 2: nine instructional weeks run to ${weeks[8].end}, after the end date ${config.endsOn}.`)
  }
  const classes = await q.query<Row>(`select c.id, c.name, c.grade, c.period, c.active, u.display_name as teacher,
      (select count(*)::int from students s join app_users su on su.id = s.user_id and su.active where s.classroom_id = c.id) as students
    from classrooms c join app_users u on u.id = c.teacher_id order by c.grade, c.period`)
  for (const id of config.keepClassrooms) if (!classes.some(c => c.id === id)) problems.push('Step 4: a kept class no longer exists.')
  const teachers = new Set((await q.query<{ id: string }>(`select id from app_users where role in ('teacher','admin') and active`)).map(t => t.id))
  for (const c of config.newClassrooms) {
    if (UUID.test(c.teacherId) && !teachers.has(c.teacherId)) problems.push(`Step 4: the teacher for “${c.name}” is not an active staff account.`)
    if (classes.some(x => x.active && x.grade === c.grade && String(x.period).toUpperCase() === c.period)) problems.push(`Step 4: “${c.name}” uses the same grade and period as an existing class; roster import needs grade + period to be unique per class.`)
  }
  const rollover = await rolloverPreview(q, { carryXp: config.carryXp, copyObjectives: config.copyObjectives })
  const calendars = await calendarReady(q)
  const hash = createHash('sha256').update(JSON.stringify([config, rollover.season?.id ?? null])).digest('hex')
  return { config, problems, weeks, classes, rollover, calendars, hash, confirmPhrase: `START ${config.name}`.toUpperCase() }
}

/**
 * Explicit activation. Requires: administrator, a saved draft, the typed confirmation phrase, the preview hash
 * (so nothing changed since review), and a request id (replays return the first result).
 */
export async function activateQuarter(q: Queryable, user: SessionUser, input: { planId: string; requestId: string; previewHash: string; confirm: string }) {
  await admin(q, user)
  if (!UUID.test(input.planId) || !UUID.test(input.requestId)) throw new GameError('Invalid request')
  await q.query('select pg_advisory_xact_lock($1)', [404_061])
  const [done] = await q.query<{ id: string; activated_season_id: string }>(`select id, activated_season_id from quarter_plans where request_id = $1`, [input.requestId])
  if (done) return { seasonId: done.activated_season_id, replayed: true, calendars: 0, classesCreated: 0 }
  const [plan] = await q.query<{ id: string; config: unknown; status: string }>('select id, config, status from quarter_plans where id = $1 for update', [input.planId])
  if (!plan) throw new GameError('Plan not found', 404)
  if (plan.status !== 'draft') throw new GameError('This plan was already activated or cancelled.', 409)
  const preview = await previewQuarter(q, user, plan.config)
  if (preview.problems.length) throw new GameError(`Fix before activating: ${preview.problems[0]}`)
  if (preview.hash !== input.previewHash) throw new GameError('The plan or the current season changed since your preview. Review it again.', 409)
  if (input.confirm.trim().toUpperCase() !== preview.confirmPhrase) throw new GameError(`Type ${preview.confirmPhrase} to confirm.`)
  const cfg = preview.config

  let classesCreated = 0
  for (const c of cfg.newClassrooms) {
    await q.query('insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ($1,$2,$3,$2,$4)', [c.name, c.grade, c.period, c.teacherId])
    classesCreated++
  }
  const season = await startSeason(q, user, { name: cfg.name, theme: cfg.theme, startsOn: cfg.startsOn, endsOn: cfg.endsOn, copyObjectives: cfg.copyObjectives, carryXp: cfg.carryXp })
  let calendars = 0
  if (preview.calendars && preview.weeks.length === 9) {
    for (const grade of cfg.grades) {
      const config = validateCalendar({ weeks: preview.weeks, holidays: cfg.holidays, paused: cfg.automationPaused, override: null, floorOverrides: {}, bossOverrides: {}, pausedAt: cfg.automationPaused ? new Date().toISOString() : null })
      await q.query('insert into season_calendars(season_id, grade, config, updated_by) values ($1,$2,$3::jsonb,$4)', [season.id, grade, j(config), user.id])
      calendars++
    }
  }
  await q.query(`update quarter_plans set status = 'activated', activated_season_id = $2, activated_at = now(), request_id = $3, updated_at = now() where id = $1`, [plan.id, season.id, input.requestId])
  await audit(q, user.id, 'quarter.activate', 'quarter_plan', plan.id, { seasonId: season.id, previous: season.previous, calendars, classesCreated, carryXp: cfg.carryXp })
  return { seasonId: season.id, replayed: false, calendars, classesCreated }
}
