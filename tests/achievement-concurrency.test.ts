// Automatic achievements: retries and simultaneous requests. The real proof is the PostgreSQL 17 run (TEST_DATABASE_URL set),
// where every call has its own connection. In memory the same calls run one after the other.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awardAchievement, revokeAchievement, undoXp } from '../src/lib/game/engine.ts'
import { approveNextQuarter, setSwitches } from '../src/lib/achievements/control.ts'
import { startQuarterBadges, lockedSettings } from '../src/lib/achievements/engine.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import { SWITCHES } from '../src/lib/achievements/texts.ts'
import { ours, WEEKS, world } from './helpers-achievements.ts'

const end = WEEKS[0].at(-1)!
/** Lets `n` runs prepare their list first and only then write, so that they really meet. */
const gate = (n: number) => { let open!: () => void, waiting = 0; const all = new Promise<void>(r => { open = r }); return async () => { if (++waiting === n) open(); await all } }
/** Runs once for each run, before its first student. */
const once = (fn: () => Promise<unknown>) => { let done: Promise<unknown> | undefined; return async () => { await (done ??= fn()) } }
const parallel = !!process.env.TEST_DATABASE_URL
async function ready() {
  const w = await world('8th', 6); await w.on(SWITCHES, true)
  for (const day of WEEKS[0]) { await w.check(day, Object.fromEntries(w.students.map(s => [s, 3]))); await w.bell(day, Object.fromEntries(w.students.map(s => [s, { answer: 'on time' as const }]))) }
  for (const s of w.students) await w.xp(s, 'Great question', WEEKS[0][0])
  const go = (before?: () => Promise<void>) => w.run(end, w.season, before)
  const rows = async () => (await w.db.query<{ n: number }>("select count(*)::int as n from achievements_earned where student_id = any($1::uuid[])", [w.students]))[0].n
  return { w, go, rows }
}

test('eight runs at the same moment award every badge once, with one message for each student', async () => {
  const { w, go, rows } = await ready()
  try {
    const first = await rows(), meet = parallel ? gate(8) : undefined
    const results = await Promise.all(Array.from({ length: 8 }, () => go(meet && once(meet))))
    const awarded = results.reduce((n, r) => n + r.awarded, 0); assert.equal(await rows(), first + awarded); assert.ok(awarded >= 6 * 5); assert.ok(results.every(r => !r.failed && !r.stopped))
    assert.equal(results.reduce((n, r) => n + r.students, 0), 6)
    const said = await w.db.query("select student_id, count(*)::int as n from announcements where payload->>'automatic' = 'true' and student_id = any($1::uuid[]) group by 1", [w.students]); assert.deepEqual(said.map(x => x.n), Array(6).fill(1))
    assert.equal((await w.db.query("select 1 from audit_log where action = 'achievement.auto' and entity_id = any($1::text[])", [w.students])).length, 6)
    assert.deepEqual(await w.db.query("select 1 from inventory where student_id = any($1::uuid[]) and source like 'achievement:%' and quantity > 1", [w.students]), [], 'one title per badge')
    assert.equal((await go()).awarded, 0); for (const s of w.students) assert.ok(ours(await w.earned(s)).length >= 5)
  } finally { await w.close() }
})

test('the teacher awards by hand in the same moment: one badge, one message', async () => {
  const { w, go } = await ready()
  try {
    const meet = parallel ? gate(2) : undefined, [a] = w.students
    const byHand = (async () => { await meet?.(); return w.db.tx(q => awardAchievement(q, a, 'ach-great-question', w.teacher.id)) })()
    await Promise.all([go(meet && once(meet)), byHand])
    const said = await w.db.query("select payload from announcements where student_id = $1 and kind = 'achievement' and (payload->>'achievementId' = 'ach-great-question' or payload->'achievementIds' ? 'ach-great-question')", [a]); assert.equal(said.length, 1)
    assert.equal((await w.earned(a)).filter(x => x === 'ach-great-question').length, 1)
  } finally { await w.close() }
})

test('a correction that lands between planning and writing wins', async () => {
  const { w, go } = await ready()
  try {
    const [a, b, c] = w.students, [e] = await w.db.query("select id::text from xp_events where student_id = $1 and reason = 'Great question'", [a])
    await w.db.tx(q => awardAchievement(q, b, 'ach-great-question', w.teacher.id))
    await go(once(async () => { // all three happen after the run has made its list
      await w.db.tx(q => undoXp(q, e.id, w.teacher.id))
      await w.db.tx(q => revokeAchievement(q, b, 'ach-great-question', w.teacher.id))
      await w.db.query(`insert into bell_review_flags(session_id, student_id, category, source, created_by) select session_id, student_id, 'other', 'teacher', $2 from bell_roster where student_id = $1`, [c, w.teacher.id])
    }))
    const [x, y, z] = await Promise.all([a, b, c].map(s => w.earned(s)))
    assert.ok(!x.includes('ach-great-question'), 'undone XP'); assert.ok(!y.includes('ach-great-question'), 'taken back'); assert.ok(!z.some(i => i.startsWith('ach-bell-')), 'flagged answers')
    assert.ok(x.includes('ach-bell-first-signal') && z.includes('ach-great-question'), 'everything else is awarded')
  } finally { await w.close() }
})

test('switching off in the middle of a run stops it at the next student', async () => {
  const { w, go } = await ready()
  try {
    let n = 0; const r = await go(async () => { if (++n === 3) await w.db.tx(q => setSwitches(q, w.admin, { on: false })) })
    assert.deepEqual([r.stopped, r.students], [true, 2]); const have = await Promise.all(w.students.map(async s => ours(await w.earned(s)).length > 0)); assert.equal(have.filter(Boolean).length, 2)
    await w.db.tx(q => setSwitches(q, w.admin, { on: true })); assert.equal((await go()).students, 4, 'the rest follows when it is switched on again')
  } finally { await w.close() }
})

test('one student failing does not lose the others, and the next run finishes the rest', async t => {
  const { w, go } = await ready(); t.mock.method(console, 'error', () => {})
  try {
    const [first, ...others] = [...w.students].sort()
    await w.db.query(`create or replace function fail_once() returns trigger language plpgsql as $$ begin if new.student_id = '${first}'::uuid and new.achievement_id = 'ach-great-question' then raise exception 'fictional connection loss'; end if; return new; end $$`)
    await w.db.query('create trigger fail_once before insert on achievements_earned for each row execute function fail_once()')
    const r = await go(); assert.deepEqual([r.failed, r.students], [1, 5]); assert.deepEqual(ours(await w.earned(first)), [], 'nothing half-written')
    assert.equal((await w.db.query("select 1 from announcements where student_id = $1 and payload->>'automatic' = 'true'", [first])).length, 0, 'and no message about it'); for (const s of others) assert.ok(ours(await w.earned(s)).length > 0)
    await w.db.query('drop trigger fail_once on achievements_earned'); assert.equal((await go()).students, 1); assert.ok(ours(await w.earned(first)).length > 0); assert.equal((await go()).awarded, 0)
  } finally { await w.close() }
})

test('the next quarter is started six times at the same moment: one quarter, one set of badges, one approval used', async () => {
  const w = await world('7th', 1)
  try {
    await w.on(SWITCHES); await w.db.tx(q => approveNextQuarter(q, w.admin))
    const start = () => w.db.tx(q => startSeason(q, w.admin as never, { name: 'Quarter 4: Fictional', theme: 'Fictional', startsOn: '2027-03-11', endsOn: '2027-05-21', copyObjectives: false, carryXp: false }))
    const all = parallel ? await Promise.allSettled(Array.from({ length: 6 }, start)) : [await Promise.resolve(start()).then(value => ({ status: 'fulfilled' as const, value }))], won = all.flatMap(r => (r.status === 'fulfilled' ? [r.value.id] : []))
    const quarters = await w.db.query("select distinct season_id from content where id like 'ach-ch-%'"), a = await lockedSettings(w.db, 'share')
    assert.equal(quarters.length, 1); assert.equal(a.opened.length, 1); assert.equal(a.next, null); assert.ok(won.includes(a.opened[0].id))
    assert.equal((await w.db.query("select 1 from content where id like 'ach-ch-%'")).length, 10); assert.equal((await w.db.query("select 1 from seasons where status = 'active'")).length, 1)
    // The same request for the same quarter again: nothing changes, not even the version.
    await Promise.all(Array.from({ length: 4 }, () => w.db.tx(q => startQuarterBadges(q, a.opened[0].id, w.season)))); assert.deepEqual(await lockedSettings(w.db, 'share'), a)
  } finally { await w.close() }
})

test('two switches changed at the same moment are both kept', async () => {
  const w = await world('8th', 1)
  try {
    const keys = SWITCHES.slice(0, 7); await Promise.all(keys.map(k => w.db.tx(q => setSwitches(q, w.admin, { badges: { [k]: true } })))); const a = await lockedSettings(w.db, 'share')
    assert.deepEqual([Object.keys(a.badges).sort(), a.version], [[...keys].sort(), 7])
  } finally { await w.close() }
})

test('a correction still being saved: the run neither waits for it nor reads the old state; the next one finishes', { skip: parallel ? false : 'needs a second connection (PostgreSQL)' }, async () => {
  const { w, go } = await ready()
  try {
    const [a] = w.students, [e] = await w.db.query("select id::text from xp_events where student_id = $1 and reason = 'Great question'", [a])
    await w.db.tx(async q => { await undoXp(q, e.id, w.teacher.id); const r = await go(); assert.deepEqual([r.left, r.students, r.failed], [1, 5, 0]) })
    assert.deepEqual(ours(await w.earned(a)), [], 'left alone while the correction was being saved')
    assert.equal((await go()).students, 1); const list = await w.earned(a)
    assert.ok(!list.includes('ach-great-question')); assert.ok(list.includes('ach-bell-first-signal'))
  } finally { await w.close() }
})

test('a correction that is saved in the very moment a run reaches the student is never overlooked', { skip: parallel ? false : 'needs a second connection (PostgreSQL)' }, async () => {
  const { w, go } = await ready()
  try {
    const a = [...w.students].sort()[0], [e] = await w.db.query("select id::text from xp_events where student_id = $1 and reason = 'Great question'", [a]); let over = false, run!: Promise<unknown>
    const waiting = async () => (await w.db.query<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0].n
    await w.db.tx(async q => { await undoXp(q, e.id, w.teacher.id); run = go().then(() => { over = true }); while (!over && !(await waiting())) await new Promise(r => setTimeout(r, 5)) })
    await run; await go(); const list = await w.earned(a); assert.ok(!list.includes('ach-great-question')); assert.ok(list.includes('ach-bell-first-signal'))
  } finally { await w.close() }
})
