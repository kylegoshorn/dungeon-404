// Ascension release readiness: database-backed behavioral regressions (fictional data only).
// Runs on PGlite by default; with TEST_DATABASE_URL (a throwaway local PostgreSQL 16) the concurrency tests use real
// parallel connections and the rest use the postgres.js driver path.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, copyFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { emptyDb, freshDb, newStudent, uuid } from './helpers.ts'
import { migrate, type Db } from '../src/lib/db.ts'
import { seedAll } from '../src/lib/seed.ts'
import { awardXp, undoXp } from '../src/lib/game/engine.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import { allocateOwn, ownProgress, resetForStudent, selectOwnStage } from '../src/lib/ascension/server.ts'
import { emptyAllocation } from '../src/lib/ascension/attributes.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const ASCENSION_FILES = (f: string) => /^\d{3}_ascension_/.test(f)
const ALL = readdirSync('db/migrations').filter(f => f.endsWith('.sql')).sort()
function migrationsDir(files: string[]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'd404-asc-mig-'))
  for (const f of files) copyFileSync(path.join('db/migrations', f), path.join(dir, f))
  return dir
}
/** A database at the state of a deployment whose Ascension migrations have not been applied yet. */
async function dbWithoutAscension() {
  const db = await emptyDb()
  await migrate(db, migrationsDir(ALL.filter(f => !ASCENSION_FILES(f))))
  await db.tx(q => seedAll(q))
  return db
}
const student = (id: string) => ({ id, role: 'student' } as SessionUser)
const admin = async (db: Db) => { const [a] = await db.query<{ id: string }>("select id from app_users where role='admin' limit 1"); return { id: a.id, role: 'admin' } as SessionUser }
const season = (carryXp: boolean) => ({ name: `Fictional season ${uuid().slice(0, 6)}`, theme: '', startsOn: '2027-01-04', endsOn: '2027-03-19', copyObjectives: false, carryXp })
const row = async (db: Db, id: string) => (await db.query<{ xp: number; level: number }>('select xp, level from students where user_id=$1', [id]))[0]

test('Ascension migrations not applied yet: XP awards, corrections and season resets still work (rollout safety)', async () => {
  const db = await dbWithoutAscension()
  try {
    const [t] = await db.query<{ ok: boolean }>("select to_regclass('public.ascension_progress') is not null as ok")
    assert.equal(t.ok, false, 'precondition: the Ascension tables do not exist')
    const s = await newStudent(db)
    const award = await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 200, actorId: null, requestId: uuid(), reason: 'Fictional award' }))
    assert.equal(award.xp, 200); assert.ok(award.level > 1)
    const [ev] = await db.query<{ id: string }>('select id::text as id from xp_events where student_id=$1', [s.user_id])
    const a = await admin(db)
    await db.tx(q => undoXp(q, ev.id, a.id))
    assert.deepEqual(await row(db, s.user_id), { xp: 0, level: 1 })
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 100, actorId: null }))
    await db.tx(async q => startSeason(q, a, season(false)))
    assert.deepEqual(await row(db, s.user_id), { xp: 0, level: 1 })
  } finally { await db.close() }
})

const progressRow = async (db: Db, id: string) => (await db.query<{ highest_level: number; version: number; allocated: Record<string, number> }>('select highest_level, version, allocated from ascension_progress where student_id=$1', [id]))[0]
const events = async (db: Db, id: string, kind?: string) => (await db.query<{ kind: string; payload: Record<string, unknown> }>('select kind, payload from ascension_events where student_id=$1 and ($2::text is null or kind=$2) order by id', [id, kind ?? null]))
const spent = (a: Record<string, number>) => Object.values(a).reduce((x, y) => x + y, 0)

test('migration applied after XP already moved: backfill records the current level, later awards keep syncing', async () => {
  const db = await dbWithoutAscension()
  try {
    const s = await newStudent(db)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 400, actorId: null }))      // level 9 before the migration
    const before = await row(db, s.user_id)
    assert.deepEqual(await migrate(db), ALL.filter(ASCENSION_FILES), 'only the Ascension migrations were pending')
    assert.equal((await progressRow(db, s.user_id)).highest_level, before.level)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 200, actorId: null }))
    const after = await row(db, s.user_id)
    assert.ok(after.level > before.level)
    assert.equal((await progressRow(db, s.user_id)).highest_level, after.level)
    assert.deepEqual((await events(db, s.user_id, 'level')).map(e => e.payload), [{ from: before.level, to: after.level }])
  } finally { await db.close() }
})

test('XP corrections: undoing an award keeps lifetime points; regaining or reversing a correction never re-awards them', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db), u = student(s.user_id), a = await admin(db)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 475, actorId: a.id, requestId: uuid() }))   // level 11
    const [big] = await db.query<{ id: string }>('select id::text as id from xp_events where student_id=$1', [s.user_id])
    const lvl = (await row(db, s.user_id)).level
    let p = await db.tx(q => ownProgress(q, u))
    assert.equal(p.highestLevel, lvl); assert.equal(p.unspent, 3 * (lvl - 1))
    await db.tx(q => allocateOwn(q, u, { ...emptyAllocation(), int: 4, wis: 2 }, p.version, uuid()))
    await db.tx(q => undoXp(q, big.id, a.id))                                                              // correction to level 1
    assert.deepEqual(await row(db, s.user_id), { xp: 0, level: 1 })
    p = await db.tx(q => ownProgress(q, u))
    assert.equal(p.highestLevel, lvl, 'lifetime level is a high-water mark')
    assert.equal(p.unspent, 3 * (lvl - 1) - 6, 'points earned and spent are kept')
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: -1, actorId: a.id }))                      // no-op at 0 XP
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 475, actorId: a.id, requestId: uuid() }))   // regain the same level
    p = await db.tx(q => ownProgress(q, u))
    assert.equal(p.highestLevel, lvl); assert.equal(p.unspent, 3 * (lvl - 1) - 6, 'regain awards nothing twice')
    assert.equal((await events(db, s.user_id, 'level')).length, 1, 'one lifetime level event')
    // Level rewards (existing engine): the per-season level boxes are not granted twice for the regained levels.
    const boxes = await db.query<{ n: number }>("select count(*)::int as n from loot_boxes where student_id=$1 and source_ref like 'level:%'", [s.user_id])
    assert.equal(boxes[0].n, lvl - 1)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 60, actorId: a.id }))                       // a new lifetime high
    p = await db.tx(q => ownProgress(q, u))
    const now = (await row(db, s.user_id)).level
    assert.ok(now > lvl); assert.equal(p.highestLevel, now); assert.equal(p.unspent, 3 * (now - 1) - 6)
  } finally { await db.close() }
})

test('duplicate XP request (same request id) syncs the lifetime level once', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db), id = uuid()
    for (let i = 0; i < 3; i++) await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 300, actorId: null, requestId: id }))
    assert.equal((await row(db, s.user_id)).xp, 300)
    assert.equal((await events(db, s.user_id, 'level')).length, 1)
    assert.equal((await progressRow(db, s.user_id)).version, 1)
  } finally { await db.close() }
})

test('Ascension never changes character, inventory, equipment, companion, achievements, rewards or academic records', async () => {
  const db = await freshDb()
  try {
    const [s] = await db.query<{ user_id: string }>(`select s.user_id from students s where s.xp > 200 and s.race_id is not null
      and exists (select 1 from inventory i where i.student_id = s.user_id) and exists (select 1 from achievements_earned e where e.student_id = s.user_id)
      order by s.crawler_name limit 1`)
    assert.ok(s, 'a seeded fictional student with inventory and achievements')
    const snapshot = async () => (await db.query(`select s.race_id, s.class_id, s.equipped, s.prefs, s.salvage, s.crawler_name, s.lifetime_xp,
      (select coalesce(json_agg(json_build_array(i.content_id, i.quantity) order by i.content_id), '[]') from inventory i where i.student_id = s.user_id) as inv,
      (select coalesce(json_agg(e.achievement_id order by e.achievement_id), '[]') from achievements_earned e where e.student_id = s.user_id) as ach,
      (select count(*)::int from loot_boxes b where b.student_id = s.user_id) as boxes,
      (select count(*)::int from objective_progress o where o.student_id = s.user_id) as objectives,
      (select count(*)::int from xp_events x where x.student_id = s.user_id) as ledger
      from students s where s.user_id = $1`, [s.user_id]))[0]
    const before = await snapshot()
    const u = student(s.user_id), a = await admin(db)
    let p = await db.tx(q => ownProgress(q, u))
    assert.ok(p.unspent >= 3)
    await db.tx(q => allocateOwn(q, u, { ...emptyAllocation(), str: 1, cha: 2 }, p.version, uuid()))
    p = await db.tx(q => ownProgress(q, u))
    await db.tx(q => selectOwnStage(q, u, 'initiate', p.version, uuid()))
    await db.tx(q => resetForStudent(q, a, s.user_id, 'Fictional respec request', uuid()))
    assert.deepEqual(await snapshot(), before)
  } finally { await db.close() }
})

test('cross-student and cross-teacher isolation', async () => {
  const db = await freshDb()
  try {
    const s1 = await newStudent(db), s2 = await newStudent(db)
    await db.tx(q => awardXp(q, { studentId: s1.user_id, delta: 100, actorId: null }))
    await db.tx(q => awardXp(q, { studentId: s2.user_id, delta: 100, actorId: null }))
    const p1 = await db.tx(q => ownProgress(q, student(s1.user_id))), p2 = await db.tx(q => ownProgress(q, student(s2.user_id)))
    const id = uuid(), add = { ...emptyAllocation(), dex: 1 }
    await db.tx(q => allocateOwn(q, student(s1.user_id), add, p1.version, id))
    await assert.rejects(db.tx(q => allocateOwn(q, student(s2.user_id), add, p2.version, id)), /Request ID already used/, "another student's request id is not replayed")
    assert.equal(spent((await progressRow(db, s2.user_id)).allocated), 0)
    // A teacher of another class cannot reset this student; a staff account is not a student.
    const [t2] = await db.query<{ id: string }>("insert into app_users(role, username, display_name) values ('teacher', $1, 'Fictional Teacher Two') returning id", [`fict.t2.${uuid().slice(0, 6)}`])
    await db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Fictional Other Class', '7th', 9, '7th', $1)", [t2.id])
    const other = { id: t2.id, role: 'teacher' } as SessionUser
    await assert.rejects(db.tx(q => resetForStudent(q, other, s1.user_id, 'Not my student', uuid())))
    await assert.rejects(db.tx(q => ownProgress(q, other)), /Student authorization required/)
    await assert.rejects(db.tx(q => allocateOwn(q, other, add, 0, uuid())), /Student authorization required/)
    assert.equal(spent((await progressRow(db, s1.user_id)).allocated), 1)
    const resets = await db.query("select 1 from ascension_events where kind='reset'")
    assert.equal(resets.length, 0)
  } finally { await db.close() }
})

test('season reset: lifetime level, points and unlocked appearance survive; regain within the new season awards nothing twice', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db), u = student(s.user_id), a = await admin(db)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 300, actorId: null }))
    const lvl = (await row(db, s.user_id)).level
    let p = await db.tx(q => ownProgress(q, u))
    await db.tx(q => selectOwnStage(q, u, 'adventurer', p.version, uuid()))
    await db.tx(async q => startSeason(q, a, season(false)))
    assert.deepEqual(await row(db, s.user_id), { xp: 0, level: 1 })
    p = await db.tx(q => ownProgress(q, u))
    assert.equal(p.highestLevel, lvl); assert.equal(p.selectedStage, 'adventurer'); assert.equal(p.unspent, 3 * (lvl - 1))
    // The unlocked stage can still be chosen at season level 1; a stage above the lifetime level cannot.
    await db.tx(q => selectOwnStage(q, u, 'initiate', p.version, uuid()))
    p = await db.tx(q => ownProgress(q, u))
    await assert.rejects(db.tx(q => selectOwnStage(q, u, 'champion', p.version, uuid())), /not unlocked/)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 300, actorId: null }))
    p = await db.tx(q => ownProgress(q, u))
    assert.equal(p.highestLevel, lvl); assert.equal(p.unspent, 3 * (lvl - 1))
    // carryXp keeps levels: nothing to preserve, nothing changes.
    const v = (await progressRow(db, s.user_id)).version
    await db.tx(async q => startSeason(q, a, season(true)))
    assert.equal((await progressRow(db, s.user_id)).version, v)
  } finally { await db.close() }
})

// ─────────────────────────── real parallel connections (TEST_DATABASE_URL → throwaway PostgreSQL 16) ───────────────────────────
const NEEDS_PG = !process.env.TEST_DATABASE_URL && 'requires TEST_DATABASE_URL (throwaway local PostgreSQL)'
const settle = <T>(ps: Promise<T>[]) => Promise.allSettled(ps)
const errors = (rs: PromiseSettledResult<unknown>[]) => rs.filter(r => r.status === 'rejected').map(r => ((r as PromiseRejectedResult).reason as Error).message)

test('concurrency: two allocations against the same version — exactly one is saved, never overspending', { skip: NEEDS_PG }, async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db), u = student(s.user_id)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 90, actorId: null }))    // level 3 → 6 points
    const p = await db.tx(q => ownProgress(q, u))
    const rs = await settle([0, 1].map(() => db.tx(q => allocateOwn(q, u, { ...emptyAllocation(), con: 5 }, p.version, uuid()))))
    assert.equal(rs.filter(r => r.status === 'fulfilled').length, 1)
    assert.match(errors(rs)[0], /Progress changed/)
    assert.equal((await progressRow(db, s.user_id)).allocated.con, 5)
    assert.equal((await events(db, s.user_id, 'allocate')).length, 1)
  } finally { await db.close() }
})

test('concurrency: the same allocation retried on two connections at once is applied once (replay)', { skip: NEEDS_PG }, async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db), u = student(s.user_id)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 90, actorId: null }))
    const p = await db.tx(q => ownProgress(q, u)), id = uuid()
    const rs = await settle([0, 1, 2].map(() => db.tx(q => allocateOwn(q, u, { ...emptyAllocation(), wis: 2 }, p.version, id))))
    assert.deepEqual(errors(rs), [])
    assert.equal((await progressRow(db, s.user_id)).allocated.wis, 2)
    assert.equal((await events(db, s.user_id, 'allocate')).length, 1)
  } finally { await db.close() }
})

test('concurrency: XP level-ups racing allocations and a season reset — no deadlock, exact lifetime level, no overspend', { skip: NEEDS_PG }, async () => {
  const db = await freshDb()
  try {
    const a = await admin(db), kids = [await newStudent(db), await newStudent(db), await newStudent(db)]
    for (const k of kids) await db.tx(q => awardXp(q, { studentId: k.user_id, delta: 45, actorId: null }))   // level 2
    const work: Promise<unknown>[] = []
    for (const k of kids) {
      const u = student(k.user_id)
      for (let i = 0; i < 4; i++) work.push(db.tx(q => awardXp(q, { studentId: k.user_id, delta: 45, actorId: a.id, requestId: uuid() })))
      work.push(db.tx(async q => { const p = await ownProgress(q, u); return allocateOwn(q, u, { ...emptyAllocation(), str: 1 }, p.version, uuid()) }))
    }
    work.push(db.tx(async q => startSeason(q, a, season(false))))
    const rs = await settle(work)
    assert.deepEqual(errors(rs).filter(m => !/Progress changed/.test(m)), [], 'only optimistic-version refusals are allowed')
    for (const k of kids) {
      const p = await progressRow(db, k.user_id)
      const [{ peak }] = await db.query<{ peak: number }>(`select max(resulting_xp)::int as peak from xp_events where student_id = $1`, [k.user_id])
      const thresholds = [0, 45, 90, 135, 180, 225]
      const peakLevel = thresholds.filter(t => peak >= t).length
      assert.equal(p.highest_level, peakLevel, 'lifetime level equals the highest level the ledger ever reached')
      assert.ok(spent(p.allocated) <= 3 * (p.highest_level - 1))
    }
  } finally { await db.close() }
})
