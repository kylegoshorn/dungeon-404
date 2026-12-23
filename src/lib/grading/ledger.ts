// Weekly Bell Work ledger: completion (separate from quality), attendance exceptions, makeup, responses,
// suggestions, approved grades and review flags, for the classrooms the user is authorized to see.
// Only prepared (published) sessions exist in bell_sessions, so unpublished lessons can never be "missing";
// a required activity whose window is still open is "open", not missing.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom, staffClassrooms } from '../access.ts'
import { audit, GameError, checkAchievements } from '../game/engine.ts'
import { punctualitySql } from '../bell-work/punctuality.ts'
import { completionPoints, getPolicy, type PolicyConfig } from './policy.ts'

export type LedgerFilter = {
  classroomIds?: string[]; grade?: string; period?: string; seasonId?: string; world?: number; week?: number
  studentId?: string; from?: string; to?: string
}
export type DayStatus = 'on time' | 'late' | 'makeup submitted' | 'missing' | 'open' | 'excused' | 'not required'
export type Day = {
  sessionId: string; studentId: string; date: string; week: number; lesson: string; question: string
  expectedAnswer?: string; gradingGuidance?: string; revisedExpectedAnswer?: string | null; revisedGradingGuidance?: string | null; guidanceRevision?: number; guidanceRevisedAt?: string | null; guidanceAfterWeeklyApproval?:boolean
  opensAt: string; deadline: string; closesAt: string; status: DayStatus
  responseId: string | null; original: string | null; response: string | null; revision: number; submittedAt: string | null; revisedAt: string | null
  revisions: { revision: number; response: string; submitted_at: string; status: string; deadline: string }[]
  attendance: string; technical: boolean; exceptionNote: string; makeup: boolean
  evaluation: { points: number; maxPoints: number; comment: string; revision: number | null; stale: boolean; source: string; approvedAt: string } | null
  suggestion: { score: number; maxPoints: number; flag: string | null; explanation: string; batchId: string; stale: boolean } | null
  flags: { id: string; category: string; explanation: string; source: string }[]
}
export type StudentWeek = {
  studentId: string; name: string; firstName: string | null; lastInitial: string | null; isDemo: boolean; classroomId: string; classroom: string; grade: string; period: string; seasonId: string; week: number; world: number
  required: number; submitted: number; onTime: number; late: number; makeup: number; missing: number; open: number; excused: number
  completionPct: number | null; summary: string; attendanceExceptions: number; flags: number
  days: Day[]
  approvedDailyPoints: number; approvedDailyCount: number
  /** `stale`: a response, attendance decision or daily evaluation changed after this weekly grade was approved. It must be re-approved before export. */
  weekGrade: { points: number; maxPoints: number; completion: string; comment: string; policyId: string; approvedAt: string; stale: boolean; staleReason: string } | null
}

const worldWeeks = (w: number) => [3 * w - 2, 3 * w - 1, 3 * w]

/** "4/5*": submitted (on time + late + makeup) over required; one asterisk per missing activity. */
export function completionSummary(submitted: number, required: number, missing: number, open = 0) {
  return `${submitted}/${required}${'*'.repeat(missing)}${open ? ` (${open} open)` : ''}`
}

export async function weeklyLedger(q: Queryable, user: SessionUser, f: LedgerFilter = {}): Promise<StudentWeek[]> {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required', 403)
  let ids: string[]
  if (f.classroomIds?.length) {
    // Explicit ids may include inactive (past-quarter) classrooms, still scoped to the teacher.
    for (const id of f.classroomIds) await assertClassroom(q, user, id)
    ids = f.classroomIds
  } else ids = (await staffClassrooms(q, user)).map(c => c.id as string)
  const weeks = f.week ? [f.week] : f.world ? worldWeeks(f.world) : null
  const [{ now }] = await q.query<{ now: string }>('select clock_timestamp() as now')
  const rows = await q.query(
    `select r.session_id, r.student_id, r.classroom_id, r.deadline, r.closes_at, r.disposition, r.exception_note, r.technical_problem, r.makeup_id,
            s.season_id, s.instructional_date::text as date, s.opens_at, s.snapshot, (s.snapshot->>'week')::int as week,
            gr.id as guidance_revision, gr.expected_answer as revised_expected_answer, gr.grading_guidance as revised_grading_guidance, gr.created_at as guidance_revised_at,
            coalesce(gr.created_at > e.approved_at,false) as guidance_after_daily, coalesce(gr.created_at > wgc.approved_at,false) as guidance_after_weekly,
            st.real_name, to_jsonb(st)->>'first_name' as first_name, to_jsonb(st)->>'last_initial' as last_initial, su.is_demo, c.name as classroom, c.campaign_grade as grade, c.period,
            a.id as response_id, a.original_response, a.response, a.revision, a.submitted_at, a.revised_at, ${punctualitySql()} as status,
            (select jsonb_agg(jsonb_build_object('revision',v.revision,'response',v.response,'submitted_at',v.submitted_at,'status',v.status,'deadline',v.deadline) order by v.revision)
               from bell_response_revisions v where v.response_id = a.id) as revisions,
            at.status as attendance,
            e.points, e.max_points, e.comment as eval_comment, e.evaluated_revision, e.source as eval_source, e.approved_at as eval_approved_at,
            sg.score, sg.max_points as sg_max, sg.flag_category, sg.flag_explanation, sg.batch_id, sg.response_revision as sg_revision, sg.guidance_revision as sg_guidance_revision,
            (select coalesce(jsonb_agg(jsonb_build_object('id',fl.id,'category',fl.category,'explanation',fl.explanation,'source',fl.source)), '[]'::jsonb)
               from bell_review_flags fl where fl.session_id = r.session_id and fl.student_id = r.student_id and fl.resolved_at is null) as flags
       from bell_roster r
       join bell_sessions s on s.id = r.session_id
       join students st on st.user_id = r.student_id
       join app_users su on su.id = r.student_id
       join classrooms c on c.id = r.classroom_id
       left join lateral (select id,expected_answer,grading_guidance,created_at from bell_guidance_revisions where session_id=s.id order by id desc limit 1) gr on true
       left join bell_responses a on a.session_id = r.session_id and a.student_id = r.student_id
       left join bell_attendance at on at.session_id = r.session_id and at.student_id = r.student_id
       left join bell_evaluations e on e.session_id = r.session_id and e.student_id = r.student_id
       left join bell_week_grades wgc on wgc.classroom_id=r.classroom_id and wgc.student_id=r.student_id and wgc.season_id=s.season_id and wgc.week=(s.snapshot->>'week')::int
       left join lateral (select x.*,coalesce((b.snapshot->'daily'->x.daily_id->>'guidanceRevision')::bigint,0) as guidance_revision from bell_suggestions x join grading_batches b on b.id = x.batch_id
                           where x.session_id = r.session_id and x.student_id = r.student_id order by b.created_at desc, x.imported_at desc limit 1) sg on true
      where r.classroom_id = any($1::uuid[])
        and ($2::uuid is null or s.season_id = $2)
        and ($3::int[] is null or (s.snapshot->>'week')::int = any($3::int[]))
        and ($4::uuid is null or r.student_id = $4)
        and ($5::date is null or s.instructional_date >= $5)
        and ($6::date is null or s.instructional_date <= $6)
        and ($7::text is null or c.campaign_grade = $7)
        and ($8::text is null or c.period = $8)
      order by c.campaign_grade, c.period, st.real_name, s.instructional_date`,
    [ids, f.seasonId ?? null, weeks, f.studentId ?? null, f.from ?? null, f.to ?? null, f.grade ?? null, f.period ?? null])

  const weekGrades = await q.query(
    `select * from bell_week_grades where classroom_id = any($1::uuid[]) and ($2::uuid is null or season_id = $2)`, [ids, f.seasonId ?? null])
  const gradeKey = (c: string, s: string, w: number, st: string) => `${c}|${s}|${w}|${st}`
  const grades = new Map(weekGrades.map(g => [gradeKey(g.classroom_id, g.season_id, g.week, g.student_id), g]))

  const groups = new Map<string, StudentWeek>()
  const nowMs = Date.parse(now)
  for (const r of rows) {
    const key = gradeKey(r.classroom_id, r.season_id, r.week, r.student_id)
    let g = groups.get(key)
    if (!g) {
      const wg = grades.get(key)
      g = { studentId: r.student_id, name: r.real_name, firstName: r.first_name ?? null, lastInitial: r.last_initial ?? null, isDemo: Boolean(r.is_demo), classroomId: r.classroom_id, classroom: r.classroom, grade: r.grade, period: r.period,
        seasonId: r.season_id, week: r.week, world: Math.ceil(r.week / 3), required: 0, submitted: 0, onTime: 0, late: 0, makeup: 0, missing: 0, open: 0, excused: 0,
        completionPct: null, summary: '', attendanceExceptions: 0, flags: 0, days: [], approvedDailyPoints: 0, approvedDailyCount: 0,
        weekGrade: wg ? { points: Number(wg.points), maxPoints: Number(wg.max_points), completion: wg.completion, comment: wg.comment, policyId: wg.policy_id, approvedAt: new Date(wg.approved_at).toISOString(), stale: false, staleReason: '' } : null }
      groups.set(key, g)
    }
    const status: DayStatus = r.disposition !== 'required' ? (r.disposition as DayStatus)
      : r.status ? r.status
      : nowMs <= Date.parse(r.closes_at) ? 'open' : 'missing'
    const revision = r.revision ?? 0
    const day: Day = {
      sessionId: r.session_id, studentId: r.student_id, date: r.date, week: r.week, lesson: r.snapshot?.title ?? '', question: r.snapshot?.body?.bellWork ?? '',
      expectedAnswer: r.snapshot?.body?.expectedAnswer ?? '', gradingGuidance: r.snapshot?.body?.gradingGuidance ?? '',
      revisedExpectedAnswer:r.revised_expected_answer??null,revisedGradingGuidance:r.revised_grading_guidance??null,guidanceRevision:Number(r.guidance_revision??0),guidanceRevisedAt:r.guidance_revised_at?new Date(r.guidance_revised_at).toISOString():null,guidanceAfterWeeklyApproval:Boolean(r.guidance_after_weekly),
      opensAt: new Date(r.opens_at).toISOString(), deadline: new Date(r.deadline).toISOString(), closesAt: new Date(r.closes_at).toISOString(), status,
      responseId: r.response_id, original: r.original_response, response: r.response, revision, submittedAt: r.submitted_at ? new Date(r.submitted_at).toISOString() : null,
      revisedAt: r.revised_at ? new Date(r.revised_at).toISOString() : null, revisions: r.revisions ?? [],
      attendance: r.attendance ?? 'unconfirmed', technical: Boolean(r.technical_problem), exceptionNote: r.exception_note ?? '', makeup: Boolean(r.makeup_id),
      evaluation: r.points == null ? null : { points: Number(r.points), maxPoints: Number(r.max_points), comment: r.eval_comment, revision: r.evaluated_revision, stale: (r.evaluated_revision ?? 0) !== revision || Boolean(r.guidance_after_daily), source: r.eval_source, approvedAt: new Date(r.eval_approved_at).toISOString() },
      suggestion: r.score == null ? null : { score: Number(r.score), maxPoints: Number(r.sg_max), flag: r.flag_category, explanation: r.flag_explanation, batchId: r.batch_id, stale: (r.sg_revision ?? 0) !== revision || Number(r.sg_guidance_revision??0)!==Number(r.guidance_revision??0) },
      flags: r.flags ?? [],
    }
    g.days.push(day)
    if (status === 'excused' || status === 'not required') g.excused++
    else {
      g.required++
      if (status === 'on time') { g.onTime++; g.submitted++ }
      else if (status === 'late') { g.late++; g.submitted++ }
      else if (status === 'makeup submitted') { g.makeup++; g.submitted++ }
      else if (status === 'missing') g.missing++
      else g.open++
    }
    if (['absent', 'late arrival'].includes(day.attendance) || day.technical || day.exceptionNote) g.attendanceExceptions++
    g.flags += day.flags.length + (day.suggestion?.flag ? 1 : 0)
    if (day.evaluation) { g.approvedDailyPoints += day.evaluation.points; g.approvedDailyCount++ }
  }
  for (const g of groups.values()) {
    g.completionPct = g.required ? Math.round((g.submitted / g.required) * 1000) / 10 : null
    g.summary = completionSummary(g.submitted, g.required, g.missing, g.open)
    const wg = g.weekGrade
    if (wg) {
      const after = (t: string | null | undefined) => !!t && Date.parse(t) > Date.parse(wg.approvedAt)
      const reason = wg.completion !== g.summary ? `completion changed from ${wg.completion} to ${g.summary}`
        : g.days.some(d => d.evaluation?.stale) ? 'a response or grading guidance changed after its daily evaluation'
        : g.days.some(d => d.guidanceAfterWeeklyApproval) ? 'grading guidance changed after weekly approval'
        : g.days.some(d => after(d.revisedAt) || after(d.submittedAt)) ? 'a response was submitted or revised after weekly approval'
        : g.days.some(d => after(d.evaluation?.approvedAt)) ? 'a daily evaluation changed after weekly approval'
        : ''
      wg.stale = Boolean(reason); wg.staleReason = reason
    }
  }
  return [...groups.values()]
}

/** Completion-based weekly suggestion under a policy: sum of daily completion points, capped by the weekly max. */
export function suggestedWeek(g: StudentWeek, c: PolicyConfig) {
  let points = 0, denom = 0, undecided = 0
  for (const d of g.days) {
    if (d.status === 'open') { undecided++; continue }
    const isExcused = d.status === 'excused' || d.status === 'not required'
    if (isExcused && c.excused === 'exclude from denominator') continue
    denom++
    const p = completionPoints(c, isExcused ? 'excused' : d.status)
    if (p == null) undecided++
    else points += p
  }
  const max = c.weeklyMax ?? c.dailyPoints * denom
  return { points: Math.min(points, max || points), maxPoints: max, undecided }
}

async function rosterScope(q: Queryable, user: SessionUser, sessionId: string, studentId: string) {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required', 403)
  const [r] = await q.query('select r.*, s.season_id from bell_roster r join bell_sessions s on s.id = r.session_id where r.session_id = $1 and r.student_id = $2', [sessionId, studentId])
  if (!r) throw new GameError('Bell Work record not found', 404)
  await assertClassroom(q, user, r.classroom_id)
  return r
}

/** Teacher-approved daily evaluation (manual or accepting a suggestion). Never touches the response. */
export async function approveDaily(q: Queryable, user: SessionUser, input: { sessionId: string; studentId: string; policyId: string; points: number; comment?: string; source?: 'manual' | 'suggestion accepted' }) {
  await rosterScope(q, user, input.sessionId, input.studentId)
  const policy = await getPolicy(q, user, input.policyId)
  const points = Number(input.points)
  if (!Number.isFinite(points) || points < 0 || points > policy.config.dailyPoints) throw new GameError(`Points must be between 0 and ${policy.config.dailyPoints}`)
  const comment = String(input.comment ?? '').slice(0, 1000)
  const [resp] = await q.query<{ revision: number }>('select revision from bell_responses where session_id = $1 and student_id = $2', [input.sessionId, input.studentId])
  const [before] = await q.query('select points, comment, policy_id from bell_evaluations where session_id = $1 and student_id = $2', [input.sessionId, input.studentId])
  await q.query(
    `insert into bell_evaluations(session_id, student_id, policy_id, points, max_points, evaluated_revision, comment, source, approved_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     on conflict (session_id, student_id) do update set policy_id = excluded.policy_id, points = excluded.points, max_points = excluded.max_points,
       evaluated_revision = excluded.evaluated_revision, comment = excluded.comment, source = excluded.source, approved_by = excluded.approved_by, approved_at = clock_timestamp()`,
    [input.sessionId, input.studentId, policy.id, points, policy.config.dailyPoints, resp?.revision ?? null, comment, input.source ?? 'manual', user.id])
  await audit(q, user.id, 'grading.daily', 'bell-session', input.sessionId, { studentId: input.studentId, points, before: before ?? null })
  await checkAchievements(q, input.studentId, ['bell-work'])
  return { points, maxPoints: policy.config.dailyPoints }
}

/** Teacher-approved weekly grade. Refused while any required activity in the week is still open. */
export async function approveWeek(q: Queryable, user: SessionUser, input: { classroomId: string; seasonId: string; week: number; studentId: string; policyId: string; points: number; comment?: string }) {
  await assertClassroom(q, user, input.classroomId)
  const policy = await getPolicy(q, user, input.policyId)
  const [g] = await weeklyLedger(q, user, { classroomIds: [input.classroomId], seasonId: input.seasonId, week: input.week, studentId: input.studentId })
  if (!g) throw new GameError('No Bell Work for that student and week')
  if (g.open) throw new GameError('Some activities this week are still open. Approve after they close.')
  const revised = g.days.filter(d => d.evaluation?.stale)
  if (revised.length) throw new GameError(`Re-approve the daily evaluation${revised.length > 1 ? 's' : ''} first (${revised.map(d => d.date).join(', ')}): a response or grading guidance changed after approval.`)
  const sug = suggestedWeek(g, policy.config)
  const max = sug.maxPoints
  const points = Number(input.points)
  if (!(max > 0)) throw new GameError('This week has no gradable activities under the policy')
  if (!Number.isFinite(points) || points < 0 || points > max) throw new GameError(`Points must be between 0 and ${max}`)
  const [before] = await q.query('select points, comment from bell_week_grades where classroom_id=$1 and season_id=$2 and week=$3 and student_id=$4', [input.classroomId, input.seasonId, input.week, input.studentId])
  await q.query(
    `insert into bell_week_grades(classroom_id, season_id, week, student_id, policy_id, points, max_points, completion, comment, approved_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (classroom_id, season_id, week, student_id) do update set policy_id = excluded.policy_id, points = excluded.points, max_points = excluded.max_points,
       completion = excluded.completion, comment = excluded.comment, approved_by = excluded.approved_by, approved_at = clock_timestamp()`,
    [input.classroomId, input.seasonId, input.week, input.studentId, policy.id, points, max, g.summary, String(input.comment ?? '').slice(0, 1000), user.id])
  await audit(q, user.id, 'grading.week', 'student', input.studentId, { classroomId: input.classroomId, week: input.week, points, maxPoints: max, before: before ?? null })
  await checkAchievements(q, input.studentId, ['bell-work'])
  return { points, maxPoints: max, completion: g.summary }
}

export async function addFlag(q: Queryable, user: SessionUser, input: { sessionId: string; studentId: string; category: string; explanation?: string }) {
  await rosterScope(q, user, input.sessionId, input.studentId)
  const [row] = await q.query(`insert into bell_review_flags(session_id, student_id, category, explanation, source, created_by) values ($1,$2,$3,$4,'teacher',$5) returning id`,
    [input.sessionId, input.studentId, input.category, String(input.explanation ?? '').slice(0, 1000), user.id])
  await audit(q, user.id, 'grading.flag', 'bell-session', input.sessionId, { studentId: input.studentId, category: input.category })
  return row
}

export async function resolveFlag(q: Queryable, user: SessionUser, flagId: string) {
  const [f] = await q.query('select session_id, student_id from bell_review_flags where id = $1', [flagId])
  if (!f) throw new GameError('Flag not found', 404)
  await rosterScope(q, user, f.session_id, f.student_id)
  await q.query('update bell_review_flags set resolved_at = clock_timestamp(), resolved_by = $2 where id = $1 and resolved_at is null', [flagId, user.id])
  await audit(q, user.id, 'grading.flag-resolved', 'bell-session', f.session_id, { flagId })
  await checkAchievements(q, f.student_id, ['bell-work'])
}
