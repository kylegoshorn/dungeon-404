// SPRINT 1 PREPARATION · retries and simultaneous requests. The real proof is the PostgreSQL 17 run (TEST_DATABASE_URL set),
// where every call has its own connection. In-memory the same calls run one after the other.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awardAchievement, revokeAchievement, undoXp } from '../../../src/lib/game/engine.ts'
import { ALL_ON, openChapter, settleClass, type Switches } from './settle.ts'
import { ours, WEEKS, world } from './world.ts'

const end = WEEKS[0].at(-1)!
/** Lets `n` runs prepare their list first and only then write, so that they really meet. */
const gate = (n: number) => { let open!: () => void, waiting = 0; const all = new Promise<void>(r => { open = r }); return async () => { if (++waiting === n) open(); await all } }
const parallel = !!process.env.TEST_DATABASE_URL
async function ready() {
  const w = await world('8th', 6), sw: Switches = { ...ALL_ON, chapter: { approvedAt: '2026-12-20T12:00:00.000Z', seasonId: w.season } }
  await openChapter(w.db, w.season)
  for (const day of WEEKS[0]) { await w.check(day, Object.fromEntries(w.students.map(s => [s, 3]))); await w.bell(day, Object.fromEntries(w.students.map(s => [s, { answer: 'on time' as const }]))) }
  for (const s of w.students) await w.xp(s, 'Great question', WEEKS[0][0])
  const go = (before?: () => Promise<void>) => settleClass(w.db, w.room, w.season, end, sw, before)
  const rows = async () => (await w.db.query<{ n: number }>("select count(*)::int as n from achievements_earned where student_id = any($1::uuid[])", [w.students]))[0].n
  return { w, go, rows }
}

test('eight runs at the same moment award every badge once and pay every reward once', async () => {
  const { w, go, rows } = await ready()
  try {
    const first = await rows(), meet = parallel ? gate(8) : undefined
    const results = await Promise.all(Array.from({ length: 8 }, () => go(meet)))
    const awarded = results.reduce((n, r) => n + r.awarded, 0); assert.equal(await rows(), first + awarded); assert.ok(awarded >= 6 * 5)
    const twice = await w.db.query("select student_id, payload->>'achievementId' as a from announcements where kind = 'achievement' group by 1, 2 having count(*) > 1 and student_id = any($1::uuid[])", [w.students]); assert.deepEqual(twice, [], 'one message per badge')
    assert.deepEqual(await w.db.query("select 1 from inventory where student_id = any($1::uuid[]) and source like 'achievement:%' and quantity > 1", [w.students]), [], 'one reward per badge')
    assert.equal((await go()).awarded, 0)
    for (const s of w.students) assert.ok(ours(await w.earned(s)).length >= 5)
  } finally { await w.close() }
})

test('the teacher awards by hand in the same moment: one badge, one message', async () => {
  const { w, go } = await ready()
  try {
    const meet = parallel ? gate(2) : undefined, [a] = w.students
    const byHand = (async () => { await meet?.(); return w.db.tx(q => awardAchievement(q, a, 'ach-great-question', w.teacher.id)) })()
    await Promise.all([go(meet), byHand])
    const [n] = await w.db.query("select count(*)::int as n from announcements where student_id = $1 and payload->>'achievementId' = 'ach-great-question'", [a]); assert.equal(n.n, 1)
    assert.equal((await w.earned(a)).filter(x => x === 'ach-great-question').length, 1)
  } finally { await w.close() }
})

test('a correction that lands between planning and writing wins', async () => {
  const { w, go } = await ready()
  try {
    const [a, b, c] = w.students, [e] = await w.db.query("select id::text from xp_events where student_id = $1 and reason = 'Great question'", [a])
    await w.db.tx(q => awardAchievement(q, b, 'ach-great-question', w.teacher.id))
    await go(async () => { // all three happen after the run has made its list
      await w.db.tx(q => undoXp(q, e.id, w.teacher.id))
      await w.db.tx(q => revokeAchievement(q, b, 'ach-great-question', w.teacher.id))
      await w.db.query(`insert into bell_review_flags(session_id, student_id, category, source, created_by) select session_id, student_id, 'other', 'teacher', $2 from bell_roster where student_id = $1`, [c, w.teacher.id])
    })
    const [x, y, z] = await Promise.all([a, b, c].map(s => w.earned(s)))
    assert.ok(!x.includes('ach-great-question'), 'undone XP'); assert.ok(!y.includes('ach-great-question'), 'taken back'); assert.ok(!z.some(i => i.startsWith('ach-bell-')), 'flagged answers')
    assert.ok(x.includes('ach-bell-first-signal') && z.includes('ach-great-question'), 'everything else is awarded')
  } finally { await w.close() }
})

test('one student failing does not lose the others, and the next run finishes the rest', async () => {
  const { w, go } = await ready()
  try {
    const last = [...w.students].sort().at(-1)!
    await w.db.query(`create or replace function fail_once() returns trigger language plpgsql as $$ begin if new.student_id = '${last}'::uuid then raise exception 'fictional connection loss'; end if; return new; end $$`)
    await w.db.query('create trigger fail_once before insert on achievements_earned for each row execute function fail_once()')
    await assert.rejects(go(), /fictional connection loss/)
    assert.deepEqual(ours(await w.earned(last)), [], 'nothing half-written'); assert.ok(ours(await w.earned([...w.students].sort()[0])).length > 0)
    await w.db.query('drop trigger fail_once on achievements_earned'); assert.ok((await go()).awarded > 0); assert.ok(ours(await w.earned(last)).length > 0); assert.equal((await go()).awarded, 0)
  } finally { await w.close() }
})

test('a correction still being saved: the run waits for it instead of reading the old state', { skip: parallel ? false : 'needs a second connection (PostgreSQL)' }, async () => {
  const { w, go } = await ready()
  try {
    const [a] = w.students, [e] = await w.db.query("select id::text from xp_events where student_id = $1 and reason = 'Great question'", [a])
    const waiting = async () => (await w.db.query<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0].n
    let run!: Promise<unknown>
    await w.db.tx(async q => {
      await undoXp(q, e.id, w.teacher.id); run = go()
      for (let i = 0; i < 400 && !(await waiting()); i++) await new Promise(r => setTimeout(r, 10))
    })
    await run; const list = await w.earned(a)
    assert.ok(!list.includes('ach-great-question')); assert.ok(list.includes('ach-bell-first-signal'))
  } finally { await w.close() }
})
