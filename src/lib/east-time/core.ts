// East Time team portal: a daily self-report form for students, a read-only portal for each team's
// core teachers, and one short daily notification per team (counts + a sign-in link, no student data).
//
// Deliberately small: no XP, grades, attendance, Bell Work, characters or PDFs. Every read and write
// checks authorization on the server (owner teacher / admin manage; team_teacher reads only the
// teams they are explicitly assigned to; a student writes only their own report).
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError, audit } from '../game/engine.ts'
import { hashSecretAsync, tempPassword } from '../secrets.ts'
import { markSixDigit, prepareNewPins, type PreparedPin } from '../security/pin-policy.ts'
import { lockStudentAccounts, lockUserRow } from '../security/login-locks.ts'
import { schoolDate, validDate, SCHOOL_ZONE } from '../season/calendar.ts'
import { cleanFirstName, cleanLastInitial, demoNameParts } from '../identity.ts'
import { notificationText } from './email.ts'
export { notificationText, longDate } from './email.ts'

export const SUBJECTS = ['Math', 'English/Language Arts', 'Science', 'Social Studies', 'Other'] as const
export const CORE_SUBJECTS = ['Math', 'English/Language Arts', 'Science', 'Social Studies'] as const
export const PROGRESS = ['Completed my work', 'Made progress', 'Attempted my work but got stuck', 'Did not complete work', 'Already caught up'] as const
export const ASSISTANCE = ['No assistance needed', 'Requested and received assistance', 'Requested assistance but did not receive it', 'Needed assistance but did not ask'] as const
export const UNCERTAIN_AFTER_MIN = 30
const MAX_TEXT = 2000

export type Team = {
  id: string; owner_id: string; name: string; active: boolean; weekdays: number[]; holidays: string[]
  report_deadline: string; notify_time: string; copy_owner: boolean; email_enabled: boolean
}

export async function eastTimeReady(q: Queryable) {
  const [r] = await q.query<{ n: number }>("select count(*)::int as n from information_schema.tables where table_name = 'east_time_reports'")
  return (r?.n ?? 0) > 0
}

// ── Dates ─────────────────────────────────────────────────────────────────────────────────────────
/** Minutes after local midnight in the school time zone. */
export function schoolMinutes(now: Date) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: SCHOOL_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const v = Object.fromEntries(p.map(x => [x.type, x.value]))
  return Number(v.hour) * 60 + Number(v.minute)
}
const toMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export function isoWeekday(date: string) { const d = new Date(date + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d }
export function isInstructional(team: Pick<Team, 'weekdays' | 'holidays'>, date: string) {
  return team.weekdays.map(Number).includes(isoWeekday(date)) && !team.holidays.map(String).includes(date)
}
export function formatSchoolTime(ts: string | Date) {
  return new Date(ts).toLocaleString('en-US', { timeZone: SCHOOL_ZONE, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })
}

const TEAM_COLS = `t.id, t.owner_id, t.name, t.active, t.weekdays::int[] as weekdays, t.holidays::text[] as holidays,
  to_char(t.report_deadline, 'HH24:MI') as report_deadline, to_char(t.notify_time, 'HH24:MI') as notify_time, t.copy_owner, t.email_enabled`

// ── Authorization ─────────────────────────────────────────────────────────────────────────────────
const isManager = (u: SessionUser) => u.role === 'teacher' || u.role === 'admin'

/** A team the signed-in staff member may manage (owner or administrator). */
export async function managedTeam(q: Queryable, user: SessionUser, teamId: string) {
  if (!isManager(user)) throw new GameError('Not authorized', 403)
  if (!/^[0-9a-f-]{36}$/i.test(teamId)) throw new GameError('Team not found', 404)
  const [t] = await q.query<Team>(`select ${TEAM_COLS} from east_time_teams t where t.id = $1 and ($2 or t.owner_id = $3)`, [teamId, user.role === 'admin', user.id])
  if (!t) throw new GameError('Team not found', 404)
  return t
}

/** Teams the user may read in the portal. Core teachers see only teams they are assigned to. */
export async function viewableTeams(q: Queryable, user: SessionUser) {
  if (user.role === 'team_teacher') return q.query<Team>(
    `select distinct ${TEAM_COLS} from east_time_teams t join east_time_team_teachers tt on tt.team_id = t.id
     join east_time_teachers e on e.id = tt.teacher_id where e.user_id = $1 and t.active order by t.name`, [user.id])
  if (isManager(user)) return q.query<Team>(`select ${TEAM_COLS} from east_time_teams t where ($1 or t.owner_id = $2) order by t.active desc, t.name`, [user.role === 'admin', user.id])
  return []
}
export async function viewableTeam(q: Queryable, user: SessionUser, teamId: string) {
  const t = (await viewableTeams(q, user)).find(x => x.id === teamId)
  if (!t) throw new GameError('Team not found', 404)
  return t
}

/** Only internal portal paths are accepted as a post-sign-in destination. */
export function safeNext(next: string | null | undefined) {
  if (!next) return null
  const m = /^\/east-time\/portal(?:\?team=([0-9a-f-]{36})(?:&date=(\d{4}-\d{2}-\d{2}))?)?$/i.exec(next)
  if (!m) return null
  if (m[2] && !validDate(m[2])) return null
  return next
}

// ── Team configuration (owner) ────────────────────────────────────────────────────────────────────
function cleanName(v: unknown, what: string, max = 60) {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim()
  if (s.length < 2 || s.length > max) throw new GameError(`${what} must be 2–${max} characters`)
  return s
}
function hhmm(v: unknown, what: string) {
  const s = String(v ?? '').trim()
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new GameError(`${what} must be a time like 15:45`)
  return s
}

export async function createTeam(q: Queryable, user: SessionUser, name: unknown) {
  if (!isManager(user)) throw new GameError('Not authorized', 403)
  const n = cleanName(name, 'Team name')
  const [dup] = await q.query('select 1 from east_time_teams where owner_id = $1 and lower(name) = lower($2)', [user.id, n])
  if (dup) throw new GameError('You already have a team with that name')
  const [t] = await q.query<{ id: string }>('insert into east_time_teams(owner_id, name) values ($1,$2) returning id', [user.id, n])
  await audit(q, user.id, 'east_time.team.create', 'east_time_team', t.id, { name: n })
  return t.id
}

export async function updateTeam(q: Queryable, user: SessionUser, teamId: string, input: { name?: unknown; weekdays?: unknown; holidays?: unknown; deadline?: unknown; notifyTime?: unknown; copyOwner?: unknown; emailEnabled?: unknown; active?: unknown }) {
  const t = await managedTeam(q, user, teamId)
  const weekdays = [...new Set(String(input.weekdays ?? '1,2,3,4,5').split(/[\s,]+/).filter(Boolean).map(Number))].sort()
  if (!weekdays.length || weekdays.some(d => !Number.isInteger(d) || d < 1 || d > 7)) throw new GameError('Choose at least one instructional weekday')
  const holidays = [...new Set(String(input.holidays ?? '').split(/[\s,]+/).filter(Boolean))].sort()
  if (holidays.length > 120 || holidays.some(d => !validDate(d))) throw new GameError('Holidays must be dates like 2027-01-18, separated by commas or spaces')
  const deadline = hhmm(input.deadline, 'Report deadline'), notify = hhmm(input.notifyTime, 'Notification time')
  if (toMinutes(notify) < toMinutes(deadline)) throw new GameError('Send the notification at or after the report deadline')
  const name = input.name === undefined ? t.name : cleanName(input.name, 'Team name')
  await q.query(`update east_time_teams set name = $2, weekdays = $3::smallint[], holidays = $4::date[], report_deadline = $5::time, notify_time = $6::time,
    copy_owner = $7, email_enabled = $8, active = $9 where id = $1`,
    [t.id, name, weekdays, holidays, deadline, notify, !!input.copyOwner, !!input.emailEnabled, input.active === undefined ? t.active : !!input.active])
  await audit(q, user.id, 'east_time.team.update', 'east_time_team', t.id, { weekdays, holidays: holidays.length, deadline, notify, emailEnabled: !!input.emailEnabled })
}

async function mailConfig(q: Queryable) {
  const [m] = await q.query<{ enabled: boolean; district_approved: boolean; allowed_domain: string | null; approved_note: string | null }>('select enabled, district_approved, allowed_domain, approved_note from east_time_mail where id')
  return m ?? { enabled: false, district_approved: false, allowed_domain: null, approved_note: null }
}
export { mailConfig }

function cleanEmail(v: unknown, domain: string | null) {
  const e = String(v ?? '').trim().toLowerCase()
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e) || e.length > 120) throw new GameError('Enter a valid school email address')
  if (!domain) throw new GameError('Set the approved school email domain in East Time mail settings first')
  if (!e.endsWith('@' + domain)) throw new GameError(`Only @${domain} school addresses are allowed`)
  return e
}

/** Add or update a core teacher (name + school email). Only the owner manages their teachers. */
export async function saveTeacher(q: Queryable, user: SessionUser, input: { id?: unknown; name: unknown; email: unknown }) {
  if (!isManager(user)) throw new GameError('Not authorized', 403)
  const name = cleanName(input.name, 'Teacher name', 80)
  const email = cleanEmail(input.email, (await mailConfig(q)).allowed_domain)
  const id = String(input.id ?? '')
  if (id) {
    const [r] = await q.query<{ id: string }>('update east_time_teachers set display_name = $3, email = $4 where id = $1 and (owner_id = $2 or $5) returning id', [id, user.id, name, email, user.role === 'admin'])
    if (!r) throw new GameError('Teacher not found', 404)
    await audit(q, user.id, 'east_time.teacher.update', 'east_time_teacher', id)
    return id
  }
  const [dup] = await q.query('select 1 from east_time_teachers where owner_id = $1 and lower(email) = $2', [user.id, email])
  if (dup) throw new GameError('That teacher is already listed')
  const [r] = await q.query<{ id: string }>('insert into east_time_teachers(owner_id, display_name, email) values ($1,$2,$3) returning id', [user.id, name, email])
  await audit(q, user.id, 'east_time.teacher.create', 'east_time_teacher', r.id)
  return r.id
}

export async function assignTeacher(q: Queryable, user: SessionUser, teamId: string, subject: unknown, teacherId: unknown) {
  const t = await managedTeam(q, user, teamId)
  const s = String(subject)
  if (!(CORE_SUBJECTS as readonly string[]).includes(s)) throw new GameError('Choose a core subject')
  const tid = String(teacherId ?? '')
  if (!tid) { await q.query('delete from east_time_team_teachers where team_id = $1 and subject = $2', [t.id, s]); return }
  const [e] = await q.query('select 1 from east_time_teachers where id = $1 and owner_id = $2', [tid, t.owner_id])
  if (!e) throw new GameError('Teacher not found', 404)
  await q.query('insert into east_time_team_teachers(team_id, subject, teacher_id) values ($1,$2,$3) on conflict (team_id, subject) do update set teacher_id = excluded.teacher_id', [t.id, s, tid])
  await audit(q, user.id, 'east_time.team.assign', 'east_time_team', t.id, { subject: s, teacherId: tid })
}

async function ownTeacher(q: Queryable, user: SessionUser, teacherId: string) {
  if (!isManager(user)) throw new GameError('Not authorized', 403)
  const [e] = await q.query<{ id: string; email: string; display_name: string; user_id: string | null; owner_is_demo: boolean }>(
    `select e.id, e.email, e.display_name, e.user_id, o.is_demo as owner_is_demo from east_time_teachers e join app_users o on o.id = e.owner_id
     where e.id = $1 and (e.owner_id = $2 or $3)`, [teacherId, user.id, user.role === 'admin'])
  if (!e) throw new GameError('Teacher not found', 404)
  return e
}

/** Individual read-only portal account with a one-time temporary password (must be changed at first sign-in). */
/** P2-H: the temporary password is generated and hashed before the transaction (same as prepareTeacherReset). */
export const prepareTeacherAccount = () => prepareTeacherReset()

export async function createTeacherAccount(q: Queryable, user: SessionUser, teacherId: string, prepared: { temp: string; hash: string }) {
  const e = await ownTeacher(q, user, teacherId)
  if (e.user_id) throw new GameError('This teacher already has an account. Use Reset password.')
  const base = e.email.split('@')[0].replace(/[^a-z0-9._-]/g, '').slice(0, 24) || 'teacher'
  let username = base.length >= 3 ? base : `${base}-et`
  for (let i = 2; (await q.query('select 1 from app_users where lower(username) = lower($1)', [username])).length; i++) username = `${base.slice(0, 26)}-${i}`
  const [u] = await q.query<{ id: string }>(
    `insert into app_users(role, username, display_name, password_hash, is_demo, must_change_password) values ('team_teacher',$1,$2,$3,$4,true) returning id`,
    [username, e.display_name, prepared.hash, e.owner_is_demo])
  await q.query('update east_time_teachers set user_id = $2 where id = $1', [e.id, u.id])
  await audit(q, user.id, 'east_time.account.create', 'app_user', u.id)
  return { username, temporaryPassword: prepared.temp }
}

/** P2-F: the temporary password is generated and hashed before the write transaction opens. */
export async function prepareTeacherReset() { const temp = tempPassword(); return { temp, hash: await hashSecretAsync(temp) } }

export async function resetTeacherAccount(q: Queryable, user: SessionUser, teacherId: string, prepared: { temp: string; hash: string }) {
  const e = await ownTeacher(q, user, teacherId)
  if (!e.user_id) throw new GameError('This teacher has no account yet')
  const row = await lockUserRow(q, e.user_id)
  if (!row || row.role !== 'team_teacher') throw new GameError('Account not found', 404)
  await q.query(`update app_users set password_hash = $2, must_change_password = true, active = true where id = $1`, [e.user_id, prepared.hash])
  await q.query('delete from sessions where user_id = $1', [e.user_id])
  await audit(q, user.id, 'east_time.account.reset', 'app_user', e.user_id)
  return { username: row.username, temporaryPassword: prepared.temp }
}

export async function setTeacherAccountActive(q: Queryable, user: SessionUser, teacherId: string, active: boolean) {
  const e = await ownTeacher(q, user, teacherId)
  if (!e.user_id) throw new GameError('This teacher has no account yet')
  await lockUserRow(q, e.user_id)
  await q.query(`update app_users set active = $2 where id = $1 and role = 'team_teacher'`, [e.user_id, active])
  if (!active) await q.query('delete from sessions where user_id = $1', [e.user_id])
  await audit(q, user.id, active ? 'east_time.account.enable' : 'east_time.account.disable', 'app_user', e.user_id)
}

// ── Roster ────────────────────────────────────────────────────────────────────────────────────────
/** Reuse an existing Computer Science account (any of the owner's students). */
export async function addExistingMember(q: Queryable, user: SessionUser, teamId: string, studentId: string, typed?: { firstName?: unknown; lastInitial?: unknown }) {
  const t = await managedTeam(q, user, teamId)
  const [s] = await q.query<{ first_name: string | null; last_initial: string | null; real_name: string; is_demo: boolean }>(
    `select to_jsonb(st)->>'first_name' as first_name, to_jsonb(st)->>'last_initial' as last_initial, st.real_name, u.is_demo
     from students st join app_users u on u.id = st.user_id join classrooms c on c.id = st.classroom_id
     where st.user_id = $1 and u.active and ($2 or c.teacher_id = $3)`, [studentId, user.role === 'admin', t.owner_id])
  if (!s) throw new GameError('Student not found in your classes', 404)
  let first = typed?.firstName ? cleanFirstName(String(typed.firstName)) : s.first_name
  let initial = typed?.lastInitial ? cleanLastInitial(String(typed.lastInitial)) : s.last_initial
  if (!first || !initial) {
    if (!s.is_demo) throw new GameError('Type this student’s first name and last initial')
    const p = demoNameParts(s.real_name); first = p.firstName; initial = p.lastInitial
  }
  await q.query(`insert into east_time_members(team_id, user_id, first_name, last_initial) values ($1,$2,$3,$4)
    on conflict (team_id, user_id) do update set active = true, first_name = excluded.first_name, last_initial = excluded.last_initial`, [t.id, studentId, first, initial])
  await audit(q, user.id, 'east_time.member.add', 'east_time_team', t.id, { studentId })
}

/** East Time-only student: a plain student account with no classroom, character or game record. */
export async function addNewMember(q: Queryable, user: SessionUser, teamId: string, firstName: unknown, lastInitial: unknown, pin: PreparedPin) {
  const t = await managedTeam(q, user, teamId)
  const first = cleanFirstName(String(firstName ?? '')), initial = cleanLastInitial(String(lastInitial ?? ''))
  const stem = (first.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase().slice(0, 10) || 'student') + initial.toLowerCase().replace(/[^a-z]/g, '')
  let username = ''
  for (let i = 0; i < 20 && !username; i++) {
    const cand = `${stem}${Math.floor(1000 + Math.random() * 9000)}`
    const taken = await q.query('select 1 from app_users where lower(username) = $1 union all select 1 from students where lower(crawler_name) = $1', [cand])
    if (!taken.length) username = cand
  }
  if (!username) throw new GameError('Could not create a unique sign-in name; try again')
  // P2-H: a six-digit CSPRNG PIN prepared (hashed) before the transaction by prepareMemberCode.
  const [owner] = await q.query<{ is_demo: boolean }>('select is_demo from app_users where id = $1', [t.owner_id])
  const [u] = await q.query<{ id: string }>(`insert into app_users(role, username, display_name, password_hash, is_demo) values ('student',$1,$2,$3,$4) returning id`,
    [username, `${first} ${initial}.`, pin.hash, owner?.is_demo ?? true])
  await markSixDigit(q, [u.id])
  const code = pin.code
  await q.query('insert into east_time_members(team_id, user_id, first_name, last_initial) values ($1,$2,$3,$4)', [t.id, u.id, first, initial])
  await audit(q, user.id, 'east_time.member.create', 'east_time_team', t.id, { studentId: u.id })
  return { userId: u.id, signInName: username, accessCode: code }
}

/** New access code for an East Time-only student on this team (Computer Science students keep using Student Accounts). Signs them out. */
/** P2-F: the new code is generated and hashed before the write transaction opens. */
export async function prepareMemberCode(): Promise<PreparedPin> { return (await prepareNewPins(1))[0] }

export async function resetMemberCode(q: Queryable, user: SessionUser, teamId: string, studentId: string, prepared: { code: string; hash: string }) {
  const t = await managedTeam(q, user, teamId)
  const [m] = await q.query<{ username: string }>(`select u.username from east_time_members m join app_users u on u.id = m.user_id and u.role = 'student'
    where m.team_id = $1 and m.user_id = $2 and m.active and not exists (select 1 from students s where s.user_id = m.user_id)`, [t.id, studentId])
  if (!m) throw new GameError('Only East Time-only students on this team can be reset here', 404)
  await lockStudentAccounts(q, [studentId])
  await q.query('update app_users set password_hash = $2 where id = $1', [studentId, prepared.hash])
  await markSixDigit(q, [studentId])
  await q.query('delete from sessions where user_id = $1', [studentId])
  await audit(q, user.id, 'east_time.member.code', 'east_time_team', t.id, { studentId })
  return { signInName: m.username, accessCode: prepared.code }
}

/** Removing keeps past reports; an East Time-only account is deactivated when it is on no active team. */
export async function removeMember(q: Queryable, user: SessionUser, teamId: string, studentId: string) {
  const t = await managedTeam(q, user, teamId)
  const [r] = await q.query('update east_time_members set active = false where team_id = $1 and user_id = $2 returning 1', [t.id, studentId])
  if (!r) throw new GameError('Student not on this team', 404)
  await lockUserRow(q, studentId)
  await q.query(`update app_users u set active = false where u.id = $1 and u.role = 'student'
    and not exists (select 1 from students s where s.user_id = u.id)
    and not exists (select 1 from east_time_members m where m.user_id = u.id and m.active)`, [studentId])
  await q.query(`delete from sessions where user_id = $1 and exists (select 1 from app_users where id = $1 and not active)`, [studentId])
  await audit(q, user.id, 'east_time.member.remove', 'east_time_team', t.id, { studentId })
}

// ── Student form ──────────────────────────────────────────────────────────────────────────────────
export async function studentMembership(q: Queryable, userId: string) {
  const [m] = await q.query<Team & { first_name: string; last_initial: string }>(
    `select ${TEAM_COLS}, m.first_name, m.last_initial from east_time_members m join east_time_teams t on t.id = m.team_id
     where m.user_id = $1 and m.active and t.active order by m.added_at desc limit 1`, [userId])
  return m ?? null
}

export type ReportInput = { subjects: unknown; assignments: unknown; accomplishments: unknown; progress: unknown; neededAssistance: unknown; assistance: unknown; remaining: unknown }
function text(v: unknown, what: string) {
  const s = String(v ?? '').replace(/\r\n?/g, '\n').trim()
  if (!s) throw new GameError(`Answer: ${what}`)
  if (s.length > MAX_TEXT) throw new GameError(`${what}: keep it under ${MAX_TEXT} characters`)
  return s
}
export function cleanReport(i: ReportInput) {
  const subjects = [...new Set((Array.isArray(i.subjects) ? i.subjects : [i.subjects]).map(String))].filter(s => (SUBJECTS as readonly string[]).includes(s))
  if (!subjects.length) throw new GameError('Choose at least one subject')
  const progress = String(i.progress ?? ''), assistance = String(i.assistance ?? ''), needed = String(i.neededAssistance ?? '')
  if (!(PROGRESS as readonly string[]).includes(progress)) throw new GameError('Choose how much progress you made')
  if (needed !== 'yes' && needed !== 'no') throw new GameError('Answer whether you needed assistance')
  if (!(ASSISTANCE as readonly string[]).includes(assistance)) throw new GameError('Choose whether you requested and received assistance')
  if (needed === 'no' && assistance !== 'No assistance needed') throw new GameError('You said you did not need assistance: choose “No assistance needed”, or change your answer')
  if (needed === 'yes' && assistance === 'No assistance needed') throw new GameError('You said you needed assistance: choose what happened when you asked (or did not ask)')
  return {
    subjects: SUBJECTS.filter(s => subjects.includes(s)), assignments: text(i.assignments, 'What specific assignments did you work on?'),
    accomplishments: text(i.accomplishments, 'What did you accomplish?'), progress, neededAssistance: needed === 'yes', assistance,
    remaining: text(i.remaining, 'What work remains?'),
  }
}

/** Today's form state for a student: open, closed (deadline / no East Time today) or already submitted. */
export async function studentToday(q: Queryable, userId: string, now = new Date()) {
  const team = await studentMembership(q, userId)
  if (!team) return null
  const date = schoolDate(now)
  const [report] = await q.query<{ submitted_at: string }>('select submitted_at::text from east_time_reports where user_id = $1 and report_date = $2', [userId, date])
  const instructional = isInstructional(team, date)
  const open = instructional && !report && schoolMinutes(now) <= toMinutes(team.report_deadline)
  return { team, date, instructional, open, submittedAt: report?.submitted_at ?? null }
}

export async function submitReport(q: Queryable, user: SessionUser, input: ReportInput, now = new Date()) {
  if (user.role !== 'student') throw new GameError('Only students submit East Time reports', 403)
  const today = await studentToday(q, user.id, now)
  if (!today) throw new GameError('You are not on an East Time roster', 403)
  if (today.submittedAt) throw new GameError('You already submitted today’s report. It is final.', 409)
  if (!today.instructional) throw new GameError('There is no East Time today', 409)
  if (!today.open) throw new GameError(`The report deadline (${today.team.report_deadline}) has passed`, 409)
  const r = cleanReport(input)
  const rows = await q.query<{ id: string; submitted_at: string }>(
    `insert into east_time_reports(team_id, user_id, report_date, subjects, assignments, accomplishments, progress, needed_assistance, assistance, remaining)
     values ($1,$2,$3,$4::text[],$5,$6,$7,$8,$9,$10) on conflict (user_id, report_date) do nothing returning id, submitted_at::text`,
    [today.team.id, user.id, today.date, r.subjects, r.assignments, r.accomplishments, r.progress, r.neededAssistance, r.assistance, r.remaining])
  if (!rows.length) throw new GameError('You already submitted today’s report. It is final.', 409)
  return rows[0]
}

// ── Portal reads ──────────────────────────────────────────────────────────────────────────────────
export type ReportRow = { id: string; user_id: string; first_name: string; last_initial: string; subjects: string[]; assignments: string; accomplishments: string; progress: string; needed_assistance: boolean; assistance: string; remaining: string; submitted_at: string }

export async function teamDay(q: Queryable, user: SessionUser, teamId: string, date: string) {
  if (!validDate(date)) throw new GameError('Choose a valid date')
  const team = await viewableTeam(q, user, teamId)
  const members = await q.query<{ user_id: string; first_name: string; last_initial: string }>(
    `select user_id, first_name, last_initial from east_time_members where team_id = $1 and active and added_at::date <= $2::date order by lower(first_name), last_initial`, [team.id, date])
  const reports = await q.query<ReportRow>(
    `select r.id, r.user_id, m.first_name, m.last_initial, r.subjects, r.assignments, r.accomplishments, r.progress, r.needed_assistance, r.assistance, r.remaining, r.submitted_at::text
     from east_time_reports r join east_time_members m on m.team_id = r.team_id and m.user_id = r.user_id
     where r.team_id = $1 and r.report_date = $2 order by lower(m.first_name), m.last_initial`, [team.id, date])
  const done = new Set(reports.map(r => r.user_id))
  const missing = members.filter(m => !done.has(m.user_id))
  return { team, date, instructional: isInstructional(team, date), enrolled: members.length, submitted: reports.filter(r => members.some(m => m.user_id === r.user_id)).length, reports, missing }
}

export async function studentHistory(q: Queryable, user: SessionUser, teamId: string, studentId: string) {
  const team = await viewableTeam(q, user, teamId)
  return q.query<ReportRow & { report_date: string }>(
    `select r.id, r.user_id, m.first_name, m.last_initial, r.subjects, r.assignments, r.accomplishments, r.progress, r.needed_assistance, r.assistance, r.remaining, r.submitted_at::text, r.report_date::text
     from east_time_reports r join east_time_members m on m.team_id = r.team_id and m.user_id = r.user_id
     where r.team_id = $1 and r.user_id = $2 order by r.report_date desc limit 200`, [team.id, studentId])
}

/** Team reports over a date range (newest first), optionally for one student and/or one progress answer. Staff-scoped via viewableTeam. */
export async function teamHistory(q: Queryable, user: SessionUser, teamId: string, from: string, to: string, filter: { student?: string; progress?: string; subject?: string; q?: string } = {}) {
  if (!validDate(from) || !validDate(to)) throw new GameError('Choose valid dates')
  const team = await viewableTeam(q, user, teamId)
  const student = filter.student && /^[0-9a-f-]{36}$/i.test(filter.student) ? filter.student : null
  const progress = filter.progress && (PROGRESS as readonly string[]).includes(filter.progress) ? filter.progress : null
  const subject = filter.subject && (SUBJECTS as readonly string[]).includes(filter.subject) ? filter.subject : null
  const needle = (filter.q ?? '').trim().toLowerCase().slice(0, 40) || null
  return q.query<ReportRow & { report_date: string }>(
    `select r.id, r.user_id, m.first_name, m.last_initial, r.subjects, r.assignments, r.accomplishments, r.progress, r.needed_assistance, r.assistance, r.remaining, r.submitted_at::text, r.report_date::text
     from east_time_reports r join east_time_members m on m.team_id = r.team_id and m.user_id = r.user_id
     where r.team_id = $1 and r.report_date between least($2::date, $3::date) and greatest($2::date, $3::date)
       and ($4::uuid is null or r.user_id = $4) and ($5::text is null or r.progress = $5)
       and ($6::text is null or $6 = any(r.subjects)) and ($7::text is null or position($7 in lower(m.first_name || ' ' || m.last_initial)) > 0)
     order by r.report_date desc, lower(m.first_name), m.last_initial limit 300`, [team.id, from, to, student, progress, subject, needle])
}

// ── Daily notification ────────────────────────────────────────────────────────────────────────────

async function teamRecipients(q: Queryable, teamId: string) {
  return (await q.query<{ email: string }>(`select distinct lower(e.email) as email from east_time_team_teachers tt join east_time_teachers e on e.id = tt.teacher_id where tt.team_id = $1 order by 1`, [teamId])).map(r => r.email)
}

async function buildFor(q: Queryable, team: Team, date: string, origin: string) {
  const [counts] = await q.query<{ enrolled: number; submitted: number }>(
    `select (select count(*)::int from east_time_members where team_id = $1 and active and added_at::date <= $2::date) as enrolled,
            (select count(*)::int from east_time_reports r join east_time_members m on m.team_id = r.team_id and m.user_id = r.user_id and m.active where r.team_id = $1 and r.report_date = $2) as submitted`, [team.id, date])
  const [owner] = await q.query<{ display_name: string }>('select display_name from app_users where id = $1', [team.owner_id])
  return { ...notificationText(team, date, counts, origin, owner?.display_name ?? 'Your East Time teacher'), recipients: await teamRecipients(q, team.id) }
}

/** Claims older than the window with no reported result become "uncertain" (never resent automatically). */
export async function expireClaims(q: Queryable) {
  await q.query(`update east_time_notifications set status = 'uncertain', finished_at = now(), error = 'No result was reported by Apps Script. Check the Sent folder before retrying.'
    where status = 'claimed' and claimed_at < now() - make_interval(mins => ${UNCERTAIN_AFTER_MIN})`)
}

/** Owner: queue today's (or a past date's) notification for the next Apps Script run, or simulate it. */
export async function queueNotification(q: Queryable, user: SessionUser, teamId: string, date: string, origin: string, simulate: boolean) {
  const team = await managedTeam(q, user, teamId)
  if (!validDate(date)) throw new GameError('Choose a valid date')
  if (!isInstructional(team, date)) throw new GameError('That date is not an East Time instructional day')
  const m = await buildFor(q, team, date, origin)
  if (!simulate && !m.recipients.length) throw new GameError('Assign the team’s core teachers first')
  const [existing] = await q.query<{ status: string }>('select status from east_time_notifications where team_id = $1 and report_date = $2', [team.id, date])
  if (existing && existing.status !== 'simulated') throw new GameError(`A notification for this date already exists (${existing.status}). Use Retry for a confirmed failure.`, 409)
  await q.query(`insert into east_time_notifications(team_id, report_date, status, recipients, subject, body, created_by) values ($1,$2,$3,$4::text[],$5,$6,$7)
    on conflict (team_id, report_date) do update set status = excluded.status, recipients = excluded.recipients, subject = excluded.subject, body = excluded.body, created_by = excluded.created_by, finished_at = null, error = null`,
    [team.id, date, simulate ? 'simulated' : 'pending', m.recipients, m.subject, m.body, user.id])
  await audit(q, user.id, simulate ? 'east_time.notify.simulate' : 'east_time.notify.queue', 'east_time_team', team.id, { date })
  return m
}

/** Retry only a confirmed failure. An uncertain send needs the teacher to confirm it did not go out. */
export async function resolveNotification(q: Queryable, user: SessionUser, id: string, action: 'retry' | 'confirm-not-sent' | 'confirm-sent') {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new GameError('Notification not found', 404)
  const [n] = await q.query<{ team_id: string; status: string }>('select team_id, status from east_time_notifications where id = $1', [id])
  if (!n) throw new GameError('Notification not found', 404)
  await managedTeam(q, user, n.team_id)
  if (action === 'retry' && n.status !== 'failed') throw new GameError('Only a confirmed failure can be retried', 409)
  if (action !== 'retry' && n.status !== 'uncertain') throw new GameError('Only an uncertain notification needs confirmation', 409)
  const next = action === 'confirm-sent' ? 'sent' : action === 'confirm-not-sent' ? 'failed' : 'pending'
  await q.query(`update east_time_notifications set status = $2, error = case when $2 = 'pending' then null else error end, finished_at = case when $2 = 'pending' then null else now() end where id = $1`, [id, next])
  await audit(q, user.id, `east_time.notify.${action}`, 'east_time_notification', id)
}

// ── Signed Apps Script connection ─────────────────────────────────────────────────────────────────
const KEY = 'east_time_mail_hmac'
export async function rotateMailKey(q: Queryable, user: SessionUser) {
  if (!isManager(user)) throw new GameError('Not authorized', 403)
  const key = randomBytes(32).toString('hex')
  await q.query('insert into app_secrets(name, value) values ($1,$2) on conflict (name) do update set value = excluded.value, created_at = now()', [KEY, key])
  await audit(q, user.id, 'east_time.mail.key', 'app_secret', KEY)
  return key
}
export async function hasMailKey(q: Queryable) { return (await q.query('select 1 from app_secrets where name = $1', [KEY])).length > 0 }

export async function saveMailSettings(q: Queryable, user: SessionUser, input: { domain: unknown; approved: unknown; note: unknown; enabled: unknown }) {
  if (!isManager(user)) throw new GameError('Not authorized', 403)
  const domain = String(input.domain ?? '').trim().toLowerCase().replace(/^@/, '') || null
  if (domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new GameError('Enter a domain like myschool.org')
  const approved = !!input.approved, enabled = !!input.enabled
  if (enabled && (!approved || !domain)) throw new GameError('Record the district approval and the school domain before turning sending on')
  if (enabled && user.isDemo) throw new GameError('Live sending cannot be turned on from a demonstration account. Use Simulate.')
  const note = String(input.note ?? '').trim().slice(0, 200) || null
  await q.query(`insert into east_time_mail(id, enabled, district_approved, approved_note, allowed_domain, updated_by, updated_at) values (true,$1,$2,$3,$4,$5,now())
    on conflict (id) do update set enabled = $1, district_approved = $2, approved_note = $3, allowed_domain = $4, updated_by = $5, updated_at = now()`, [enabled, approved, note, domain, user.id])
  await audit(q, user.id, 'east_time.mail.settings', 'east_time_mail', 'singleton', { enabled, approved, domain })
}

export const sign = (key: string, ts: string, nonce: string, body: string) => createHmac('sha256', key).update(`${ts}.${nonce}.${body}`).digest('hex')

/** Verify timestamp (±5 min), single-use nonce and HMAC. Throws 401 on any failure. */
export async function verifySigned(q: Queryable, h: { ts: string | null; nonce: string | null; sig: string | null }, body: string, now = Date.now()) {
  const [k] = await q.query<{ value: string }>('select value from app_secrets where name = $1', [KEY])
  if (!k || !h.ts || !h.nonce || !h.sig || !/^\d{10,16}$/.test(h.ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(h.nonce) || !/^[0-9a-f]{64}$/.test(h.sig)) throw new GameError('Not authorized', 401)
  if (Math.abs(now - Number(h.ts)) > 5 * 60_000) throw new GameError('Request expired', 401)
  const want = Buffer.from(sign(k.value, h.ts, h.nonce, body), 'hex'), got = Buffer.from(h.sig, 'hex')
  if (want.length !== got.length || !timingSafeEqual(want, got)) throw new GameError('Not authorized', 401)
  await q.query("delete from east_time_nonces where seen_at < now() - interval '1 day'")
  const ok = await q.query('insert into east_time_nonces(nonce) values ($1) on conflict do nothing returning 1', [h.nonce])
  if (!ok.length) throw new GameError('Replayed request', 401)
}

export type Outgoing = { id: string; to: string[]; copyToSender: boolean; subject: string; body: string; htmlBody: string }

/**
 * Called by the school Apps Script (one recurring time-based trigger). Creates today's notification for each
 * enabled team whose send time has passed on an instructional day, then hands over every pending one.
 * Sending stays off unless the teacher recorded district approval and turned it on.
 */
export async function claimNotifications(q: Queryable, origin: string, now = new Date()): Promise<{ enabled: boolean; messages: Outgoing[] }> {
  const cfg = await mailConfig(q)
  await expireClaims(q)
  if (!cfg.enabled || !cfg.district_approved || !cfg.allowed_domain) return { enabled: false, messages: [] }
  const date = schoolDate(now), minutes = schoolMinutes(now)
  const teams = await q.query<Team>(`select ${TEAM_COLS} from east_time_teams t join app_users o on o.id = t.owner_id where t.active and t.email_enabled and not o.is_demo`)
  for (const t of teams) if (isInstructional(t, date) && minutes >= toMinutes(t.notify_time))
    await q.query(`insert into east_time_notifications(team_id, report_date, status, subject, body) values ($1,$2,'pending','','') on conflict (team_id, report_date) do nothing`, [t.id, date])
  const pending = await q.query<{ id: string; team_id: string; report_date: string }>(
    `select n.id, n.team_id, n.report_date::text from east_time_notifications n join east_time_teams t on t.id = n.team_id join app_users o on o.id = t.owner_id
     where n.status = 'pending' and t.active and t.email_enabled and not o.is_demo order by n.report_date, n.created_at limit 20`)
  const claim = crypto.randomUUID(), messages: Outgoing[] = []
  for (const p of pending) {
    const team = teams.find(t => t.id === p.team_id)!
    const m = await buildFor(q, team, p.report_date, origin)
    const to = m.recipients.filter(e => e.endsWith('@' + cfg.allowed_domain))
    if (!to.length) { await q.query(`update east_time_notifications set status = 'failed', error = 'No approved recipient addresses', finished_at = now() where id = $1`, [p.id]); continue }
    const [ok] = await q.query(`update east_time_notifications set status = 'claimed', claim_id = $2, claimed_at = now(), attempts = attempts + 1, recipients = $3::text[], subject = $4, body = $5
      where id = $1 and status = 'pending' returning 1`, [p.id, claim, to, m.subject, m.body])
    if (ok) messages.push({ id: p.id, to, copyToSender: team.copy_owner, subject: m.subject, body: m.body, htmlBody: m.htmlBody })
  }
  return { enabled: true, messages }
}

/** Apps Script reports what MailApp did. "sent" means Gmail accepted the request, not that it reached inboxes. */
export async function reportResults(q: Queryable, results: unknown, quota: unknown) {
  if (!Array.isArray(results) || results.length > 50) throw new GameError('Bad results')
  const left = Number.isInteger(quota) ? Number(quota) : null
  let n = 0
  for (const r of results as { id?: unknown; ok?: unknown; error?: unknown }[]) {
    const id = String(r.id ?? '')
    if (!/^[0-9a-f-]{36}$/i.test(id)) continue
    const rows = await q.query(`update east_time_notifications set status = $2, error = $3, finished_at = now(), quota_remaining = $4 where id = $1 and status = 'claimed' returning 1`,
      [id, r.ok === true ? 'sent' : 'failed', r.ok === true ? null : String(r.error ?? 'MailApp reported an error').slice(0, 500), left])
    n += rows.length
  }
  return n
}
