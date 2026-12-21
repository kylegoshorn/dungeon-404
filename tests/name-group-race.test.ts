// P2-H Part 3: the same-name membership race. A same-name student created, reactivated or renamed into a group (or a
// PIN made identical) while a name sign-in is between verification and session creation must not let that attempt
// create a session against a group it never checked. Deterministic: the membership change is injected at exact points
// with test seams and gates, never by timing. Fictional accounts only.
//
// Scenarios 1–5 run on PGlite or PostgreSQL. Scenario 6 (true concurrency: a roster import and a sign-in holding their
// transactions open at the same time) needs the throwaway PostgreSQL 16 (TEST_DATABASE_URL).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, uuid } from './helpers.ts'
import { NEEDS_PG, classDb, gate, rows, sessionsFor } from './auth-harness.ts'
import { signInStudent, studentSignInName } from '../src/lib/security/student-sign-in.ts'
import { nameCandidates, renameStudent, groupKey } from '../src/lib/security/name-group.ts'
import { MAX_CANDIDATES, studentBucket } from '../src/lib/security/login-locks.ts'
import { prepareNewPins, prepareStudentPin } from '../src/lib/security/pin-policy.ts'
import { prepareStudentCode, setStudentCode } from '../src/lib/security/accounts.ts'
import { createStudent } from '../src/lib/intake/create-student.ts'
import { setStudentActive } from '../src/lib/intake/enrollment.ts'
import { commitRoster, prepareRosterPins, previewRoster } from '../src/lib/intake/roster.ts'
import type { Db } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'

let n = 0
const NET = 'student:fictional-group-net'
async function setup(db: Db) {
  const [cls] = await db.query<{ id: string; teacher_id: string }>("select id, teacher_id from classrooms where campaign_grade='8th' and period='1'")
  return { cls, teacher: { id: cls.teacher_id, role: 'teacher' } as SessionUser }
}
type Made = { id: string; crawler: string; pin: string }
async function make(db: Db, teacher: SessionUser, classroomId: string, name: string, pin?: string): Promise<Made> {
  const p = pin ? await prepareStudentPin(pin) : (await prepareNewPins(1))[0]
  const crawler = `FGroup${process.pid % 1000}x${++n}`
  const s = await db.tx(q => createStudent(q, teacher, { classroomId, realName: name, crawlerName: crawler }, p, { isDemo: false }))
  return { id: s.id, crawler, pin: p.code }
}
/** Exactly what studentNameLogin does: the full candidate query, then signInStudent with the group. */
async function signIn(db: Db, first: string, initial: string, pin: string, seams: { beforeFinalize?: () => Promise<void>; inFinalize?: () => Promise<void> } = {}) {
  const name = studentSignInName(first, initial)
  const candidates = await nameCandidates(db, name.first, name.initial)
  return signInStudent(db, candidates, pin, NET, { tokenHash: `fictional-group-${uuid()}`, group: name, ...seams })
}
const accountFailures = async (db: Db, list: Made[]) => (await Promise.all(list.map(m => rows(db, studentBucket(m.crawler))))).reduce((a, b) => a + b, 0)

test('P2-H race 1: a new same-name account created during verification refuses the session (network kept, accounts refunded)', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const a = await make(db, teacher, cls.id, 'Anouk R.', '482915'), b = await make(db, teacher, cls.id, 'Anouk R.', '673824')
    let c: Made | null = null
    const r = await signIn(db, 'anouk', 'r', a.pin, { beforeFinalize: async () => { c = await make(db, teacher, cls.id, 'Anouk R.', '205738') } })
    assert.deepEqual({ status: r.status, reason: (r as { reason?: string }).reason }, { status: 'invalid', reason: 'changed' })
    assert.equal(await sessionsFor(db, a.id), 0)
    assert.equal(await rows(db, NET), 1, 'the network keeps one failure (no session was created)')
    assert.equal(await accountFailures(db, [a, b, c!]), 0, 'no account is charged for a staff action on the group')
    assert.equal((await db.query("select count(*)::int as n from login_attempts where bucket like 'pending:%'"))[0].n, 0)
    // The student simply tries again and the (now three-member) group resolves normally.
    assert.equal((await signIn(db, 'anouk', 'r', a.pin)).status, 'matched')
  } finally { await db.close() }
})

test('P2-H race 2: a same-name account reactivated during verification refuses the session', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const a = await make(db, teacher, cls.id, 'Bexley T.', '930571'), b = await make(db, teacher, cls.id, 'Bexley T.', '318406')
    await db.tx(q => setStudentActive(q, teacher.id, b.id, false))
    const r = await signIn(db, 'bexley', 't', a.pin, { beforeFinalize: () => db.tx(q => setStudentActive(q, teacher.id, b.id, true)).then(() => {}) })
    assert.equal(r.status, 'invalid'); assert.equal((r as { reason?: string }).reason, 'changed')
    assert.equal(await sessionsFor(db, a.id), 0)
    assert.equal(await rows(db, NET), 1); assert.equal(await accountFailures(db, [a, b]), 0)
    assert.equal((await signIn(db, 'bexley', 't', a.pin)).status, 'matched')
  } finally { await db.close() }
})

test('P2-H race 3: an account renamed into the group during verification refuses the session', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const a = await make(db, teacher, cls.id, 'Calloway P.', '640219'), other = await make(db, teacher, cls.id, 'Dunya S.', '571903')
    const r = await signIn(db, 'calloway', 'p', a.pin, { beforeFinalize: () => db.tx(q => renameStudent(q, other.id, 'Calloway', 'P')).then(() => {}) })
    assert.equal(r.status, 'invalid'); assert.equal((r as { reason?: string }).reason, 'changed')
    assert.equal(await sessionsFor(db, a.id), 0)
    assert.equal(await rows(db, NET), 1); assert.equal(await accountFailures(db, [a, other]), 0)
    const [renamed] = await db.query<{ real_name: string }>('select real_name from students where user_id = $1', [other.id])
    assert.equal(renamed.real_name, 'Calloway P.')
    // A rename AWAY from the group does not admit anyone new; the remaining member still signs in.
    assert.equal((await signIn(db, 'calloway', 'p', a.pin)).status, 'matched')
  } finally { await db.close() }
})

test('P2-H race 4: a peer PIN made identical during verification refuses the session; then identical PINs never sign in', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const a = await make(db, teacher, cls.id, 'Esmé V.', '802461'), b = await make(db, teacher, cls.id, 'Esmé V.', '157390')
    const same = await prepareStudentCode(a.pin)
    const r = await signIn(db, 'esmé', 'v', a.pin, { beforeFinalize: () => db.tx(q => setStudentCode(q, b.id, same)) })
    assert.equal(r.status, 'invalid'); assert.equal((r as { reason?: string }).reason, 'changed')
    assert.equal(await sessionsFor(db, a.id), 0)
    assert.equal(await rows(db, NET), 1); assert.equal(await accountFailures(db, [a, b]), 0)
    const again = await signIn(db, 'esmé', 'v', a.pin)
    assert.equal(again.status, 'invalid', 'two accounts now share the PIN: never resolved')
    assert.equal(await sessionsFor(db, a.id) + await sessionsFor(db, b.id), 0)
    assert.equal(await rows(db, NET), 2); assert.equal(await accountFailures(db, [a, b]), 0, 'identical PINs: accounts refunded')
  } finally { await db.close() }
})

test('P2-H race 5: a group growing from 12 to 13 during verification refuses the session; 13 is never resolved by PIN', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const group: Made[] = []
    for (let i = 0; i < MAX_CANDIDATES; i++) group.push(await make(db, teacher, cls.id, 'Fenwick Q.'))
    assert.equal((await nameCandidates(db, 'fenwick', 'q')).length, 12)
    let thirteenth: Made | null = null
    const r = await signIn(db, 'fenwick', 'q', group[5].pin, { beforeFinalize: async () => { thirteenth = await make(db, teacher, cls.id, 'Fenwick Q.') } })
    assert.equal(r.status, 'invalid'); assert.equal((r as { reason?: string }).reason, 'changed')
    assert.equal(await sessionsFor(db, group[5].id), 0)
    assert.equal(await rows(db, NET), 1); assert.equal(await accountFailures(db, [...group, thirteenth!]), 0)
    // Oversized: nobody is verified, only the network is charged (decision 7, unchanged).
    const big = await signIn(db, 'fenwick', 'q', group[5].pin)
    assert.equal(big.status, 'invalid')
    assert.equal(await rows(db, NET), 2); assert.equal(await accountFailures(db, [...group, thirteenth!]), 0)
    assert.equal(await sessionsFor(db, group[5].id), 0)
  } finally { await db.close() }
})

test('P2-H race 6: concurrent roster import and name sign-in serialize on the group lock (both orders)', { skip: NEEDS_PG }, async () => {
  const db = await classDb(10)   // three transactions are open at once; the default test pool is smaller
  try {
    const { cls, teacher } = await setup(db)
    const a = await make(db, teacher, cls.id, 'Galen M.', '390827'), b = await make(db, teacher, cls.id, 'Galen M.', '716054')
    const importOne = async () => {
      const csv = ['first_name,last_initial,grade,period,dungeon_id', 'Galen,M,8,1,'].join('\r\n')
      const p = await db.tx(q => previewRoster(q, teacher, { fileName: 'fictional-race.csv', bytes: Buffer.from(csv) }))
      // Same name as enrolled students: roster import flags it ambiguous and needs the teacher's explicit "create".
      assert.equal(p.plan.rows[0].status, 'ambiguous')
      const decisions = { [String(p.plan.rows[0].line)]: 'create' as const }
      const pins = await prepareRosterPins(db, teacher, { importId: p.importId, decisions })
      assert.equal(pins.length, 1)
      return { importId: p.importId, pins, decisions }
    }
    const waitingOnAdvisory = async () => (await db.query<{ n: number }>(
      "select count(*)::int as n from pg_locks where locktype = 'advisory' and not granted and database = (select oid from pg_database where datname = current_database())"))[0].n
    const until = async (cond: () => Promise<boolean>) => {
      for (let i = 0; i < 400; i++) { if (await cond()) return; await new Promise(r => setTimeout(r, 10)) }
      const act = await db.query("select state, wait_event_type, wait_event, left(query, 120) as q from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()")
      throw new Error('timed out waiting: ' + JSON.stringify(act))
    }

    // Order A: the sign-in is inside finalize (shared group lock held, every check passed, session not yet inserted)
    // when the roster import commits a same-name student. The import waits; the sign-in's session is valid for the
    // group as it was; the import then lands.
    const first = await importOne()
    const inside = gate(), release = gate()
    const signing = signIn(db, 'galen', 'm', a.pin, { inFinalize: async () => { inside.open(); await release.wait() } })
    await inside.wait()
    let imported = false
    const importing = db.tx(q => commitRoster(q, teacher, { importId: first.importId, requestId: uuid(), decisions: first.decisions }, first.pins)).then(r => { imported = true; return r })
    await until(async () => (await waitingOnAdvisory()) >= 1)
    assert.equal(imported, false, 'the roster import waits for the in-flight finalize')
    release.open()
    assert.equal((await signing).status, 'matched')
    assert.equal((await importing).receipt.created, 1)
    assert.equal(await sessionsFor(db, a.id), 1)
    assert.equal((await nameCandidates(db, 'galen', 'm')).length, 3)

    // Order B: the import holds its transaction (and the exclusive group lock) open; a sign-in verified against the
    // OLD three-member group reaches finalize, waits, then sees the fourth member and refuses.
    const second = await importOne()
    const holdImport = gate(), importInside = gate()
    const importing2 = db.tx(async q => { const r = await commitRoster(q, teacher, { importId: second.importId, requestId: uuid(), decisions: second.decisions }, second.pins); importInside.open(); await holdImport.wait(); return r })
    await importInside.wait()
    const candidatesBefore = await nameCandidates(db, 'galen', 'm')             // committed state: still 3
    assert.equal(candidatesBefore.length, 3)
    let settled = false
    const signing2 = signInStudent(db, candidatesBefore, b.pin, NET, { tokenHash: `fictional-group-${uuid()}`, group: studentSignInName('galen', 'm') }).then(r => { settled = true; return r })
    await until(async () => (await waitingOnAdvisory()) >= 1)
    assert.equal(settled, false, 'finalize waits for the membership write')
    holdImport.open()
    await importing2
    const r2 = await signing2
    assert.equal(r2.status, 'invalid'); assert.equal((r2 as { reason?: string }).reason, 'changed')
    assert.equal(await sessionsFor(db, b.id), 0)
    assert.equal(await accountFailures(db, [a, b]), 0)
    assert.equal((await nameCandidates(db, 'galen', 'm')).length, 4)
    assert.equal((await signIn(db, 'galen', 'm', b.pin)).status, 'matched', 'the retry sees the whole group')
  } finally { await db.close() }
})

test('P2-H: lock hierarchy: group keys sort before every sign-in bucket key, and finalize reads the group under the shared lock', async () => {
  const { readFileSync } = await import('node:fs')
  assert.ok(groupKey('zoë', 'z') < 'student-login:', 'level 0 (student-group:) precedes level 1 (student-login:) by name too')
  const src = readFileSync(new URL('../src/lib/security/student-sign-in.ts', import.meta.url), 'utf8')
  const fin = src.slice(src.indexOf('async function finalize'))
  const order = ['lockNameGroupShared(', 'nameCandidates(', 'for share of u', 'reservationLive(', 'insertSessionRow(']
  const at = order.map(s => fin.indexOf(s))
  assert.ok(at.every(i => i > 0), JSON.stringify(at))
  assert.deepEqual([...at].sort((x, y) => x - y), at, 'group lock → group re-read → row FOR SHARE → reservation → session')
  const auth = readFileSync(new URL('../src/app/actions/auth.ts', import.meta.url), 'utf8')
  assert.match(auth, /const candidates=await nameCandidates\(db,name\.first,name\.initial\)/)
  assert.match(auth, /\{confirm:demoGate,tokenHash,group:name\}/)
  for (const [file, needle] of [['src/lib/intake/create-student.ts', 'lockNameGroups('], ['src/lib/intake/enrollment.ts', 'lockGroupsOf('], ['src/lib/intake/students.ts', 'lockGroupsOf('], ['src/lib/intake/roster.ts', 'lockNameGroups(']] as const)
    assert.ok(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').includes(needle), `${file} takes the group lock`)
})

test('P2-H mutant: without group revalidation (the pre-P2-H call), the same race DOES create a session — the check has teeth', async () => {
  const db = await freshDb()
  try {
    const { cls, teacher } = await setup(db)
    const a = await make(db, teacher, cls.id, 'Hollis N.', '527093'), b = await make(db, teacher, cls.id, 'Hollis N.', '864120')
    const name = studentSignInName('hollis', 'n')
    const candidates = await nameCandidates(db, name.first, name.initial)
    // Identical scenario to race 1, but signInStudent is called the way auth.ts called it before P2-H (no group).
    const r = await signInStudent(db, candidates, a.pin, NET, { tokenHash: `fictional-group-${uuid()}`, beforeFinalize: async () => { await make(db, teacher, cls.id, 'Hollis N.', '309485') } })
    assert.equal(r.status, 'matched', 'the unguarded flow signs in against a group it never checked')
    assert.equal(await sessionsFor(db, a.id), 1)
    assert.equal(await sessionsFor(db, b.id), 0)
  } finally { await db.close() }
})
