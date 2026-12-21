// P2-H Parts 1, 2 and 5: six-digit student PINs, the legacy replacement workflow and credential hashing outside
// creation transactions. Fictional accounts only; runs on PGlite or the throwaway PostgreSQL (TEST_DATABASE_URL).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { freshDb, uuid } from './helpers.ts'
import { instrumentScrypt } from './auth-harness.ts'
import { hashSecret, DEMO_PASSWORDS } from '../src/lib/seed.ts'
import { newAccessCode, verifySecret } from '../src/lib/secrets.ts'
import { assertStudentPin, newStudentPin, notePinLength, PIN_RULE, PIN_STATUS_SQL, pinPolicyReady, prepareNewPins, prepareStudentPin, STUDENT_PIN } from '../src/lib/security/pin-policy.ts'
import { classSecurity, noteStudentCode, pinReadiness, prepareStudentCode, prepareStudentCodes, replaceStudentCodes, setStudentCode } from '../src/lib/security/accounts.ts'
import { signInStudent, studentSignInName } from '../src/lib/security/student-sign-in.ts'
import { nameCandidates } from '../src/lib/security/name-group.ts'
import { createStudent } from '../src/lib/intake/create-student.ts'
import { commitRoster, prepareRosterPins, previewRoster } from '../src/lib/intake/roster.ts'
import * as et from '../src/lib/east-time/core.ts'
import type { Db } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'

let tokens = 0
const token = () => `fictional-pin-token-${process.pid}-${++tokens}`
async function setup(db: Db) {
  const [cls] = await db.query<{ id: string; teacher_id: string }>("select id, teacher_id from classrooms where campaign_grade='8th' and period='1'")
  const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
  const [o] = await db.query<{ id: string }>("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher', $1, 'Other Teacher', 'x', false) returning id", [`fictional_pin_other_${tokens++}`])
  return { cls, teacher, stranger: { id: o.id, role: 'teacher' } as SessionUser }
}
/** A REAL (is_demo = false) fictional student created through the production creation path. */
async function realStudent(db: Db, teacher: SessionUser, classroomId: string, name: string, crawler: string, pin: string) {
  const prepared = await prepareStudentPin(pin)
  return db.tx(q => createStudent(q, teacher, { classroomId, realName: name, crawlerName: crawler, code: pin } as never, prepared, { isDemo: false }))
}
async function nameSignIn(db: Db, first: string, initial: string, pin: string, network = 'student:fictional-pin-net') {
  const name = studentSignInName(first, initial)
  const candidates = await nameCandidates(db, name.first, name.initial)
  return signInStudent(db, candidates, pin, network, { tokenHash: token() })   // group revalidation: tests/name-group-race.test.ts
}
const pinRow = async (db: Db, id: string) => (await db.query<{ pin_six_digit_at: string | null; short_code_seen_at: string | null; is_demo: boolean; password_hash: string }>(
  'select pin_six_digit_at, short_code_seen_at, is_demo, password_hash from app_users where id = $1', [id]))[0]

// ── Part 1: the policy ─────────────────────────────────────────────────────────────────────────────

test('P2-H: generated PINs are exactly six CSPRNG digits, keep leading zeros and skip trivial patterns', () => {
  const seen = new Set<string>(); let leadingZero = 0
  for (let i = 0; i < 4000; i++) {
    for (const c of [newStudentPin(), newAccessCode()]) {
      assert.match(c, /^\d{6}$/); assert.equal(typeof c, 'string'); assertStudentPin(c)
      if (c.startsWith('0')) leadingZero++
      seen.add(c)
    }
  }
  assert.ok(leadingZero > 400, `leading zeros must occur (~10%), saw ${leadingZero} of 8000`)
  assert.ok(seen.size > 7900)
  const src = readFileSync(new URL('../src/lib/security/pin-policy.ts', import.meta.url), 'utf8')
  assert.match(src, /crypto\.randomInt\(0, 1_000_000\)\)\.padStart\(6, '0'\)/, 'uniform over 000000–999999 from the OS CSPRNG')
})

test('P2-H: server-side validation accepts exactly six digits and rejects 4–5 digit, longer, non-numeric and weak PINs', async () => {
  for (const ok of ['048213', '730519', '000417']) assert.equal(assertStudentPin(ok), ok)
  for (const bad of ['4040', '40404', '4821', '73051', '7305190', '1234567890', '12a456', ' 482913', '482913 ', '', '000000', '123456', '987654', '111111'])
    assert.throws(() => assertStudentPin(bad), (e: Error) => e.message === PIN_RULE, JSON.stringify(bad))
  for (const notString of [482913, 48213, null, undefined, ['482913'], { pin: '482913' }]) assert.throws(() => assertStudentPin(notString), (e: Error) => e.message === PIN_RULE)
  // Every teacher/administrator-chosen PIN goes through it: individual reset and individual creation.
  await assert.rejects(() => prepareStudentCode('4040'), (e: Error) => e.message === PIN_RULE)
  await assert.rejects(() => prepareStudentCode('40404'), (e: Error) => e.message === PIN_RULE)
  await assert.rejects(() => prepareStudentPin(4040 as never), (e: Error) => e.message === PIN_RULE)
  assert.ok(STUDENT_PIN.test((await prepareStudentCode('048213')).hash) === false, 'only a hash is returned')
  // The teacher action enforces the rule before anything else (source check: actions cannot be imported in tests).
  const teacherSrc = readFileSync(new URL('../src/app/actions/teacher.ts', import.meta.url), 'utf8')
  const create = teacherSrc.slice(teacherSrc.indexOf('export async function createStudentAction'), teacherSrc.indexOf('export async function resetCodeAction'))
  assert.match(create, /prepareStudentPin\(input\.code\)[\s\S]*run\(\(q, user\) => createStudent\(q, user, input, pin/)
  assert.doesNotMatch(create, /hashSecret\(/)
  const reset = teacherSrc.slice(teacherSrc.indexOf('export async function resetCodeAction'), teacherSrc.indexOf('export async function setStudentActiveAction'))
  assert.match(reset, /prepareStudentCode\(code\)/)
})

test('P2-H: a leading-zero PIN works end to end through creation and name sign-in; the zero is significant', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const s = await realStudent(db, teacher, cls.id, 'Odalys Q.', 'FictionalOdalys', '048213')
    const row = await pinRow(db, s.id)
    assert.equal(row.is_demo, false); assert.ok(row.pin_six_digit_at, 'creation marks the account six-digit compliant')
    assert.ok(!row.password_hash.includes('048213'), 'never stored in plaintext')
    assert.equal((await nameSignIn(db, 'odalys', 'q', '48213')).status, 'invalid', 'dropping the leading zero is a different PIN')
    assert.equal((await nameSignIn(db, 'odalys', 'q', '048213')).status, 'matched')
    const audit = await db.query("select metadata from audit_log where entity_id = $1", [s.id])
    assert.ok(audit.length > 0 && !JSON.stringify(audit).includes('048213'), 'audit never contains the PIN')
  } finally { await db.close() }
})

test('P2-H: creating or resetting a real student credential refuses 4–5 digit PINs; the account is unchanged', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    await assert.rejects(() => realStudent(db, teacher, cls.id, 'Pavel Z.', 'FictionalPavel', '4040'), (e: Error) => e.message === PIN_RULE)
    await assert.rejects(() => realStudent(db, teacher, cls.id, 'Pavel Z.', 'FictionalPavel', '58213'), (e: Error) => e.message === PIN_RULE)
    assert.equal((await db.query("select 1 from app_users where username = 'FictionalPavel'")).length, 0)
    const s = await realStudent(db, teacher, cls.id, 'Pavel Z.', 'FictionalPavel', '730519')
    await assert.rejects(() => prepareStudentCode('5821'))
    const before = await pinRow(db, s.id)
    assert.ok(verifySecret(before.password_hash, '730519'))
    const prepared = await prepareStudentCode('094271')
    await db.tx(q => setStudentCode(q, s.id, prepared))
    const after = await pinRow(db, s.id)
    assert.ok(verifySecret(after.password_hash, '094271')); assert.ok(after.pin_six_digit_at)
  } finally { await db.close() }
})

test('P2-H: the fictional 4040 demo PIN exists only on is_demo accounts and cannot be used against a real account', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    // Every seeded account that accepts 4040 is a demonstration account.
    const students = await db.query<{ id: string; password_hash: string; is_demo: boolean }>("select id, password_hash, is_demo from app_users where role = 'student'")
    const demoPin = students.filter(s => verifySecret(s.password_hash, DEMO_PASSWORDS.studentCode))
    assert.ok(demoPin.length > 0); assert.ok(demoPin.every(s => s.is_demo))
    // No path can give a real account 4040 ...
    await assert.rejects(() => realStudent(db, teacher, cls.id, 'Rhea K.', 'FictionalRhea', '4040'))
    await assert.rejects(() => prepareStudentCode(DEMO_PASSWORDS.studentCode))
    const s = await realStudent(db, teacher, cls.id, 'Rhea K.', 'FictionalRhea', '615038')
    // ... and typing 4040 for a real account is an ordinary counted failure, never a session.
    const r = await nameSignIn(db, 'rhea', 'k', '4040', 'student:fictional-demo-probe')
    assert.equal(r.status, 'invalid')
    assert.equal((await db.query('select count(*)::int as n from sessions where user_id = $1', [s.id]))[0].n, 0)
    assert.equal((await db.query("select count(*)::int as n from login_attempts where bucket = 'student-name:fictionalrhea'"))[0].n, 1)
    assert.equal((await db.query("select count(*)::int as n from login_attempts where bucket = 'student:fictional-demo-probe'"))[0].n, 1)
    // Demo accounts are excluded from readiness only because they are fictional; real accounts never are.
    const ready = await pinReadiness(db, { id: teacher.id, role: 'admin' } as SessionUser)
    assert.equal(ready!.needsReplacement, 0, 'the only real account is six-digit')
  } finally { await db.close() }
})

// ── Part 2: legacy replacement ─────────────────────────────────────────────────────────────────────

test('P2-H: account status is never inferred from the hash; unknown length is treated as needing replacement', async () => {
  assert.doesNotMatch(PIN_STATUS_SQL, /password_hash/)
  const db = await freshDb()
  try {
    assert.equal(await pinPolicyReady(db), true)
    const { cls, teacher } = await setup(db)
    const ins = async (name: string, pin: string) => (await db.query<{ id: string }>(`with u as (insert into app_users(role, username, display_name, password_hash, is_demo) values ('student', $1, $1, $2, false) returning id)
      insert into students(user_id, classroom_id, real_name, crawler_name) select id, $3, $4, $1 from u returning user_id as id`, [name, hashSecret(pin), cls.id, `Legacy ${name}`]))[0].id
    const short = await ins('FictionalShort', '4821'), unknown = await ins('FictionalUnknown', '739164'), six = await ins('FictionalSix', '502817')
    const h = async (id: string) => (await pinRow(db, id)).password_hash
    await noteStudentCode(db, short, '4821', await h(short)); await notePinLength(db, short, '4821', await h(short))   // a legacy sign-in
    await notePinLength(db, six, '502817', await h(six))                                                               // a six-digit sign-in
    const status = Object.fromEntries((await classSecurity(db, teacher, cls.id)).filter(r => [short, unknown, six].includes(r.id)).map(r => [r.id, r.pin]))
    assert.deepEqual(status, { [short]: 'legacy-short', [unknown]: 'unknown', [six]: 'six-digit' })
    const ready = await pinReadiness(db, teacher)
    assert.deepEqual({ ls: ready!.legacyShort, u: ready!.unknown, n: ready!.needsReplacement }, { ls: 1, u: 1, n: 2 })
    // A later 4-digit sign-in on a six-digit-marked account is impossible in practice, but if the stored PIN were short
    // the marker is cleared, never kept.
    await notePinLength(db, six, '5028', await h(six)); assert.equal((await pinRow(db, six)).pin_six_digit_at, null)
  } finally { await db.close() }
})

// P2-H review L-1: the PIN-length notes run AFTER the session transaction commits, so a teacher can replace the PIN in
// between. A stale legacy sign-in must not overwrite the replacement's metadata (pin_six_digit_at, short_code_seen_at).
test('L-1: a slow legacy sign-in that finishes after a six-digit replacement cannot overwrite the new PIN status', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const legacyStudent = async (crawler: string) => (await db.query<{ id: string; password_hash: string; crawler_name: string }>(`with u as (insert into app_users(role, username, display_name, password_hash, is_demo) values ('student', $1, $1, $2, false) returning id, password_hash)
      insert into students(user_id, classroom_id, real_name, crawler_name) select id, $3, $4, $1 from u returning user_id as id, (select password_hash from u), crawler_name`, [crawler, hashSecret('4821'), cls.id, `Legacy ${crawler}`]))[0]
    const statusOf = async (id: string) => (await classSecurity(db, teacher, cls.id)).find(r => r.id === id)!.pin
    // Exactly what the sign-in actions do after a successful sign-in: note the code with the hash it was verified against.
    const notes = async (id: string, code: string, verifiedHash: string) => { await noteStudentCode(db, id, code, verifiedHash); await notePinLength(db, id, code, verifiedHash) }

    for (const path of ['replace', 'set'] as const) {
      const s = await legacyStudent(`FictionalSlow${path}`)
      // 1. The legacy 4-digit sign-in verifies and commits its session (production sign-in path).
      const attempt = await signInStudent(db, [s], '4821', `student:fictional-l1-${path}`, { tokenHash: token() })
      assert.equal(attempt.status, 'matched')
      const verified = (attempt as { student: { password_hash: string } }).student.password_hash
      // 2. Before its post-sign-in notes run, the teacher replaces the PIN with a six-digit one (both production paths).
      const newPin = newStudentPin()
      const prepared = await prepareStudentPin(newPin)
      if (path === 'replace') await db.tx(q => replaceStudentCodes(q, teacher, [s.id], [{ id: s.id, code: newPin, hash: prepared.hash }]))
      else await db.tx(q => setStudentCode(q, s.id, prepared))
      const fresh = await pinRow(db, s.id)
      assert.notEqual(fresh.pin_six_digit_at, null); assert.equal(fresh.short_code_seen_at, null); assert.equal(await statusOf(s.id), 'six-digit')
      // 3. The stale notes finally run: they change nothing.
      await notes(s.id, '4821', verified)
      const after = await pinRow(db, s.id)
      assert.deepEqual(after.pin_six_digit_at, fresh.pin_six_digit_at, `${path}: six-digit marker kept`)
      assert.equal(after.short_code_seen_at, null, `${path}: not re-flagged as a short code`)
      assert.equal(await statusOf(s.id), 'six-digit', `${path}: still counted as replaced`)
      // Control: the same notes with the CURRENT hash do apply, so the guard is what made step 3 a no-op.
      await notes(s.id, '4821', after.password_hash)
      assert.equal((await pinRow(db, s.id)).pin_six_digit_at, null)
      assert.equal(await statusOf(s.id), 'legacy-short')
    }
    // A non-stale legacy sign-in still records the account as legacy-short.
    const t = await legacyStudent('FictionalOnTime')
    const ok = await signInStudent(db, [t], '4821', 'student:fictional-l1-on-time', { tokenHash: token() })
    assert.equal(ok.status, 'matched'); await notes(t.id, '4821', (ok as { student: { password_hash: string } }).student.password_hash)
    assert.equal(await statusOf(t.id), 'legacy-short')
  } finally { await db.close() }
})

test('L-1: both student sign-in actions pass the verified hash to the post-sign-in notes', () => {
  const src = readFileSync(new URL('../src/app/actions/auth.ts', import.meta.url), 'utf8')
  assert.equal((src.match(/noteStudentCode\(db, ?attempt\.student\.id, ?code, ?attempt\.student\.password_hash\)|noteStudentCode\(db,u\.id,code,u\.password_hash\)/g) ?? []).length, 2)
  assert.equal((src.match(/notePinLength\(db, ?attempt\.student\.id, ?code, ?attempt\.student\.password_hash\)|notePinLength\(db,u\.id,code,u\.password_hash\)/g) ?? []).length, 2)
  const policy = readFileSync(new URL('../src/lib/security/pin-policy.ts', import.meta.url), 'utf8')
  assert.equal((policy.match(/where id = \$1 and password_hash = \$2/g) ?? []).length, 2, 'both notePinLength updates are guarded')
})

test('P2-H: bulk replacement needs server-side confirmation, keeps every record, signs out, and audits without PINs', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher, stranger } = await setup(db)
    const ids = (await db.query<{ id: string }>('select s.user_id as id from students s where s.classroom_id = $1 order by s.user_id limit 3', [cls.id])).map(r => r.id)
    for (const id of ids) { const legacy = hashSecret('4821'); await db.query('update app_users set password_hash = $2, is_demo = false where id = $1', [id, legacy]); await noteStudentCode(db, id, '4821', legacy) }
    for (const id of ids) await db.query("insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + interval '12 hours')", [`fictional-${id}`, id])
    // Identity, XP, characters, grades (objective progress), work and attendance rows: compared before and after.
    const snapshot = async () => db.query(`select s.user_id, s.real_name, s.crawler_name, s.classroom_id, s.xp, s.lifetime_xp, s.race_id, s.class_id,
        (select count(*)::int from xp_events x where x.student_id = s.user_id) as xp_events,
        (select count(*)::int from inventory i where i.student_id = s.user_id) as items,
        (select count(*)::int from objective_progress o where o.student_id = s.user_id) as grades,
        (select count(*)::int from bell_attendance b where b.student_id = s.user_id) as attendance
      from students s where s.user_id = any($1::uuid[]) order by s.user_id`, [ids])
    const before = await snapshot()
    const prepared = await prepareStudentCodes(ids)
    await assert.rejects(() => db.tx(q => replaceStudentCodes(q, teacher, ids, prepared)), /Confirm the replacement/)
    await assert.rejects(() => db.tx(q => replaceStudentCodes(q, teacher, ids, prepared, { confirm: 'yes' as never })), /Confirm the replacement/)
    // Another teacher cannot replace these students' PINs, even confirmed.
    await assert.rejects(() => db.tx(q => replaceStudentCodes(q, stranger, ids, prepared, { confirm: true })), /do not have access/)
    for (const id of ids) assert.ok(verifySecret((await pinRow(db, id)).password_hash, '4821'), 'nothing changed by a refused request')
    const out = await db.tx(q => replaceStudentCodes(q, teacher, ids, prepared, { confirm: true }))
    assert.equal(out.length, 3)
    for (const o of out) {
      assert.match(o.code, /^\d{6}$/)
      const r = await pinRow(db, o.id)
      assert.ok(verifySecret(r.password_hash, o.code)); assert.ok(!verifySecret(r.password_hash, '4821'))
      assert.ok(r.pin_six_digit_at); assert.equal(r.short_code_seen_at, null)
      assert.equal((await db.query('select 1 from sessions where user_id = $1', [o.id])).length, 0, 'sessions invalidated')
    }
    assert.deepEqual(await snapshot(), before, 'identity, XP, characters, grades and classroom are preserved')
    const [log] = await db.query<{ metadata: unknown; actor_id: string }>("select metadata, actor_id from audit_log where action = 'security.code.replace' order by id desc limit 1")
    assert.equal(log.actor_id, teacher.id)
    for (const o of out) assert.ok(!JSON.stringify(log).includes(o.code))
    assert.equal((await pinReadiness(db, teacher))!.needsReplacement, 0)
    // A single replacement (Student tools / one row) still works without the bulk confirmation.
    const one = await prepareStudentCodes([ids[0]])
    assert.equal((await db.tx(q => replaceStudentCodes(q, teacher, [ids[0]], one))).length, 1)
  } finally { await db.close() }
})

test('P2-H: the security action passes the confirmation from the request; the client asks before bulk replacement', () => {
  const action = readFileSync(new URL('../src/app/actions/security.ts', import.meta.url), 'utf8')
  assert.match(action, /replaceStudentCodes\(q, user, ids, codes, \{ confirm: payload\.confirm === true \}\)/)
  const client = readFileSync(new URL('../src/app/teacher/security/client.tsx', import.meta.url), 'utf8')
  assert.match(client, /if \(!confirm\(`Replace \$\{n\} student PIN/)
  assert.match(client, /call\('replace-codes', \{ studentIds: chosen, confirm: true \}/)
})

// ── Part 5 (and Part 1 coverage of every creation path): no hashing inside creation transactions ──────

test('P2-H: individual creation, roster import and East Time hash outside their transactions and issue six-digit PINs', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const probe = instrumentScrypt(db)
    try {
      const s = await realStudent(db, teacher, cls.id, 'Tamsin W.', 'FictionalTamsin', '804162')
      assert.ok((await pinRow(db, s.id)).pin_six_digit_at)
      const csv = ['first_name,last_initial,grade,period,dungeon_id', ...Array.from({ length: 12 }, (_, i) => `Fictiona${String.fromCharCode(97 + i)},${String.fromCharCode(65 + i)},8,1,`)].join('\r\n')
      const preview = await db.tx(q => previewRoster(q, teacher, { fileName: 'fictional.csv', bytes: Buffer.from(csv) }))
      const pins = await prepareRosterPins(db, teacher, { importId: preview.importId })
      assert.equal(pins.length, 12)
      const done = await db.tx(q => commitRoster(q, teacher, { importId: preview.importId, requestId: uuid() }, pins))
      assert.equal(done.cards.length, 12)
      for (const c of done.cards) assert.match(c.code, /^\d{6}$/)
      const marked = await db.query<{ n: number }>("select count(*)::int as n from app_users where username = any($1::text[]) and pin_six_digit_at is not null", [done.cards.map(c => c.crawlerName)])
      assert.equal(marked[0].n, 12)
      // A commit without prepared PINs is refused, never hashed inline.
      const again = await db.tx(q => previewRoster(q, teacher, { fileName: 'fictional2.csv', bytes: Buffer.from(['first_name,last_initial,grade,period,dungeon_id', 'Fictionalz,Z,8,1,'].join('\r\n')) }))
      await assert.rejects(() => db.tx(q => commitRoster(q, teacher, { importId: again.importId, requestId: uuid() }, [])), /were not prepared/)
      // East Time-only student and portal teacher account.
      const [team] = await db.query<{ id: string }>("insert into east_time_teams(name, owner_id) values ('Fictional PIN Team', $1) returning id", [teacher.id])
      {
        const member = await et.prepareMemberCode().then(pin => db.tx(q => et.addNewMember(q, teacher, team.id, 'Fictional', 'Q', pin)))
        assert.match(member.accessCode, /^\d{6}$/)
        assert.ok((await pinRow(db, member.userId)).pin_six_digit_at)
      }
      assert.equal(probe.stats.syncCalls, 0, 'no synchronous scrypt anywhere in these paths')
      assert.equal(probe.stats.duringTx, 0, 'no scrypt while a creation transaction was open')
      assert.ok(probe.stats.asyncCalls >= 13)
    } finally { probe.restore() }
  } finally { await db.close() }
})

test('P2-H: prepared PINs are bounded by the shared hashing admission and arrive in order', async () => {
  const pins = await prepareNewPins(20)
  assert.equal(pins.length, 20)
  for (const p of pins) { assert.match(p.code, /^\d{6}$/); assert.ok(verifySecret(p.hash, p.code)) }
  const src = readFileSync(new URL('../src/lib/security/pin-policy.ts', import.meta.url), 'utf8')
  assert.match(src, /admitHashJobs\(jobs\)/); assert.match(src, /PIN_HASH_CHUNK = 8/)
  for (const f of ['src/lib/intake/roster.ts', 'src/lib/intake/create-student.ts', 'src/lib/east-time/core.ts', 'src/lib/security/accounts.ts'])
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /\bhashSecret\(/, `${f}: no synchronous hashing`)
})
