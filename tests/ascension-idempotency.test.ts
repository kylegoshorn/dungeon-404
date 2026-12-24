// Ascension request idempotency (independent review L-1) and migration readiness (L-2). Fictional data only.
// The "student panel" below is driven exactly as src/app/crawler/character/ascension.tsx drives the server actions:
// one request id per (kind, version, canonical payload) from createRequestKeys; settle() only after a definitive answer;
// a lost response keeps the id. Runs on PGlite by default; with TEST_DATABASE_URL on the throwaway PostgreSQL 16.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { freshDb, newStudent, uuid } from './helpers.ts'
import type { Db } from '../src/lib/db.ts'
import { awardXp, undoXp } from '../src/lib/game/engine.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import { allocateOwn, ascensionReady, NOT_READY, ownProgress, selectOwnStage } from '../src/lib/ascension/server.ts'
import { emptyAllocation, type Attributes } from '../src/lib/ascension/attributes.ts'
import { allocationInput, canonical, createRequestKeys, requestSignature } from '../src/lib/ascension/request-keys.ts'
import type { EvolutionStage } from '../src/lib/ascension/evolution.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const student = (id: string) => ({ id, role: 'student' } as SessionUser)
const plus = (k: keyof Attributes, n: number) => ({ ...emptyAllocation(), [k]: n })
const progressRow = async (db: Db, id: string) => (await db.query<{ highest_level: number; version: number; allocated: Attributes; selected_stage: string | null }>(
  'select highest_level, version, allocated, selected_stage from ascension_progress where student_id=$1', [id]))[0]
const eventCount = async (db: Db, id: string, kind: string) => (await db.query<{ n: number }>('select count(*)::int as n from ascension_events where student_id=$1 and kind=$2', [id, kind]))[0].n

/** The panel's request logic, against the real server functions. `lose` drops the response after the server commits. */
function panel(db: Db, user: SessionUser, initialVersion: number) {
  const keys = createRequestKeys()
  let version = initialVersion
  async function send<T extends { version: number }>(kind: 'allocate' | 'appearance', input: unknown, call: (key: string, v: number) => Promise<T>, lose = false) {
    const v = version, key = keys.keyFor(kind, v, input)
    let r: T
    try { r = await call(key, v) } catch (e) { keys.settle(kind, v, input); return { ok: false as const, error: (e as Error).message, key } }
    if (lose) return { ok: 'lost' as const, key }                       // committed, but the browser never heard back
    keys.settle(kind, v, input); version = r.version
    return { ok: true as const, data: r, key }
  }
  return {
    get version() { return version },
    refresh: async () => { version = (await db.tx(q => ownProgress(q, user))).version },
    allocate: (a: Attributes, lose = false) => { const input = allocationInput(a); return send('allocate', input, (k, v) => db.tx(q => allocateOwn(q, user, input, v, k)), lose) },
    select: (stage: EvolutionStage, lose = false) => send('appearance', { stage }, (k, v) => db.tx(q => selectOwnStage(q, user, stage, v, k)), lose),
    keys,
  }
}

async function levelledStudent(db: Db, xp = 400) {
  const s = await newStudent(db), u = student(s.user_id)
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: xp, actorId: null }))
  return { s, u, p: await db.tx(q => ownProgress(q, u)) }
}

test('L-1 keys: identical payloads share an id; key order is irrelevant; any change or a new version gets a new id', () => {
  let n = 0
  const keys = createRequestKeys(() => `id-${++n}`)
  const a = keys.keyFor('allocate', 3, { str: 1, dex: 0, con: 0, int: 0, wis: 0, cha: 0 })
  assert.equal(keys.keyFor('allocate', 3, { cha: 0, wis: 0, int: 0, con: 0, dex: 0, str: 1 }), a, 'same payload in another key order')
  assert.notEqual(keys.keyFor('allocate', 3, { str: 0, dex: 1, con: 0, int: 0, wis: 0, cha: 0 }), a, 'changed allocation')
  assert.notEqual(keys.keyFor('allocate', 4, { str: 1, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }), a, 'same allocation against a new version')
  assert.notEqual(keys.keyFor('appearance', 3, { stage: 'initiate' }), keys.keyFor('appearance', 3, { stage: 'adventurer' }), 'changed evolution')
  keys.settle('allocate', 3, { str: 1, dex: 0, con: 0, int: 0, wis: 0, cha: 0 })
  assert.notEqual(keys.keyFor('allocate', 3, { str: 1, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }), a, 'after a definitive answer a new attempt is a new request')
  assert.equal(canonical({ b: 1, a: { d: [2, { y: 1, x: 0 }], c: undefined } }), '{"a":{"d":[2,{"x":0,"y":1}]},"b":1}')
  assert.equal(requestSignature('allocate', 1, { a: 1, b: 2 }), requestSignature('allocate', 1, { b: 2, a: 1 }))
})

test('L-1: a lost allocation response retried identically is applied exactly once', async () => {
  const db = await freshDb()
  try {
    const { s, u, p } = await levelledStudent(db)
    const ui = panel(db, u, p.version)
    const lost = await ui.allocate(plus('str', 2), true)
    assert.equal(lost.ok, 'lost')
    const retry = await ui.allocate(plus('str', 2))                                       // the student presses again
    assert.equal(retry.ok, true); assert.equal(retry.key, lost.key, 'the retry reused the request id')
    const row = await progressRow(db, s.user_id)
    assert.equal(row.allocated.str, 2, 'applied once, not twice')
    assert.equal(row.version, p.version + 1)
    assert.equal(await eventCount(db, s.user_id, 'allocate'), 1)
    assert.equal(ui.version, row.version, 'the panel caught up with the server')
  } finally { await db.close() }
})

test('L-1: after a lost response, a CHANGED allocation gets a new id and is refused as stale — never duplicated, never "already used"; controls recover', async () => {
  const db = await freshDb()
  try {
    const { s, u, p } = await levelledStudent(db)
    const ui = panel(db, u, p.version)
    const lost = await ui.allocate(plus('str', 2), true)
    const changed = await ui.allocate(plus('dex', 1))
    assert.equal(changed.ok, false); assert.notEqual(changed.key, lost.key)
    assert.match((changed as { error: string }).error, /^Progress changed/, 'stale version still rejected')
    assert.doesNotMatch((changed as { error: string }).error, /already used/)
    let row = await progressRow(db, s.user_id)
    assert.deepEqual([row.allocated.str, row.allocated.dex, row.version], [2, 0, p.version + 1], 'only the first change exists')
    await ui.refresh()                                                                    // what router.refresh does
    const again = await ui.allocate(plus('dex', 1))
    assert.equal(again.ok, true)
    row = await progressRow(db, s.user_id)
    assert.deepEqual([row.allocated.str, row.allocated.dex, row.version], [2, 1, p.version + 2])
    assert.equal(await eventCount(db, s.user_id, 'allocate'), 2)
  } finally { await db.close() }
})

test('L-1: the same allocation made deliberately twice is applied twice (new version → new id), within the available points', async () => {
  const db = await freshDb()
  try {
    const { s, u, p } = await levelledStudent(db)
    const ui = panel(db, u, p.version)
    const one = await ui.allocate(plus('con', 1)), two = await ui.allocate(plus('con', 1))
    assert.equal(one.ok, true); assert.equal(two.ok, true); assert.notEqual(one.key, two.key)
    assert.equal((await progressRow(db, s.user_id)).allocated.con, 2)
    assert.equal(await eventCount(db, s.user_id, 'allocate'), 2)
  } finally { await db.close() }
})

test('L-1: the pre-fix behavior (one id reused for a changed allocation) is what wedged the panel; the server still refuses it', async () => {
  const db = await freshDb()
  try {
    const { u, p } = await levelledStudent(db)
    const id = uuid()
    await db.tx(q => allocateOwn(q, u, plus('str', 1), p.version, id))                   // committed; response lost
    await assert.rejects(() => db.tx(q => allocateOwn(q, u, plus('dex', 1), p.version, id)), /already used for a different action/)
  } finally { await db.close() }
})

test('L-1: evolution — lost selection replayed once; a different stage gets a new id and a stale version is refused', async () => {
  const db = await freshDb()
  try {
    const { s, u, p } = await levelledStudent(db)                                          // level ≥ 5: two stages open
    assert.ok(p.highestLevel >= 5)
    const ui = panel(db, u, p.version)
    const lost = await ui.select('adventurer', true)
    const other = await ui.select('initiate')
    assert.equal(other.ok, false); assert.notEqual(other.key, lost.key); assert.match((other as { error: string }).error, /^Progress changed/)
    const retry = await ui.select('adventurer')
    assert.equal(retry.ok, true); assert.equal(retry.key, lost.key)
    let row = await progressRow(db, s.user_id)
    assert.deepEqual([row.selected_stage, row.version], ['adventurer', p.version + 1])
    assert.equal(await eventCount(db, s.user_id, 'appearance'), 1)
    const back = await ui.select('initiate')
    assert.equal(back.ok, true)
    row = await progressRow(db, s.user_id)
    assert.deepEqual([row.selected_stage, row.version], ['initiate', p.version + 2])
    assert.equal(await eventCount(db, s.user_id, 'appearance'), 2)
    await assert.rejects(() => db.tx(q => selectOwnStage(q, u, 'champion', row.version, uuid())), /not unlocked/)
  } finally { await db.close() }
})

test('L-1: a lost response followed by an XP level-up: the identical retry still replays once and points stay exact', async () => {
  const db = await freshDb()
  try {
    const { s, u, p } = await levelledStudent(db)
    const ui = panel(db, u, p.version)
    await ui.allocate(plus('int', 3), true)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 200, actorId: null }))     // version moves on the server
    const retry = await ui.allocate(plus('int', 3))
    assert.equal(retry.ok, true)
    const row = await progressRow(db, s.user_id), fresh = await db.tx(q => ownProgress(q, u))
    assert.equal(row.allocated.int, 3); assert.equal(await eventCount(db, s.user_id, 'allocate'), 1)
    assert.equal(fresh.unspent, 3 * (fresh.highestLevel - 1) - 3)
  } finally { await db.close() }
})

test('L-1: the student panel uses the payload-keyed store and recovers from lost responses and stale versions', () => {
  // Allocation lives in Character Attributes (My Crawler); evolution stays on the character page. Same rules in both.
  for (const [file, kind] of [['../src/app/crawler/identity/attributes.tsx', 'allocate'], ['../src/app/crawler/character/ascension.tsx', 'appearance']]) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\s+/g, '')
    assert.match(src, /createRequestKeys\(\)/)
    assert.ok(src.includes(`keyFor('${kind}',version,input)`) && src.includes(`settle('${kind}',version,input)`), file)
    assert.doesNotMatch(src, /randomUUID/, 'no per-attempt id outside the store')
    assert.equal((src.match(/catch\{setMsg\(LOST\)\}/g) ?? []).length, 1, 'a thrown action (lost response) ends pending with a message and keeps the id')
    assert.match(src, /initial\.version>data\.version/, 'fresh server data replaces stale local data')
  }
  const server = readFileSync(new URL('../src/lib/ascension/server.ts', import.meta.url), 'utf8')
  assert.match(server, /import \{ canonical \} from '.\/request-keys.ts'/, 'client and server compare payloads the same way')
})

// ── L-2: migration readiness ───────────────────────────────────────────────────────────────────────────────

for (const missing of ['ascension_events', 'ascension_progress'] as const) {
  test(`L-2: with only ${missing} missing, Ascension is "not ready", the panel is hidden and XP and season resets still work`, async () => {
    const db = await freshDb()
    try {
      const s = await newStudent(db)
      assert.equal(await ascensionReady(db), true)
      await db.query(`drop table ${missing}`)
      assert.equal(await ascensionReady(db), false, 'both tables are required')
      await assert.rejects(() => db.tx(q => ownProgress(q, student(s.user_id))), new RegExp(NOT_READY.slice(0, 30)))
      await assert.rejects(() => db.tx(q => allocateOwn(q, student(s.user_id), plus('str', 1), 0, uuid())), new RegExp(NOT_READY.slice(0, 30)))
      const award = await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 300, actorId: null, requestId: uuid() }))
      assert.ok(award.level > 1, 'XP protection: awards work')
      const [ev] = await db.query<{ id: string }>('select id::text as id from xp_events where student_id=$1 order by xp_events.id desc limit 1', [s.user_id])
      const [a] = await db.query<{ id: string }>("select id from app_users where role='admin' limit 1")
      await db.tx(q => undoXp(q, ev.id, a.id))
      await db.tx(q => startSeason(q, { id: a.id, role: 'admin' } as SessionUser, { name: `Fictional ${uuid().slice(0, 6)}`, theme: '', startsOn: '2027-01-04', endsOn: '2027-03-19', copyObjectives: false, carryXp: false }))
      const [r] = await db.query<{ xp: number; level: number }>('select xp, level from students where user_id=$1', [s.user_id])
      assert.deepEqual(r, { xp: 0, level: 1 }, 'season-reset protection: the reset completed')
    } finally { await db.close() }
  })
}

test('L-2: the character page gates the panel on ascensionReady (both tables), not on one table', () => {
  const src = readFileSync(new URL('../src/app/crawler/character/page.tsx', import.meta.url), 'utf8')
  assert.match(src, /\(await ascensionReady\(db\)\) \? await db\.tx\(q => ownProgress\(q,user\)\) : null/)
  assert.doesNotMatch(src, /to_regclass/)
})
