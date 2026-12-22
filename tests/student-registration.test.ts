// Classroom experience Phase A: student self-registration and teacher-controlled enrollment. Fictional data only.
// Runs on PGlite by default and on a throwaway PostgreSQL server with TEST_DATABASE_URL (concurrency cases).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, uuid } from './helpers.ts'
import type { Db } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import {
  enrollmentOverview, setRegistrationOpen, lockAllRegistration, openAllRegistration, regenerateJoinCode, registerStudent,
  pendingRegistrations, approveRegistration, rejectRegistration, registrationByTicket, assignSeat, freeSeats, normalizeJoinCode,
  pruneRegistrations, qrSvg, ticketHash, JOIN_CODE, MAX_PENDING_PER_CLASS,
} from '../src/lib/enrollment/registration.ts'
import { signInStudent, studentSignInName } from '../src/lib/security/student-sign-in.ts'
import { nameCandidates } from '../src/lib/security/name-group.ts'
import { newSessionToken } from '../src/lib/security/sessions.ts'

let k = 0
async function setup(db: Db) {
  const tag = `${Date.now() % 100000}r${++k}`
  const mk = async (role: string, name: string) => (await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ($1,$2,$2) returning id`, [role, name]))[0].id
  const tId = await mk('teacher', `reg-t-${tag}`), oId = await mk('teacher', `reg-o-${tag}`)
  const cls = async (teacher: string, grade: string, period: string) => (await db.query<{ id: string }>(
    `insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ($1,$2,$3,$2,$4) returning id`, [`Reg ${grade} ${period}`, grade, period, teacher]))[0].id
  const teacher = { id: tId, role: 'teacher', username: 't', displayName: 'T', isDemo: false } as SessionUser
  const other = { id: oId, role: 'teacher', username: 'o', displayName: 'O', isDemo: false } as SessionUser
  return { teacher, other, c1: await cls(tId, '8th', `R${k}`.slice(0, 4)), c2: await cls(tId, '7th', `S${k}`.slice(0, 4)), c3: await cls(oId, '8th', `T${k}`.slice(0, 4)) }
}
const codeOf = async (db: Db, classroomId: string) => (await db.query<{ join_code: string }>('select join_code from classroom_registration where classroom_id = $1', [classroomId]))[0].join_code
// Unique fictional first names per call so same-name groups never collide across tests.
let nameN = 0
const fresh = () => `Zed${String.fromCharCode(97 + (nameN % 26))}${String.fromCharCode(97 + Math.floor(nameN++ / 26) % 26)}ia`
const reg = (db: Db, code: string, first: string, pin = '482913', extra: Partial<{ initial: string; confirm: string; requestId: string }> = {}) =>
  registerStudent(db, { first, initial: extra.initial ?? 'Q', code, pin, confirm: extra.confirm ?? pin, requestId: extra.requestId ?? uuid() })
async function signIn(db: Db, first: string, initial: string, pin: string) {
  const name = studentSignInName(first, initial)
  const { tokenHash } = newSessionToken()
  return signInStudent(db, await nameCandidates(db, name.first, name.initial), pin, `test:${uuid()}`, { tokenHash, group: name })
}

test('registration is locked by default; opening, locking and the code', async () => {
  const db = await freshDb(); const s = await setup(db)
  const overview = await db.tx(q => enrollmentOverview(q, s.teacher))
  const mine = overview.filter(c => [s.c1, s.c2].includes(c.id))
  assert.equal(mine.length, 2)
  assert.ok(mine.every(c => !c.isOpen && JOIN_CODE.test(c.code)))
  assert.ok(!overview.some(c => c.id === s.c3), 'another teacher\'s class is not listed')
  const code = await codeOf(db, s.c1)
  assert.deepEqual(await reg(db, code, fresh()), { status: 'refused', error: 'Registration is not open for that class code. Check the code with your teacher.' })
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 30))
  const ok = await reg(db, code.toLowerCase().replace(/(...)/, '$1-'), fresh())
  assert.equal(ok.status, 'pending', 'lowercase and a dash are accepted')
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, false))
  assert.equal((await reg(db, code, fresh())).status, 'refused')
  assert.equal(normalizeJoinCode(' ab cd-ef '), 'ABCDEF')
  // The registration row never lets another class's code reach this class.
  assert.equal((await reg(db, await codeOf(db, s.c2), fresh())).status, 'refused')
})

test('only the class teacher (or an administrator) can open, lock, regenerate or decide', async () => {
  const db = await freshDb(); const s = await setup(db)
  await assert.rejects(db.tx(q => setRegistrationOpen(q, s.other, s.c1, true, 30)), /do not have access/)
  await assert.rejects(db.tx(q => regenerateJoinCode(q, s.other, s.c1)), /do not have access/)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 30))
  const r = await reg(db, await codeOf(db, s.c1), fresh())
  assert.equal(r.status, 'pending')
  const [p] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c1))
  await assert.rejects(db.tx(q => approveRegistration(q, s.other, p.id, { isDemo: false })), /do not have access/)
  await assert.rejects(db.tx(q => rejectRegistration(q, s.other, p.id)), /do not have access/)
  assert.deepEqual(await db.tx(q => pendingRegistrations(q, s.other)), [])
  await assert.rejects(db.tx(q => pendingRegistrations(q, s.other, s.c1)), /do not have access/)
  // Lock all affects only this teacher's own classes.
  await db.tx(q => setRegistrationOpen(q, s.other, s.c3, true, 0))
  await db.tx(q => lockAllRegistration(q, s.teacher))
  const [c3] = await db.query<{ is_open: boolean }>('select is_open from classroom_registration where classroom_id = $1', [s.c3])
  assert.equal(c3.is_open, true)
  const [c1] = await db.query<{ is_open: boolean }>('select is_open from classroom_registration where classroom_id = $1', [s.c1])
  assert.equal(c1.is_open, false)
  await assert.rejects(db.tx(q => openAllRegistration(q, s.teacher, 30, 'open all')), /Type OPEN ALL/)
  assert.deepEqual(await db.tx(q => openAllRegistration(q, s.teacher, 30, 'OPEN ALL')), { opened: 2 })
})

test('regenerating the code invalidates the old one; an expired window refuses', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const old = await codeOf(db, s.c1)
  const r = await db.tx(q => regenerateJoinCode(q, s.teacher, s.c1))
  assert.notEqual(r.join_code, old)
  assert.equal(r.code_version, 2)
  assert.equal((await reg(db, old, fresh())).status, 'refused')
  assert.equal((await reg(db, r.join_code, fresh())).status, 'pending')
  await db.query(`update classroom_registration set open_until = now() - interval '1 minute' where classroom_id = $1`, [s.c1])
  assert.equal((await reg(db, r.join_code, fresh())).status, 'refused')
  const [ov] = (await db.tx(q => enrollmentOverview(q, s.teacher))).filter(c => c.id === s.c1)
  assert.equal(ov.isOpen, false)
  // An archived classroom never accepts requests, even if its row was left open.
  await db.query(`update classroom_registration set open_until = null where classroom_id = $1`, [s.c1])
  await db.query('update classrooms set active = false where id = $1', [s.c1])
  assert.equal((await reg(db, r.join_code, fresh())).status, 'refused')
})

test('input validation: name, initial, PIN, confirmation; no other personal data is accepted or stored', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const code = await codeOf(db, s.c1)
  assert.match((await reg(db, code, 'Ana', '48291') as { error: string }).error, /6 digits/)
  assert.match((await reg(db, code, 'Ana', '123456') as { error: string }).error, /simple pattern/)
  assert.match((await reg(db, code, 'Ana', '482913', { confirm: '482914' }) as { error: string }).error, /do not match/)
  assert.match((await reg(db, code, 'Ana', '482913', { initial: 'Rodriguez' }) as { error: string }).error, /exactly one letter/)
  assert.match((await reg(db, code, 'Ana2', '482913') as { error: string }).error, /letters only/)
  assert.match((await reg(db, 'ABC', 'Ana') as { error: string }).error, /six letters and numbers/)
  const cols = (await db.query<{ column_name: string }>(`select column_name from information_schema.columns where table_name = 'student_registrations' order by 1`)).map(r => r.column_name)
  assert.deepEqual(cols, ['classroom_id', 'code_version', 'created_at', 'decided_at', 'decided_by', 'first_name', 'id', 'last_initial', 'pin_conflict', 'pin_hash', 'request_id', 'status', 'student_id', 'ticket_hash'])
})

test('pending students have no account; approval creates one that signs in with the chosen PIN', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const first = fresh()
  const r = await reg(db, await codeOf(db, s.c1), first, '590317')
  assert.equal(r.status, 'pending')
  const ticket = (r as { ticket: string }).ticket
  assert.equal((await registrationByTicket(db, ticket))?.status, 'pending')
  assert.equal((await signIn(db, first, 'Q', '590317')).status, 'invalid', 'a pending student cannot sign in')
  const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from students where first_name = $1`, [first])
  assert.equal(n, 0)
  const [p] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c1))
  assert.equal(p.name, `${first} Q.`)
  assert.ok(!('pin' in p) && !JSON.stringify(p).includes('scrypt'), 'the teacher never receives a PIN or hash')
  const approved = await db.tx(q => approveRegistration(q, s.teacher, p.id, { isDemo: false, seat: 5 }))
  const signed = await signIn(db, first, 'Q', '590317')
  assert.equal(signed.status, 'matched')
  const [stu] = await db.query<{ classroom_id: string; prefs: Record<string, unknown>; crawler_name: string; pin_six_digit_at: string | null }>(
    `select s.classroom_id, s.prefs, s.crawler_name, u.pin_six_digit_at from students s join app_users u on u.id = s.user_id where s.user_id = $1`, [approved.studentId])
  assert.equal(stu.classroom_id, s.c1)
  assert.equal(stu.prefs.onboarding, 'pending')
  assert.equal(stu.prefs.createCharacter, true)
  assert.equal(stu.crawler_name, approved.crawlerName)
  assert.ok(stu.pin_six_digit_at)
  const [hist] = await db.query<{ reason: string }>('select reason from enrollment_history where student_id = $1', [approved.studentId])
  assert.equal(hist.reason, 'registration')
  const [row] = await db.query<{ status: string; pin_hash: string | null }>('select status, pin_hash from student_registrations where id = $1', [p.id])
  assert.deepEqual(row, { status: 'approved', pin_hash: null })
  const t = await registrationByTicket(db, ticket)
  assert.equal(t?.status, 'approved'); assert.equal(t?.crawlerName, approved.crawlerName)
  assert.ok(!(await freeSeats(db, s.c1)).includes(5), 'seated on approval')
  await assert.rejects(db.tx(q => approveRegistration(q, s.teacher, p.id, { isDemo: false })), /already decided/)
  // Locking registration never affects existing students.
  await db.tx(q => lockAllRegistration(q, s.teacher))
  assert.equal((await signIn(db, first, 'Q', '590317')).status, 'matched')
})

test('rejection clears the PIN hash; the ticket shows the decision; old decisions are pruned', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const r = await reg(db, await codeOf(db, s.c1), fresh()) as { ticket: string }
  const [p] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c1))
  await db.tx(q => rejectRegistration(q, s.teacher, p.id))
  assert.equal((await registrationByTicket(db, r.ticket))?.status, 'rejected')
  const [row] = await db.query<{ pin_hash: string | null }>('select pin_hash from student_registrations where id = $1', [p.id])
  assert.equal(row.pin_hash, null)
  await db.query(`update student_registrations set decided_at = now() - interval '8 days' where id = $1`, [p.id])
  await pruneRegistrations(db)
  assert.equal(await registrationByTicket(db, r.ticket), null)
  // Pending requests expire after three days.
  const r2 = await reg(db, await codeOf(db, s.c1), fresh()) as { ticket: string }
  await db.query(`update student_registrations set created_at = now() - interval '4 days' where ticket_hash = $1`, [ticketHash(r2.ticket)])
  assert.equal((await registrationByTicket(db, r2.ticket))?.status, 'expired')
  assert.equal(await registrationByTicket(db, 'not-a-ticket'), null)
})

test('duplicate names: same name with another PIN is fine; the same PIN is flagged and cannot be approved', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c2, true, 0))
  const first = fresh()
  await reg(db, await codeOf(db, s.c1), first, '731942')
  const [a] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c1))
  const aId = (await db.tx(q => approveRegistration(q, s.teacher, a.id, { isDemo: false }))).studentId
  // Same first name and initial, a different class, a different PIN: approved; both sign in.
  await reg(db, await codeOf(db, s.c2), first, '804126')
  const [b] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c2))
  assert.equal(b.pinConflict, false)
  const bId = (await db.tx(q => approveRegistration(q, s.teacher, b.id, { isDemo: false }))).studentId
  assert.equal(((await signIn(db, first, 'Q', '731942')) as { student: { id: string } }).student.id, aId)
  assert.equal(((await signIn(db, first, 'Q', '804126')) as { student: { id: string } }).student.id, bId)
  // Same name and the SAME PIN as an existing student: the request is accepted (no oracle) but flagged.
  const dup = await reg(db, await codeOf(db, s.c1), first, '731942')
  assert.equal(dup.status, 'pending', 'the student is not told that a classmate uses that PIN')
  const [c] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c1))
  assert.equal(c.pinConflict, true)
  assert.equal(c.sameName, 1)
  await assert.rejects(db.tx(q => approveRegistration(q, s.teacher, c.id, { isDemo: false })), /different PIN/)
  // The existing students are untouched.
  assert.equal(((await signIn(db, first, 'Q', '731942')) as { student: { id: string } }).student.id, aId)
  // Two pending requests with the same name and PIN flag each other.
  const other = fresh()
  await reg(db, await codeOf(db, s.c2), other, '615283')
  await reg(db, await codeOf(db, s.c2), other, '615283')
  const flags = (await db.tx(q => pendingRegistrations(q, s.teacher, s.c2))).map(p => p.pinConflict)
  assert.deepEqual(flags, [false, true])
})

test('a repeated request id creates one request; another student is never overwritten', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const code = await codeOf(db, s.c1), id = uuid(), first = fresh()
  assert.equal((await reg(db, code, first, '482913', { requestId: id })).status, 'pending')
  assert.equal((await reg(db, code, first, '482913', { requestId: id })).status, 'refused')
  const [{ n }] = await db.query<{ n: number }>('select count(*)::int as n from student_registrations where request_id = $1', [id])
  assert.equal(n, 1)
  const before = await db.query('select user_id, crawler_name, xp from students order by user_id')
  const [p] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c1))
  await db.tx(q => approveRegistration(q, s.teacher, p.id, { isDemo: false }))
  const after = await db.query('select user_id, crawler_name, xp from students order by user_id')
  assert.equal(after.length, before.length + 1)
  for (const b of before) assert.deepEqual(after.find(a => (a as { user_id: string }).user_id === (b as { user_id: string }).user_id), b)
})

test('the pending queue per class is bounded', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const [{ join_code: code }] = await db.query<{ join_code: string }>('select join_code from classroom_registration where classroom_id = $1', [s.c1])
  for (let i = 0; i < MAX_PENDING_PER_CLASS; i++) await db.query(`insert into student_registrations(classroom_id, code_version, first_name, last_initial, pin_hash, ticket_hash, request_id)
    values ($1,1,'Filler','F','scrypt$x',$2,$3)`, [s.c1, (i + 1).toString(16).padStart(64, '0'), uuid()])
  assert.match((await reg(db, code, fresh()) as { error: string }).error, /too many requests/)
})

test('seats: one seat per student, a taken seat is refused, only seats in the 26-seat layout', async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const code = await codeOf(db, s.c1)
  await reg(db, code, fresh(), '482913'); await reg(db, code, fresh(), '590317')
  const [a, b] = await db.tx(q => pendingRegistrations(q, s.teacher, s.c1))
  const A = (await db.tx(q => approveRegistration(q, s.teacher, a.id, { isDemo: false, seat: 0 }))).studentId
  const B = (await db.tx(q => approveRegistration(q, s.teacher, b.id, { isDemo: false }))).studentId
  await assert.rejects(db.tx(q => assignSeat(q, s.teacher, s.c1, B, 0)), /taken/)
  await assert.rejects(db.tx(q => assignSeat(q, s.teacher, s.c1, B, 24)), /26 seats/)
  await db.tx(q => assignSeat(q, s.teacher, s.c1, A, 3))
  assert.ok((await freeSeats(db, s.c1)).includes(0))
  await assert.rejects(db.tx(q => assignSeat(q, s.other, s.c1, B, 0)), /do not have access/)
  assert.equal((await freeSeats(db, s.c1)).length, 25)
})

test('QR code is an SVG with no external references', async () => {
  const svg = await qrSvg('https://example.org/join?code=K7QX2M')
  assert.match(svg, /^<svg [^>]*viewBox="0 0 \d+ \d+"/)
  assert.ok(!/href|<script|<image/.test(svg))
})

test('a lock that commits first refuses a request in flight (row lock serializes them)', { skip: !process.env.TEST_DATABASE_URL && 'needs TEST_DATABASE_URL (two real connections)' }, async () => {
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const code = await codeOf(db, s.c1)
  // The request holds the registration row FOR SHARE; a concurrent lock waits, so the request commits first.
  let release!: () => void
  const gate = new Promise<void>(r => { release = r })
  let entered!: () => void
  const inside = new Promise<void>(r => { entered = r })
  const pending = registerStudent(db, { first: fresh(), initial: 'Q', code, pin: '482913', confirm: '482913', requestId: uuid() }, { beforeInsert: async () => { entered(); await gate } })
  await inside
  let lockedAt = 0
  const lock = db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, false)).then(() => { lockedAt = Date.now() })
  await new Promise(r => setTimeout(r, 300))
  assert.equal(lockedAt, 0, 'the lock waits for the in-flight request')
  release()
  assert.equal((await pending).status, 'pending')
  await lock
  // After the lock: refused.
  assert.equal((await reg(db, code, fresh())).status, 'refused')
  // Many requests racing a lock: every accepted request committed before the lock; none after.
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 0))
  const results = await Promise.all([
    ...Array.from({ length: 6 }, () => reg(db, code, fresh())),
    db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, false)).then(() => null),
    ...Array.from({ length: 6 }, () => reg(db, code, fresh())),
  ])
  // Every request either committed (before the lock) or was refused as closed; nothing failed or half-wrote.
  for (const r of results) if (r) assert.ok(r.status === 'pending' || /not open/.test((r as { error: string }).error))
  assert.equal((await reg(db, code, fresh())).status, 'refused')
  const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from student_registrations where classroom_id = $1`, [s.c1])
  assert.equal(n, 1 + results.filter(r => r && r.status === 'pending').length)
})

test('character creation: resume markers, one rename, finishing clears the first-sign-in redirect, no duplicate rewards', async () => {
  const { markOnboarding, finishOnboarding, chooseTag, tagOptions } = await import('../src/lib/intake/onboarding.ts')
  const db = await freshDb(); const s = await setup(db)
  await db.tx(q => setRegistrationOpen(q, s.teacher, s.c1, true, 30))
  const first = fresh()
  const r = await reg(db, await codeOf(db, s.c1), first)
  assert.equal(r.status, 'pending')
  const [p] = await db.tx(q => pendingRegistrations(q, s.teacher))
  const { studentId } = await db.tx(q => approveRegistration(q, s.teacher, p.id, { isDemo: false })) as { studentId: string }
  const prefs = async () => (await db.query<{ prefs: Record<string, unknown> }>('select prefs from students where user_id = $1', [studentId]))[0].prefs
  const counts = async () => (await db.query<{ x: number; i: number; e: number }>(`select (select count(*) from xp_events where student_id=$1)::int x,
    (select count(*) from inventory where student_id=$1)::int i, (select count(*) from enrollment_history where student_id=$1)::int e`, [studentId]))[0]
  const before = await counts()
  assert.deepEqual([(await prefs()).onboarding, (await prefs()).createCharacter], ['pending', true])
  assert.equal(before.e, 1, 'one enrollment record')
  // Resume markers only change a pending student.
  assert.deepEqual(await db.tx(q => markOnboarding(q, studentId, 'welcomed')), { saved: true })
  assert.equal((await prefs()).welcomed, true)
  const [tag] = await db.tx(q => tagOptions(q, 1))
  await db.tx(q => chooseTag(q, studentId, tag))
  await assert.rejects(db.tx(q => chooseTag(q, studentId, tag)), /changed by your teacher/, 'one free rename only')
  // Finishing twice is harmless and removes the redirect marker; markers no longer apply afterwards.
  await db.tx(q => finishOnboarding(q, studentId, 'done'))
  await db.tx(q => finishOnboarding(q, studentId, 'done'))
  const after = await prefs()
  assert.equal(after.onboarding, 'done'); assert.equal('createCharacter' in after, false)
  assert.deepEqual(await db.tx(q => markOnboarding(q, studentId, 'keep')), { saved: false })
  assert.deepEqual(await counts(), before, 'character creation awards nothing and creates no duplicate records')
  // "Keep my name" uses up the one rename for a different student.
  const r2 = await reg(db, await codeOf(db, s.c1), fresh())
  assert.equal(r2.status, 'pending')
  const p2 = (await db.tx(q => pendingRegistrations(q, s.teacher)))[0]
  const { studentId: id2 } = await db.tx(q => approveRegistration(q, s.teacher, p2.id, { isDemo: false })) as { studentId: string }
  await db.tx(q => markOnboarding(q, id2, 'keep'))
  const [tag2] = await db.tx(q => tagOptions(q, 1))
  await assert.rejects(db.tx(q => chooseTag(q, id2, tag2)), /changed by your teacher/)
})
