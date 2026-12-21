// Ascension classroom acceptance scenarios (docs/ASCENSION_RELEASE_READINESS.md §9), database-backed, fictional class.
// Scenario 5 (pre-migration rollout) is covered by tests/ascension-integration.test.ts plus the existing feature suites
// run with D404_TEST_WITHOUT_ASCENSION=1; scenario 7 (portrait fallback, layouts) by scripts/ascension-e2e.cjs.
// Parts that need the Unified Teacher Cockpit (stale-tab correction refusal, Teach Live UI) are pending integration.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent, uuid } from './helpers.ts'
import type { Db } from '../src/lib/db.ts'
import { awardXp, undoXp } from '../src/lib/game/engine.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import { allocateOwn, ownProgress, resetForStudent, selectOwnStage } from '../src/lib/ascension/server.ts'
import { emptyAllocation, type Attributes } from '../src/lib/ascension/attributes.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const NEEDS_PG = process.env.TEST_DATABASE_URL ? false : 'needs real parallel connections (TEST_DATABASE_URL)'
const student = (id: string) => ({ id, role: 'student' } as SessionUser)
const plus = (k: keyof Attributes, n: number) => ({ ...emptyAllocation(), [k]: n })
const spent = (a: Attributes) => Object.values(a).reduce((x, y) => x + y, 0)
const studentRow = async (db: Db, id: string) => (await db.query<{ xp: number; level: number; current_floor: number }>('select xp, level, current_floor from students where user_id=$1', [id]))[0]
async function classOf(db: Db, n: number) { const out = []; for (let i = 0; i < n; i++) out.push(await newStudent(db)); return out }
async function teacherOf(db: Db, classroomId: string) { const [c] = await db.query<{ teacher_id: string }>('select teacher_id from classrooms where id=$1', [classroomId]); return { id: c.teacher_id, role: 'teacher' } as SessionUser }
const admin = async (db: Db) => { const [a] = await db.query<{ id: string }>("select id from app_users where role='admin' limit 1"); return { id: a.id, role: 'admin' } as SessionUser }

test('scenario 1: class-wide XP awards race students allocating; then one award is corrected — exact XP, no overspend, no deadlock', { skip: NEEDS_PG }, async () => {
  const db = await freshDb()
  try {
    const kids = await classOf(db, 8)
    for (const k of kids) await db.tx(q => awardXp(q, { studentId: k.user_id, delta: 90, actorId: null }))   // level 3 each
    const versions = await Promise.all(kids.map(k => db.tx(q => ownProgress(q, student(k.user_id)))))
    const teacher = await teacherOf(db, kids[0].classroom_id)
    // Teach Live style: per-student request ids, students locked in sorted order (the cockpit's bulk path), while each
    // student allocates from an open character page.
    const ids = kids.map(k => k.user_id).sort()
    const rounds = [0, 1, 2].map(r => db.tx(async q => { for (const id of ids) await awardXp(q, { studentId: id, delta: 60, actorId: teacher.id, requestId: uuid(), reason: `Fictional round ${r}` }) }))
    const allocs = kids.map((k, i) => db.tx(q => allocateOwn(q, student(k.user_id), plus('str', 2), versions[i].version, uuid())).then(() => 'saved', (e: Error) => e.message))
    const results = await Promise.all([...rounds, ...allocs])
    for (const r of results.slice(3)) assert.ok(r === 'saved' || /^Progress changed/.test(r as string), `allocation: ${r}`)
    for (const k of kids) {
      const s = await studentRow(db, k.user_id), p = await db.tx(q => ownProgress(q, student(k.user_id)))
      assert.equal(s.xp, 90 + 180, 'every award applied exactly once')
      assert.equal(p.highestLevel, s.level)
      assert.ok(spent(p.allocated) <= 3 * (p.highestLevel - 1)); assert.equal(p.unspent, 3 * (p.highestLevel - 1) - spent(p.allocated))
    }
    // Correction of one award (the server-side undo; the cockpit's stale-tab check is pending integration).
    const k0 = kids[0], before = await db.tx(q => ownProgress(q, student(k0.user_id)))
    const [ev] = await db.query<{ id: string }>("select id::text as id from xp_events where student_id=$1 and reason='Fictional round 2'", [k0.user_id])
    await db.tx(q => undoXp(q, ev.id, teacher.id))
    assert.equal((await studentRow(db, k0.user_id)).xp, 90 + 120)
    const after = await db.tx(q => ownProgress(q, student(k0.user_id)))
    assert.deepEqual([after.highestLevel, after.allocated], [before.highestLevel, before.allocated], 'a correction never removes lifetime progress')
  } finally { await db.close() }
})

test('scenario 2: live level-up then allocation — points = 3 × (lifetime level − 1); saved values survive a reload', async () => {
  const db = await freshDb()
  try {
    const [k] = await classOf(db, 1), u = student(k.user_id)
    const r = await db.tx(q => awardXp(q, { studentId: k.user_id, delta: 250, actorId: null, requestId: uuid(), reason: 'Fictional Teach Live award' }))
    const p = await db.tx(q => ownProgress(q, u))
    assert.equal(p.highestLevel, r.level); assert.equal(p.unspent, 3 * (r.level - 1))
    const saved = await db.tx(q => allocateOwn(q, u, { str: 1, dex: 1, con: 1, int: 2, wis: 0, cha: 1 }, p.version, uuid()))
    assert.equal(saved.unspent, p.unspent - 6)
    assert.deepEqual(await db.tx(q => ownProgress(q, u)), saved, 'a reload shows exactly what was saved')
  } finally { await db.close() }
})

test('scenario 3: a correction that lowers the level keeps points, allocations and the unlocked appearance', async () => {
  const db = await freshDb()
  try {
    const [k] = await classOf(db, 1), u = student(k.user_id), t = await teacherOf(db, k.classroom_id)
    await db.tx(q => awardXp(q, { studentId: k.user_id, delta: 400, actorId: t.id, requestId: uuid(), reason: 'Fictional award' }))
    let p = await db.tx(q => ownProgress(q, u))
    p = await db.tx(q => selectOwnStage(q, u, 'adventurer', p.version, uuid()))
    p = await db.tx(q => allocateOwn(q, u, plus('wis', 4), p.version, uuid()))
    const [ev] = await db.query<{ id: string }>('select id::text as id from xp_events where student_id=$1', [k.user_id])
    await db.tx(q => undoXp(q, ev.id, t.id))
    assert.deepEqual(await studentRow(db, k.user_id), { xp: 0, level: 1, current_floor: (await studentRow(db, k.user_id)).current_floor })
    const after = await db.tx(q => ownProgress(q, u))
    assert.deepEqual([after.highestLevel, after.allocated.wis, after.unspent, after.selectedStage], [p.highestLevel, 4, p.unspent, 'adventurer'])
  } finally { await db.close() }
})

test('scenario 4: a new season without carried XP keeps lifetime level, points and appearance; floors return to World 1', async () => {
  const db = await freshDb()
  try {
    const [k] = await classOf(db, 1), u = student(k.user_id), a = await admin(db)
    await db.tx(q => awardXp(q, { studentId: k.user_id, delta: 400, actorId: null }))
    await db.query('update students set current_floor = 5 where user_id = $1', [k.user_id])
    let p = await db.tx(q => ownProgress(q, u))
    p = await db.tx(q => selectOwnStage(q, u, 'adventurer', p.version, uuid()))
    p = await db.tx(q => allocateOwn(q, u, plus('cha', 3), p.version, uuid()))
    await db.tx(q => startSeason(q, a, { name: `Fictional season ${uuid().slice(0, 6)}`, theme: '', startsOn: '2027-01-04', endsOn: '2027-03-19', copyObjectives: false, carryXp: false }))
    const s = await studentRow(db, k.user_id), after = await db.tx(q => ownProgress(q, u))
    assert.deepEqual([s.xp, s.level, s.current_floor], [0, 1, 1], 'season reset happened; World 1 again')
    assert.deepEqual([after.highestLevel, after.allocated.cha, after.unspent, after.selectedStage], [p.highestLevel, 3, p.unspent, 'adventurer'])
  } finally { await db.close() }
})

test('scenario 6: a teacher of another class cannot reset; the class teacher\'s respec needs a reason and is recorded once', async () => {
  const db = await freshDb()
  try {
    const [k] = await classOf(db, 1), u = student(k.user_id), own = await teacherOf(db, k.classroom_id)
    // A second fictional teacher with a class of their own (the demo seed has one teacher).
    const [o] = await db.query<{ id: string }>("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher', $1, 'Fictional Other Teacher', 'x', false) returning id", [`fictional_other_${uuid().slice(0, 8)}`])
    const other = { teacher_id: o.id }
    await db.tx(q => awardXp(q, { studentId: k.user_id, delta: 90, actorId: null }))
    const p = await db.tx(q => ownProgress(q, u)); await db.tx(q => allocateOwn(q, u, plus('dex', 2), p.version, uuid()))
    await assert.rejects(() => db.tx(q => resetForStudent(q, { id: other.teacher_id, role: 'teacher' } as SessionUser, k.user_id, 'Fictional reason', uuid())))
    await assert.rejects(() => db.tx(q => resetForStudent(q, own, k.user_id, '', uuid())), /correction reason/)
    const id = uuid()
    assert.deepEqual(await db.tx(q => resetForStudent(q, own, k.user_id, 'Fictional respec', id)), { duplicate: false })
    assert.deepEqual(await db.tx(q => resetForStudent(q, own, k.user_id, 'Fictional respec', id)), { duplicate: true }, 'lost-response retry')
    const after = await db.tx(q => ownProgress(q, u))
    assert.equal(spent(after.allocated), 0); assert.equal(after.unspent, 3 * (after.highestLevel - 1))
    const ev = await db.query<{ actor_id: string; payload: { input: { reason: string } } }>("select actor_id, payload from ascension_events where student_id=$1 and kind='reset'", [k.user_id])
    assert.deepEqual(ev.map(e => [e.actor_id, e.payload.input.reason]), [[own.id, 'Fictional respec']])
  } finally { await db.close() }
})
