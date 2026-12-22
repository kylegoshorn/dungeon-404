// Student self-registration ("Create Your Crawler") and teacher-controlled enrollment. Migration 100.
// No Next.js imports, so every rule is tested directly against PGlite and PostgreSQL.
//
// Security model
//   * Registration is locked by default. A classroom accepts requests only while its row says is_open and open_until
//     (when set) is in the future. The registration transaction reads that row FOR SHARE, and every lock/regenerate
//     writes it, so a request and a lock are serialized: a request either commits before the lock or sees it closed.
//   * A request creates NO account. Pending students cannot sign in or read any classroom data. The account is created
//     only by a teacher approval, through the same createStudent() path as "Add student" (name-group lock, six-digit
//     PIN marker, enrollment history, starter items, audit).
//   * Only first name + last initial + the PIN hash are stored. The PIN is never shown to anyone and its hash is
//     cleared on every decision. The student checks progress with a random ticket (cookie); only its hash is stored.
//   * Same-name safety: name sign-in can only tell same-name students apart by PIN, so a PIN that matches a same-name
//     student (active or pending) is flagged pin_conflict and cannot be approved. The student is not told why at
//     registration time (that would reveal a classmate's PIN); the teacher asks them to register again with another PIN.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import type { Db, Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError, audit } from '../game/engine.ts'
import { assertClassroom, assertStudents, SEAT_LAYOUT } from '../access.ts'
import { cleanFirstName, cleanLastInitial, minimalName } from '../identity.ts'
import { nameCandidates } from '../security/name-group.ts'
import { MAX_CANDIDATES } from '../security/login-locks.ts'
import { assertStudentPin, prepareStudentPin } from '../security/pin-policy.ts'
import { admitHashJobs, verifySecretAsync } from '../secrets.ts'
import { createStudent } from '../intake/create-student.ts'
import { tagOptions } from '../intake/onboarding.ts'
import { j } from '../db.ts'

/** Cookie (path /join) holding this device's registration ticket. Only its SHA-256 is stored. */
export const REG_COOKIE = 'd404_reg'
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O, 1/I
export const JOIN_CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/
export const MAX_PENDING_PER_CLASS = 60
export const PENDING_DAYS = 3
export const DECIDED_KEEP_DAYS = 7
export const OPEN_DURATIONS = [15, 30, 60, 120, 0] as const // minutes; 0 = until the teacher locks it

export const newJoinCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
/** Students may type lowercase, spaces or dashes ("ab3-k9q"). Codes never contain 0, O, 1 or I. */
export function normalizeJoinCode(v: string) {
  return v.toUpperCase().replace(/[\s-]/g, '').slice(0, 12)
}
export const ticketHash = (ticket: string) => createHash('sha256').update(ticket).digest('hex')

export async function registrationReady(q: Queryable) {
  const [r] = await q.query<{ n: number }>(`select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name in ('classroom_registration','student_registrations')`)
  return r?.n === 2
}

type RegRow = { classroom_id: string; join_code: string; code_version: number; is_open: boolean; open_until: string | null }

/** The classroom's registration row, created (locked, with a fresh code) the first time it is needed. */
async function ensureRow(q: Queryable, classroomId: string, actorId: string | null): Promise<RegRow> {
  for (let i = 0; i < 8; i++) {
    const rows = await q.query<RegRow>(`insert into classroom_registration(classroom_id, join_code, changed_by) values ($1,$2,$3)
      on conflict do nothing returning classroom_id, join_code, code_version, is_open, open_until`, [classroomId, newJoinCode(), actorId])
    if (rows.length) return rows[0]
    const [existing] = await q.query<RegRow>('select classroom_id, join_code, code_version, is_open, open_until from classroom_registration where classroom_id = $1 for update', [classroomId])
    if (existing) return existing
    // Otherwise the random code collided with another classroom's code: try again with a new one.
  }
  throw new GameError('Could not create a join code. Try again.')
}

export const isOpenNow = (r: { is_open: boolean; open_until: string | Date | null }, now = new Date()) =>
  r.is_open && (!r.open_until || new Date(r.open_until) > now)

/** Open (for `minutes`, 0 = until locked) or lock one classroom. Opening never changes the code. */
export async function setRegistrationOpen(q: Queryable, user: SessionUser, classroomId: string, open: boolean, minutes = 60) {
  const c = await assertClassroom(q, user, classroomId)
  if (open && !c.active) throw new GameError('That class is archived. Registration stays locked.')
  if (open && !(OPEN_DURATIONS as readonly number[]).includes(minutes)) throw new GameError('Choose how long registration stays open')
  await ensureRow(q, classroomId, user.id)
  const [r] = await q.query<RegRow>(`update classroom_registration set is_open = $2,
      open_until = case when $2 and $3::int > 0 then now() + make_interval(mins => $3::int) else null end, changed_by = $4, changed_at = now()
    where classroom_id = $1 returning classroom_id, join_code, code_version, is_open, open_until`, [classroomId, open, minutes, user.id])
  await audit(q, user.id, open ? 'registration.open' : 'registration.lock', 'classroom', classroomId, open ? { minutes } : {})
  return r
}

/** Lock every classroom this staff member manages (administrators: every classroom). Immediate. */
export async function lockAllRegistration(q: Queryable, user: SessionUser) {
  const rows = await q.query<{ classroom_id: string }>(`update classroom_registration r set is_open = false, open_until = null, changed_by = $3, changed_at = now()
    from classrooms c where c.id = r.classroom_id and r.is_open and ($1 = 'admin' or c.teacher_id = $2) returning r.classroom_id`, [user.role, user.id, user.id])
  await audit(q, user.id, 'registration.lock_all', 'staff', user.id, { locked: rows.length })
  return { locked: rows.length }
}

/** Open every active classroom this staff member manages. Must be explicitly confirmed. */
export async function openAllRegistration(q: Queryable, user: SessionUser, minutes: number, confirm: string) {
  if (confirm !== 'OPEN ALL') throw new GameError('Type OPEN ALL to open registration in every class')
  const classes = await q.query<{ id: string }>(`select id from classrooms where active and ($1 = 'admin' or teacher_id = $2) order by id`, [user.role, user.id])
  for (const c of classes) await setRegistrationOpen(q, user, c.id, true, minutes)
  return { opened: classes.length }
}

/** New code; the previous one stops working immediately. Pending requests made with the old code stay pending. */
export async function regenerateJoinCode(q: Queryable, user: SessionUser, classroomId: string) {
  await assertClassroom(q, user, classroomId)
  await ensureRow(q, classroomId, user.id)
  for (let i = 0; i < 8; i++) {
    const code = newJoinCode()
    const [taken] = await q.query('select 1 from classroom_registration where join_code = $1', [code])
    if (taken) continue
    const [r] = await q.query<RegRow>(`update classroom_registration set join_code = $2, code_version = code_version + 1, changed_by = $3, changed_at = now()
      where classroom_id = $1 returning classroom_id, join_code, code_version, is_open, open_until`, [classroomId, code, user.id])
    await audit(q, user.id, 'registration.code', 'classroom', classroomId, { version: r.code_version })
    return r
  }
  throw new GameError('Could not create a new code. Try again.')
}

export type EnrollmentClass = { id: string; name: string; grade: string; period: string; active: boolean; code: string; isOpen: boolean; openUntil: string | null; students: number; pending: number; seated: number }

/** Every classroom this staff member manages, with registration state and counts. Creates locked rows if missing. */
export async function enrollmentOverview(q: Queryable, user: SessionUser): Promise<EnrollmentClass[]> {
  await pruneRegistrations(q)
  const classes = await q.query<{ id: string; name: string; grade: string; period: string; active: boolean }>(
    `select id, name, grade, period, active from classrooms where active and ($1 = 'admin' or teacher_id = $2) order by campaign_grade desc, period`, [user.role, user.id])
  const out: EnrollmentClass[] = []
  for (const c of classes) {
    const r = await ensureRow(q, c.id, user.id)
    const [n] = await q.query<{ students: number; pending: number; seated: number }>(`select
      (select count(*)::int from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = $1) as students,
      (select count(*)::int from student_registrations where classroom_id = $1 and status = 'pending') as pending,
      (select count(*)::int from seating_charts sc cross join lateral jsonb_array_elements_text(sc.cells) as cell(v)
         join students s on s.user_id::text = cell.v join app_users u on u.id = s.user_id and u.active
        where sc.classroom_id = $1 and s.classroom_id = $1) as seated`, [c.id])
    out.push({ ...c, code: r.join_code, isOpen: isOpenNow(r), openUntil: r.open_until ? new Date(r.open_until).toISOString() : null, ...n })
  }
  return out
}

export type PendingRegistration = { id: string; classroomId: string; name: string; createdAt: string; pinConflict: boolean; sameName: number; oldCode: boolean }

/** Pending requests in classrooms this staff member manages. Never includes a PIN or its hash. */
export async function pendingRegistrations(q: Queryable, user: SessionUser, classroomId?: string): Promise<PendingRegistration[]> {
  if (classroomId) await assertClassroom(q, user, classroomId)
  const rows = await q.query<{ id: string; classroom_id: string; first_name: string; last_initial: string; created_at: string; pin_conflict: boolean; same_name: number; old_code: boolean }>(
    `select r.id, r.classroom_id, r.first_name, r.last_initial, r.created_at, r.pin_conflict, r.code_version <> coalesce(cr.code_version, r.code_version) as old_code,
       (select count(*)::int from students s join app_users u on u.id = s.user_id and u.active
         where s.classroom_id = r.classroom_id and lower(s.first_name) = lower(r.first_name) and lower(s.last_initial) = lower(r.last_initial)) as same_name
     from student_registrations r join classrooms c on c.id = r.classroom_id left join classroom_registration cr on cr.classroom_id = r.classroom_id
     where r.status = 'pending' and ($1 = 'admin' or c.teacher_id = $2) and ($3::uuid is null or r.classroom_id = $3::uuid)
     order by r.created_at`, [user.role, user.id, classroomId ?? null])
  return rows.map(r => ({ id: r.id, classroomId: r.classroom_id, name: minimalName(r.first_name, r.last_initial), createdAt: new Date(r.created_at).toISOString(), pinConflict: r.pin_conflict, sameName: r.same_name, oldCode: r.old_code }))
}

export type RegisterInput = { first: string; initial: string; code: string; pin: string; confirm: string; requestId: string }
export type RegisterResult = { status: 'pending'; ticket: string; classroom: string } | { status: 'refused'; error: string }

const CLOSED = 'Registration is not open for that class code. Check the code with your teacher.'

/**
 * A student's request to join a classroom. Validates, hashes the PIN OUTSIDE any transaction, checks same-name PIN
 * collisions (bounded), then inserts the pending row in a short transaction that holds the classroom's registration
 * row FOR SHARE. Idempotent per requestId (a double tap returns the same ticket only to the same browser).
 */
export async function registerStudent(db: Db, input: RegisterInput, opts: { beforeInsert?: () => Promise<void> } = {}): Promise<RegisterResult> {
  let first: string, initial: string
  try { first = cleanFirstName(input.first.slice(0, 80)); initial = cleanLastInitial(input.initial.slice(0, 4)) }
  catch (e) { return { status: 'refused', error: (e as Error).message } }
  const code = normalizeJoinCode(input.code)
  if (!JOIN_CODE.test(code)) return { status: 'refused', error: 'The class code is six letters and numbers, for example K7QX2M.' }
  let pin: string
  try { pin = assertStudentPin(input.pin) } catch (e) { return { status: 'refused', error: (e as Error).message } }
  if (input.confirm !== input.pin) return { status: 'refused', error: 'The two PINs do not match. Type the same six digits twice.' }
  if (!/^[0-9a-f-]{36}$/i.test(input.requestId)) return { status: 'refused', error: 'Reload the page and try again.' }

  // Cheap pre-check (no hashing for a wrong or closed code). Re-checked under lock below.
  const [pre] = await db.query<RegRow & { name: string; active: boolean }>(`select r.classroom_id, r.join_code, r.code_version, r.is_open, r.open_until, c.name, c.active
    from classroom_registration r join classrooms c on c.id = r.classroom_id where r.join_code = $1`, [code])
  if (!pre || !pre.active || !isOpenNow(pre)) return { status: 'refused', error: CLOSED }

  const prepared = await prepareStudentPin(pin)
  const lower = { first: first.toLowerCase(), initial: initial.toLowerCase() }
  const checked = new Set<string>()
  let conflict = await pinCollides(db, lower, pin, checked)

  const ticket = randomBytes(24).toString('base64url')
  const result = await db.tx(async q => {
    const [r] = await q.query<RegRow & { active: boolean; name: string }>(`select r.classroom_id, r.join_code, r.code_version, r.is_open, r.open_until, c.active, c.name
      from classroom_registration r join classrooms c on c.id = r.classroom_id where r.join_code = $1 for share of r`, [code])
    if (!r || !r.active || !isOpenNow(r)) return null
    await opts.beforeInsert?.()
    const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from student_registrations where classroom_id = $1 and status = 'pending'`, [r.classroom_id])
    if (n >= MAX_PENDING_PER_CLASS) throw new GameError('This class has too many requests waiting. Ask your teacher to review them first.')
    const ins = await q.query<{ id: string }>(`insert into student_registrations(classroom_id, code_version, first_name, last_initial, pin_hash, pin_conflict, ticket_hash, request_id)
      values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (request_id) do nothing returning id`,
      [r.classroom_id, r.code_version, first, initial, prepared.hash, conflict, ticketHash(ticket), input.requestId])
    return { id: ins[0]?.id ?? null, name: r.name }
  }).catch(e => { if (e instanceof GameError) return { error: e.message } as const; throw e })
  if (!result) return { status: 'refused', error: CLOSED }
  if ('error' in result) return { status: 'refused', error: result.error }
  if (!result.id) return { status: 'refused', error: 'That request was already sent. Check the waiting screen or ask your teacher.' }
  // Two same-name students registering at the same moment each check the other's request here (both are committed).
  if (!conflict && await pinCollides(db, lower, pin, checked, result.id)) {
    conflict = true
    await db.query('update student_registrations set pin_conflict = true where id = $1 and status = $2', [result.id, 'pending'])
  }
  return { status: 'pending', ticket, classroom: result.name }
}

/** True when the PIN matches a same-name active student or pending request, or the group is too large for name sign-in. */
async function pinCollides(db: Db, name: { first: string; initial: string }, pin: string, checked: Set<string>, self?: string) {
  const active = await nameCandidates(db, name.first, name.initial)
  const pending = await db.query<{ id: string; password_hash: string }>(`select id, pin_hash as password_hash from student_registrations
    where status = 'pending' and lower(first_name) = $1 and lower(last_initial) = $2 and ($3::uuid is null or id <> $3::uuid) order by created_at limit 13`, [name.first, name.initial, self ?? null])
  if (active.length + pending.length >= MAX_CANDIDATES) return true
  const todo = [...active, ...pending].filter(c => !checked.has(c.id))
  if (!todo.length) return false
  const release = admitHashJobs(todo.length)
  if (!release) throw new GameError('Registration is busy right now. Wait a few seconds and try again.')
  try {
    const ok = await Promise.all(todo.map(c => verifySecretAsync(c.password_hash, pin)))
    todo.forEach(c => checked.add(c.id))
    return ok.some(Boolean)
  } finally { release() }
}

export type TicketStatus = { status: 'pending' | 'approved' | 'rejected' | 'expired'; name: string; classroom: string; crawlerName: string | null }

/** What the waiting screen may show: the student's own name, the class they asked to join, and the decision. */
export async function registrationByTicket(q: Queryable, ticket: string): Promise<TicketStatus | null> {
  if (!ticket || ticket.length > 64) return null
  await pruneRegistrations(q)
  const [r] = await q.query<{ status: TicketStatus['status']; first_name: string; last_initial: string; name: string; crawler_name: string | null }>(
    `select r.status, r.first_name, r.last_initial, c.name, s.crawler_name from student_registrations r join classrooms c on c.id = r.classroom_id
     left join students s on s.user_id = r.student_id where r.ticket_hash = $1`, [ticketHash(ticket)])
  return r ? { status: r.status, name: minimalName(r.first_name, r.last_initial), classroom: r.name, crawlerName: r.crawler_name } : null
}

async function lockPending(q: Queryable, user: SessionUser, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new GameError('Invalid request')
  const [r] = await q.query<{ id: string; classroom_id: string; first_name: string; last_initial: string; pin_hash: string; pin_conflict: boolean; status: string }>(
    'select id, classroom_id, first_name, last_initial, pin_hash, pin_conflict, status from student_registrations where id = $1 for update', [id])
  if (!r) throw new GameError('That request no longer exists', 404)
  await assertClassroom(q, user, r.classroom_id)
  if (r.status !== 'pending') throw new GameError('That request was already decided.')
  return r
}

/**
 * Approve: creates the student account (the student's own PIN hash, a safe generated crawler name they can trade once
 * during character creation), records enrollment as "registration", and optionally seats the student.
 */
export async function approveRegistration(q: Queryable, user: SessionUser, id: string, opts: { isDemo: boolean; seat?: number | null }) {
  const r = await lockPending(q, user, id)
  if (r.pin_conflict) throw new GameError('This student chose a PIN that a student with the same name already uses (or too many students share the name). Reject it and ask them to register again with a different PIN.')
  const [c] = await q.query<{ active: boolean }>('select active from classrooms where id = $1', [r.classroom_id])
  if (!c?.active) throw new GameError('That class is archived.')
  const [tag] = await tagOptions(q, 1)
  if (!tag) throw new GameError('Could not choose a crawler name. Try again.')
  const created = await createStudent(q, user, { classroomId: r.classroom_id, realName: minimalName(r.first_name, r.last_initial), crawlerName: tag }, { hash: r.pin_hash },
    { isDemo: opts.isDemo, reason: 'registration', prefs: { createCharacter: true } })
  await q.query(`update student_registrations set status = 'approved', pin_hash = null, student_id = $2, decided_at = now(), decided_by = $3 where id = $1`, [id, created.id, user.id])
  await audit(q, user.id, 'registration.approve', 'student', created.id, { classroomId: r.classroom_id })
  if (opts.seat !== undefined && opts.seat !== null) await assignSeat(q, user, r.classroom_id, created.id, opts.seat)
  return { studentId: created.id, crawlerName: tag }
}

export async function rejectRegistration(q: Queryable, user: SessionUser, id: string) {
  const r = await lockPending(q, user, id)
  await q.query(`update student_registrations set status = 'rejected', pin_hash = null, decided_at = now(), decided_by = $2 where id = $1`, [id, user.id])
  await audit(q, user.id, 'registration.reject', 'classroom', r.classroom_id)
  return { ok: true }
}

/** Pending requests expire after PENDING_DAYS; requests that did not become students are deleted DECIDED_KEEP_DAYS later. */
export async function pruneRegistrations(q: Queryable) {
  await q.query(`update student_registrations set status = 'expired', pin_hash = null, decided_at = now()
    where status = 'pending' and created_at < now() - make_interval(days => $1::int)`, [PENDING_DAYS])
  await q.query(`delete from student_registrations where status in ('rejected','expired') and decided_at < now() - make_interval(days => $1::int)`, [DECIDED_KEEP_DAYS])
}

/** Free seat numbers (cell indexes of SEAT_LAYOUT.seats) in a classroom's chart. */
export async function freeSeats(q: Queryable, classroomId: string) {
  const [sc] = await q.query<{ cells: (string | null)[] }>('select cells from seating_charts where classroom_id = $1', [classroomId])
  const cells = sc?.cells ?? []
  return SEAT_LAYOUT.seats.filter(i => !cells[i])
}

/** Seat one student (moves them if already seated). Optimistic: the chart row is locked for the update. */
export async function assignSeat(q: Queryable, user: SessionUser, classroomId: string, studentId: string, seat: number) {
  await assertClassroom(q, user, classroomId)
  await assertStudents(q, user, [studentId])
  if (!SEAT_LAYOUT.seats.includes(seat)) throw new GameError('Choose one of the 26 seats')
  const [inClass] = await q.query('select 1 from students where user_id = $1 and classroom_id = $2', [studentId, classroomId])
  if (!inClass) throw new GameError('That student is not in this class')
  const size = SEAT_LAYOUT.rows * SEAT_LAYOUT.cols
  await q.query(`insert into seating_charts(classroom_id, row_count, col_count, cells) values ($1,$2,$3,$4::jsonb) on conflict do nothing`,
    [classroomId, SEAT_LAYOUT.rows, SEAT_LAYOUT.cols, j(Array(size).fill(null))])
  const [sc] = await q.query<{ cells: (string | null)[] }>('select cells from seating_charts where classroom_id = $1 for update', [classroomId])
  const cells = [...sc.cells]
  if (cells[seat] && cells[seat] !== studentId) throw new GameError('That seat is taken. Pick another seat.')
  for (let i = 0; i < cells.length; i++) if (cells[i] === studentId) cells[i] = null
  cells[seat] = studentId
  await q.query('update seating_charts set cells = $2::jsonb, version = version + 1, updated_at = now() where classroom_id = $1', [classroomId, j(cells)])
  await audit(q, user.id, 'seating.assign', 'classroom', classroomId)
  return { seat }
}

export const newRequestId = () => randomUUID()

/** QR code as an SVG path (dark modules only). Used on the teacher screen and the projector card. */
export async function qrSvg(text: string) {
  const { default: qrcode } = await import('qrcode-generator')
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount(), m = 4
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="QR code for the class registration page"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
}
