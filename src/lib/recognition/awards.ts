// Sprint 12 · Weekly student awards. Isolated module: no 'server-only' import so tests can run it.
// XP bonuses go through the existing engine (awardXp / undoXp) so thresholds, level rewards and the
// economy are unchanged. Every grant is idempotent by request id; every change is audited.
import { createHash } from 'node:crypto'
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom, assertStudents } from '../access.ts'
import { audit, awardXp, undoXp, getConfig, activeSeasonId, GameError } from '../game/engine.ts'
import { classroomQuiet } from '../classroom-presentation.ts'
import { schoolDate } from '../season/calendar.ts'
import { recognitionLine, fillLine } from './hall-lines.ts'

export const AWARD_CATEGORIES = [
  { id: 'effort', label: 'Exceptional effort', title: 'Employee of the Week' },
  { id: 'creativity', label: 'Creativity', title: 'Creative Department Alert' },
  { id: 'improvement', label: 'Improvement', title: 'Unexpected Protagonist' },
  { id: 'collaboration', label: 'Collaboration', title: 'Teamwork Protocol' },
  { id: 'problem-solving', label: 'Problem-solving', title: 'Ticket Closed' },
  { id: 'contribution', label: 'Positive classroom contribution', title: 'Morale Department Hero' },
  { id: 'academic', label: 'Academic accomplishment', title: 'Department of Excessive Competence' },
  { id: 'custom', label: 'Custom award', title: 'Certified Legend' },
] as const
export type AwardCategory = (typeof AWARD_CATEGORIES)[number]['id']
/** Categories that can describe a struggle. Never celebrated publicly; Hall shows only the title. */
export const PRIVATE_CATEGORIES = new Set<string>(['improvement', 'academic'])

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/

export async function recognitionReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>("select to_regclass('public.weekly_awards') is not null as ok")
  return Boolean(r?.ok)
}
export const MIGRATION_NOTICE = 'Recognition tools need migration 050_hall_of_legends.sql, which is prepared locally and awaits approval for this database.'

async function requireReady(q: Queryable) {
  if (!(await recognitionReady(q))) throw new GameError(MIGRATION_NOTICE)
}
export function assertStaff(user: SessionUser) {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required', 403)
}

/** Monday (school time zone) of the week containing `now`, as YYYY-MM-DD. */
export function weekOf(now: Date = new Date()) {
  const today = schoolDate(now)
  const d = new Date(today + 'T12:00:00Z')
  const back = (d.getUTCDay() + 6) % 7
  return new Date(d.getTime() - back * 86400000).toISOString().slice(0, 10)
}
export function defaultWeekLabel(weekStart: string) {
  const d = new Date(weekStart + 'T12:00:00Z')
  return 'Week of ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
/** Per-student idempotency key derived from one form submission. */
export function childRequestId(requestId: string, studentId: string) {
  const h = createHash('sha256').update(`award:${requestId}:${studentId}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

async function bonusCap(q: Queryable) {
  return (await getConfig(q)).maxCustomXp
}

export type GrantInput = {
  studentIds: string[]
  category: string
  title?: string
  detail?: string
  xpBonus?: number
  weekStart?: string
  weekLabel?: string
  publishOn?: string | null
  hallVisible?: boolean
  requestId: string
  recommendationKey?: string | null
}

export async function grantAwards(q: Queryable, user: SessionUser, input: GrantInput) {
  assertStaff(user)
  await requireReady(q)
  if (!UUID.test(input.requestId)) throw new GameError('Invalid request')
  const cat = AWARD_CATEGORIES.find(c => c.id === input.category)
  if (!cat) throw new GameError('Choose an award category')
  const title = clean(input.title, 60) || cat.title
  if (title.length < 2) throw new GameError('Award title is too short')
  const detail = clean(input.detail, 220)
  const cap = await bonusCap(q)
  const xpBonus = Math.trunc(Number(input.xpBonus ?? 0))
  if (!Number.isFinite(xpBonus) || xpBonus < 0 || xpBonus > cap) throw new GameError(`XP bonus must be between 0 and ${cap}`)
  const weekStart = input.weekStart && DATE.test(input.weekStart) ? weekOf(new Date(input.weekStart + 'T12:00:00Z')) : weekOf()
  const weekLabel = clean(input.weekLabel, 40) || defaultWeekLabel(weekStart)
  if (weekLabel.length < 2) throw new GameError('Week label is too short')
  const today = schoolDate(new Date())
  const publishOn = input.publishOn && DATE.test(input.publishOn) && input.publishOn > today ? input.publishOn : null
  const ids = await assertStudents(q, user, input.studentIds)
  if (ids.length > 40) throw new GameError('Award up to 40 crawlers at once')
  const season = await activeSeasonId(q)
  const results: { studentId: string; awardId: string; duplicate: boolean; status: string }[] = []
  for (const sid of ids) {
    const rid = ids.length === 1 ? input.requestId : childRequestId(input.requestId, sid)
    await q.query("select pg_advisory_xact_lock(hashtextextended('award-request:' || $1::text,0))", [rid])
    const [dup] = await q.query<Row>('select id, status from weekly_awards where request_id = $1', [rid])
    if (dup) { results.push({ studentId: sid, awardId: dup.id, duplicate: true, status: dup.status }); continue }
    const [same] = await q.query<Row>(`select id from weekly_awards where student_id=$1 and week_start=$2 and lower(title)=lower($3) and status<>'revoked'`, [sid, weekStart, title])
    if (same) throw new GameError(`That crawler already has "${title}" for this week`)
    const [{ classroom_id }] = await q.query<{ classroom_id: string }>('select classroom_id from students where user_id=$1', [sid])
    const [row] = await q.query<Row>(`insert into weekly_awards(classroom_id, student_id, category, title, detail, week_start, week_label, season_id, xp_bonus, status, publish_on, hall_visible, recommendation_key, request_id, awarded_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,
      [classroom_id, sid, cat.id, title, detail, weekStart, weekLabel, season, xpBonus, publishOn ? 'draft' : 'active', publishOn, input.hallVisible !== false && !PRIVATE_CATEGORIES.has(cat.id), clean(input.recommendationKey, 120) || null, rid, user.id])
    await audit(q, user.id, 'weekly_award.create', 'weekly_award', row.id, { student_id: sid, title, category: cat.id, xp_bonus: xpBonus, week_start: weekStart, publish_on: publishOn, recommendation_key: row.recommendation_key })
    if (!publishOn) await publish(q, row, user.id)
    results.push({ studentId: sid, awardId: row.id, duplicate: false, status: publishOn ? 'draft' : 'active' })
  }
  return results
}

/** Grants XP (once) and notifies. Called for immediate awards and when a scheduled draft is released. */
async function publish(q: Queryable, award: Row, actorId: string) {
  if (award.xp_bonus > 0 && !award.xp_event_id) {
    const r = await awardXp(q, { studentId: award.student_id, delta: award.xp_bonus, reason: `Weekly Award: ${award.title}`, category: 'weekly-award', actorId, requestId: award.request_id })
    const [ev] = await q.query<{ id: string }>('select id::text as id from xp_events where request_id=$1', [award.request_id])
    if (ev) await q.query('update weekly_awards set xp_event_id=$2::bigint where id=$1', [award.id, ev.id])
    void r
  }
  await notify(q, award)
}

/** Private H.A.L.L. notification always; a public gamer-tag celebration only when every privacy gate allows. */
export async function notify(q: Queryable, award: Row) {
  const [s] = await q.query<Row>(`select s.crawler_name, s.classroom_id, c.celebrations_enabled from students s join classrooms c on c.id=s.classroom_id where s.user_id=$1`, [award.student_id])
  if (!s) return { public: false }
  const line = recognitionLine(award.category, award.id)
  const body = `${fillLine(line.body, s.crawler_name)} Award: “${award.title}”.${award.xp_bonus > 0 ? ` Bonus: +${award.xp_bonus} XP.` : ''}`
  await q.query(`insert into announcements(student_id, classroom_id, kind, headline, body, expression, payload, is_public) values ($1,$2,'weekly-award',$3,$4,$5,$6::jsonb,false)`,
    [award.student_id, s.classroom_id, line.headline, body.slice(0, 600), line.expression, JSON.stringify({ awardId: award.id, line: line.id })])
  const pub = await publicCelebrationAllowed(q, award, s)
  if (pub) {
    await q.query(`insert into announcements(classroom_id, kind, headline, body, expression, payload, is_public) values ($1,'weekly-award',$2,$3,$4,$5::jsonb,true)`,
      [s.classroom_id, line.headline, `${fillLine(line.body, s.crawler_name)}`.slice(0, 600), line.expression, JSON.stringify({ awardId: award.id, line: line.id })])
  }
  return { public: pub }
}

export async function publicCelebrationAllowed(q: Queryable, award: Row, s: Row) {
  if (!s.celebrations_enabled || !award.hall_visible || PRIVATE_CATEGORIES.has(award.category)) return false
  if (await classroomQuiet(q, s.classroom_id)) return false
  const [set] = await q.query<Row>('select hall_enabled from recognition_settings where classroom_id=$1', [s.classroom_id])
  if (!set?.hall_enabled) return false
  const [pref] = await q.query<Row>('select hide_from_hall from recognition_prefs where student_id=$1', [award.student_id])
  return !pref?.hide_from_hall
}

async function loadAward(q: Queryable, user: SessionUser, id: string) {
  assertStaff(user)
  await requireReady(q)
  if (!UUID.test(id)) throw new GameError('Invalid award')
  const [a] = await q.query<Row>('select * from weekly_awards where id=$1 for update', [id])
  if (!a) throw new GameError('Award not found', 404)
  await assertClassroom(q, user, a.classroom_id)
  return a
}

/** Release scheduled drafts whose publish date has arrived (teacher-initiated; no external scheduler). */
export async function publishDueAwards(q: Queryable, user: SessionUser, classroomId: string, now = new Date()) {
  assertStaff(user)
  await requireReady(q)
  await assertClassroom(q, user, classroomId)
  const due = await q.query<Row>(`select * from weekly_awards where classroom_id=$1 and status='draft' and (publish_on is null or publish_on <= $2::date) for update`, [classroomId, schoolDate(now)])
  for (const a of due) {
    await q.query("update weekly_awards set status='active', awarded_at=now(), updated_at=now() where id=$1", [a.id])
    await publish(q, { ...a, status: 'active' }, user.id)
    await audit(q, user.id, 'weekly_award.publish', 'weekly_award', a.id, { student_id: a.student_id })
  }
  return { published: due.length }
}

export async function publishAward(q: Queryable, user: SessionUser, id: string) {
  const a = await loadAward(q, user, id)
  if (a.status !== 'draft') throw new GameError('Only scheduled drafts can be published')
  await q.query("update weekly_awards set status='active', awarded_at=now(), updated_at=now() where id=$1", [a.id])
  await publish(q, { ...a, status: 'active' }, user.id)
  await audit(q, user.id, 'weekly_award.publish', 'weekly_award', a.id, { student_id: a.student_id })
  return { ok: true }
}

export type Correction = { title?: string; detail?: string; category?: string; xpBonus?: number; hallVisible?: boolean; featured?: boolean; weekLabel?: string }

/** Corrects text/visibility in place; an XP change reverses the original event and grants the new amount once. */
export async function correctAward(q: Queryable, user: SessionUser, id: string, patch: Correction) {
  const a = await loadAward(q, user, id)
  if (a.status === 'revoked') throw new GameError('Revoked awards cannot be corrected')
  const next = {
    title: patch.title !== undefined ? clean(patch.title, 60) : a.title,
    detail: patch.detail !== undefined ? clean(patch.detail, 220) : a.detail,
    category: patch.category ?? a.category,
    xp_bonus: patch.xpBonus !== undefined ? Math.trunc(Number(patch.xpBonus)) : a.xp_bonus,
    hall_visible: patch.hallVisible ?? a.hall_visible,
    featured: patch.featured ?? a.featured,
    week_label: patch.weekLabel !== undefined ? clean(patch.weekLabel, 40) : a.week_label,
  }
  if (next.title.length < 2) throw new GameError('Award title is too short')
  if (next.week_label.length < 2) throw new GameError('Week label is too short')
  if (!AWARD_CATEGORIES.some(c => c.id === next.category)) throw new GameError('Choose an award category')
  const cap = await bonusCap(q)
  if (!Number.isFinite(next.xp_bonus) || next.xp_bonus < 0 || next.xp_bonus > cap) throw new GameError(`XP bonus must be between 0 and ${cap}`)
  if (PRIVATE_CATEGORIES.has(next.category)) next.hall_visible = false
  const [clash] = await q.query(`select 1 from weekly_awards where id<>$1 and student_id=$2 and week_start=$3 and lower(title)=lower($4) and status<>'revoked'`, [a.id, a.student_id, a.week_start, next.title])
  if (clash) throw new GameError(`That crawler already has "${next.title}" for this week`)
  let xpEventId = a.xp_event_id
  if (next.xp_bonus !== a.xp_bonus && a.status === 'active') {
    if (a.xp_event_id) {
      const [ev] = await q.query<Row>('select undone_at from xp_events where id=$1::bigint', [a.xp_event_id])
      if (ev && !ev.undone_at) await undoXp(q, String(a.xp_event_id), user.id)
      xpEventId = null
    }
    if (next.xp_bonus > 0) {
      const [{ n }] = await q.query<{ n: number }>("select count(*)::int as n from audit_log where action='weekly_award.correct' and entity_id=$1", [a.id])
      const rid = childRequestId(a.request_id, `correction-${n + 1}`)
      await awardXp(q, { studentId: a.student_id, delta: next.xp_bonus, reason: `Weekly Award: ${next.title} (corrected)`, category: 'weekly-award', actorId: user.id, requestId: rid })
      const [ev] = await q.query<{ id: string }>('select id::text as id from xp_events where request_id=$1', [rid])
      xpEventId = ev?.id ?? null
    }
  }
  await q.query(`update weekly_awards set title=$2, detail=$3, category=$4, xp_bonus=$5, hall_visible=$6, featured=$7, week_label=$8, xp_event_id=$9::bigint, updated_at=now() where id=$1`,
    [a.id, next.title, next.detail, next.category, next.xp_bonus, next.hall_visible, next.featured, next.week_label, xpEventId])
  const before = { title: a.title, detail: a.detail, category: a.category, xp_bonus: a.xp_bonus, hall_visible: a.hall_visible, featured: a.featured, week_label: a.week_label }
  await audit(q, user.id, 'weekly_award.correct', 'weekly_award', a.id, { student_id: a.student_id, before, after: next })
  return { ok: true, xpEventId }
}

/** Undo: reverses any XP, withdraws unseen notifications, keeps the row for audit history. */
export async function revokeAward(q: Queryable, user: SessionUser, id: string, reason = '') {
  const a = await loadAward(q, user, id)
  if (a.status === 'revoked') throw new GameError('That award was already revoked')
  if (a.xp_event_id) {
    const [ev] = await q.query<Row>('select undone_at from xp_events where id=$1::bigint', [a.xp_event_id])
    if (ev && !ev.undone_at) await undoXp(q, String(a.xp_event_id), user.id)
  }
  await q.query(`delete from announcements where kind='weekly-award' and payload->>'awardId'=$1 and (is_public or seen_at is null)`, [a.id])
  await q.query(`update weekly_awards set status='revoked', revoked_by=$2, revoked_at=now(), revoke_reason=$3, updated_at=now() where id=$1`, [a.id, user.id, clean(reason, 200) || null])
  await audit(q, user.id, 'weekly_award.revoke', 'weekly_award', a.id, { student_id: a.student_id, title: a.title, xp_bonus: a.xp_bonus, reason: clean(reason, 200) })
  return { ok: true }
}

/** Teacher view (real names allowed: staff only). */
export async function teacherAwards(q: Queryable, user: SessionUser, classroomId: string, limit = 80) {
  assertStaff(user)
  await assertClassroom(q, user, classroomId)
  if (!(await recognitionReady(q))) return null
  return q.query<Row>(`select a.id, a.student_id, a.category, a.title, a.detail, a.week_start::text as week_start, a.week_label, a.xp_bonus, a.status,
      a.publish_on::text as publish_on, a.hall_visible, a.featured, a.awarded_at, a.revoked_at, a.revoke_reason, s.crawler_name, s.real_name
    from weekly_awards a join students s on s.user_id=a.student_id where a.classroom_id=$1 order by a.week_start desc, a.awarded_at desc limit $2`, [classroomId, Math.min(200, limit)])
}

/** A student's own awards (all categories, including private ones). */
export async function myAwards(q: Queryable, studentId: string) {
  if (!(await recognitionReady(q))) return null
  return q.query<Row>(`select id, category, title, detail, week_label, week_start::text as week_start, xp_bonus, awarded_at from weekly_awards
    where student_id=$1 and status='active' order by week_start desc, awarded_at desc limit 60`, [studentId])
}

export async function awardHistory(q: Queryable, user: SessionUser, awardId: string) {
  const a = await loadAward(q, user, awardId)
  return q.query<Row>(`select action, metadata, created_at from audit_log where entity_type='weekly_award' and entity_id=$1 order by created_at`, [a.id])
}

/** Hide one recommendation for this classroom (keys include the week, so it can return next week). */
export async function dismissRecommendation(q: Queryable, user: SessionUser, classroomId: string, key: string) {
  assertStaff(user)
  await requireReady(q)
  await assertClassroom(q, user, classroomId)
  const k = clean(key, 120)
  if (!/^[a-z-]+:[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}$/.test(k)) throw new GameError('Invalid suggestion')
  await q.query('insert into recognition_dismissals(classroom_id, recommendation_key, dismissed_by) values ($1,$2,$3) on conflict do nothing', [classroomId, k, user.id])
  await audit(q, user.id, 'recognition.dismiss', 'classroom', classroomId, { key: k })
  return { ok: true }
}
