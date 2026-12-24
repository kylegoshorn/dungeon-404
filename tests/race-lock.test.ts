import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, uuid } from './helpers.ts'
import { awardXp, chooseIdentity, correctRace, undoXp } from '../src/lib/game/engine.ts'
import { activeQuarter, raceLocked } from '../src/lib/game/race-lock.ts'
import { allocateOwn, ownProgress, peekProgress } from '../src/lib/ascension/server.ts'
import { assertStudents } from '../src/lib/access.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import type { Db, Row } from '../src/lib/db.ts'
import { readFileSync } from 'node:fs'

async function setup() {
  const db = await freshDb()
  const [s] = await db.query<Row>('select * from students order by crawler_name limit 1')
  await db.query(`update students set xp=0, level=1, race_id=null, class_id=null, identity_changed_at=null, prefs='{"appearance":"girl"}'::jsonb where user_id=$1`, [s.user_id])
  const [teacher] = await db.query<{ id: string }>("select c.teacher_id as id from classrooms c where c.id=$1", [s.classroom_id])
  const id = s.user_id as string
  return { db, id, teacher: teacher.id, me: async () => (await db.query<Row>('select * from students where user_id=$1', [id]))[0], choose: (c: object) => db.tx(q => chooseIdentity(q, id, c)) }
}
const nextQuarter = (db: Db, name: string, starts: string, ends: string) => db.tx(async q => { const [a] = await q.query<{ id: string }>("select id from app_users where role='admin' limit 1"); return startSeason(q, { id: a.id, role: 'admin' } as never, { name, startsOn: starts, endsOn: ends, theme: 'default', carryXp: false, copyObjectives: false }) })

test('all 30 races can be chosen at level 1', async () => {
  const { db, id, me, choose } = await setup()
  try {
    const races = await db.query<{ id: string }>("select id from content where kind='race' and status='published'")
    assert.equal(races.length, 30)
    for (const r of races) {
      await db.query("update students set race_id=null, prefs=prefs-'raceLock' where user_id=$1", [id])
      assert.deepEqual(await choose({ raceId: r.id }), { changed: true }, r.id)
      assert.equal((await me()).race_id, r.id)
    }
    await db.query("update students set race_id=null, prefs=prefs-'raceLock' where user_id=$1", [id])
    await assert.rejects(choose({ raceId: 'race-nope' }), /Unknown race/)
    const [k] = await db.query<{ id: string }>("select id from content where kind='class' limit 1"); await assert.rejects(choose({ raceId: k.id }), /Unknown race/)
  } finally { await db.close() }
})

test('a confirmed race is locked by the server for the quarter: repeats, other sessions, XP, levels and class changes do not open it', async () => {
  const { db, id, teacher, me, choose } = await setup()
  try {
    const both = await Promise.allSettled([choose({ raceId: 'race-goblin' }), choose({ raceId: 'race-catfolk' })])
    assert.equal(both.filter(r => r.status === 'fulfilled').length, 1, 'two devices at once: exactly one race wins')
    const mine = (await me()).race_id, other = mine === 'race-goblin' ? 'race-catfolk' : 'race-goblin'
    await assert.rejects(choose({ raceId: other }), /locked for .*next quarter.*teacher/)
    assert.deepEqual(await choose({ raceId: mine }), { changed: false }, 'the same race again changes nothing')
    await db.tx(q => awardXp(q, { studentId: id, delta: 400, actorId: teacher })); assert.ok((await me()).level > 3)
    await db.query('delete from sessions where user_id=$1', [id])                       // signed out everywhere
    await db.query("update students set identity_changed_at=null where user_id=$1", [id]) // the class cooldown is not the lock
    await assert.rejects(choose({ raceId: other }), /locked/)
    const [k] = await db.query<{ id: string }>("select id from content where kind='class' and data->>'unlockLevel' is null limit 1")
    await assert.rejects(choose({ raceId: other, classId: k.id }), /locked/); assert.equal((await me()).class_id, null, 'nothing is half saved')
    assert.deepEqual(await choose({ classId: k.id }), { changed: true }, 'the class is a separate choice')
    const s = await me(); assert.equal(s.race_id, mine); assert.equal(s.prefs.appearance, 'girl', 'boy or girl portrait is untouched'); assert.ok(raceLocked(s, await activeQuarter(db)))
    const log = await db.query<Row>("select metadata from audit_log where action='race.lock' and entity_id=$1", [id]); assert.deepEqual(log.map(l => l.metadata.to), [mine])
  } finally { await db.close() }
})

test('a class chosen on its own never locks the race, and a race never starts the class cooldown', async () => {
  const { db, id, teacher, me, choose } = await setup()
  try {
    await db.tx(q => awardXp(q, { studentId: id, delta: 400, actorId: teacher }))
    const ks = await db.query<{ id: string }>("select id from content where kind='class' and data->>'unlockLevel' is null order by id limit 2")
    await db.query("update students set race_id='race-slime' where user_id=$1", [id])
    await choose({ classId: ks[0].id }); assert.equal(raceLocked(await me(), await activeQuarter(db)), false)
    await choose({ raceId: 'race-ghost' }); assert.equal((await me()).identity_changed_at, null)
    await choose({ classId: ks[1].id }); await assert.rejects(choose({ classId: ks[0].id }), /available again/)
  } finally { await db.close() }
})

test('a new academic quarter opens the choice; the race carries over and earned points survive every race change', async () => {
  const { db, id, teacher, me, choose } = await setup()
  try {
    // An existing crawler from before this rule: race kept, not locked until they confirm it.
    await db.query("update students set race_id='race-slime' where user_id=$1", [id])
    assert.equal(raceLocked(await me(), await activeQuarter(db)), false)
    assert.deepEqual(await choose({ raceId: 'race-slime' }), { changed: true }, 'keeping the race confirms it')
    await assert.rejects(choose({ raceId: 'race-robot' }), /locked/)
    await db.tx(q => awardXp(q, { studentId: id, delta: 300, actorId: teacher }))
    const user = { id, role: 'student' } as never, p = await db.tx(q => ownProgress(q, user))
    await db.tx(q => allocateOwn(q, user, { str: 2, dex: 1, con: 0, int: 0, wis: 0, cha: 0 }, p.version, uuid()))
    const before = await peekProgress(db, id, (await me()).level)
    const [q1] = await db.query<{ e: string }>("select ends_on::text e from seasons where status='active'")
    const plus = (n: number) => new Date(Date.parse(q1.e) + n * 86400000).toISOString().slice(0, 10)
    await nextQuarter(db, 'Fictional Quarter 3', plus(1), plus(70))
    let s = await me(); assert.equal(s.race_id, 'race-slime', 'carried over'); assert.equal(s.level, 1); assert.equal(raceLocked(s, await activeQuarter(db)), false)
    assert.deepEqual(await choose({ raceId: 'race-robot' }), { changed: true }); await assert.rejects(choose({ raceId: 'race-slime' }), /Fictional Quarter 3/)
    s = await me(); assert.deepEqual(await peekProgress(db, id, s.level), before, 'highest level, spent and unspent points are the same')
  } finally { await db.close() }
})

test('teacher correction: reason required, own classes only, audited, and points are untouched', async () => {
  const { db, id, teacher, me, choose } = await setup()
  try {
    await choose({ raceId: 'race-goblin' })
    for (const reason of ['', 'ok', ' x ', 'x'.repeat(201)]) await assert.rejects(db.tx(q => correctRace(q, teacher, id, { raceId: 'race-ghost', reason })), /reason/)
    await assert.rejects(db.tx(q => correctRace(q, teacher, id, { raceId: 'race-nope', reason: 'Accident' })), /Unknown race/)
    await db.tx(q => correctRace(q, teacher, id, { raceId: 'race-ghost', reason: 'Tapped the wrong card' }))
    assert.equal((await me()).race_id, 'race-ghost'); await assert.rejects(choose({ raceId: 'race-goblin' }), /locked/, 'a corrected race is locked too')
    await db.tx(q => correctRace(q, teacher, id, { reason: 'Wants to pick again' }))
    assert.equal((await me()).race_id, 'race-ghost', 'the race stays until the student confirms'); await choose({ raceId: 'race-goblin' })
    const log = await db.query<Row>("select actor_id, metadata from audit_log where action='race.correct' and entity_id=$1 order by id", [id])
    assert.deepEqual(log.map(l => [l.actor_id, l.metadata.from, l.metadata.to, l.metadata.wasLocked, l.metadata.reason]), [[teacher, 'race-goblin', 'race-ghost', true, 'Tapped the wrong card'], [teacher, 'race-ghost', null, true, 'Wants to pick again']])
    const outsider = uuid(); await assert.rejects(assertStudents(db, { id: outsider, role: 'teacher' } as never, [id]))
    const action = readFileSync('src/app/actions/teacher.ts', 'utf8').split('export async function correctRaceAction')[1].split('\n}')[0]
    assert.ok(action.indexOf('assertStudents(q, user, [studentId])') < action.indexOf('correctRace(q')); 
    assert.match(readFileSync('src/app/actions/crawler.ts', 'utf8'), /raceId && lockRace !== true/)
  } finally { await db.close() }
})

test('stat points: two tabs cannot spend the same points, a corrected XP award keeps them, and re-earning a level gives nothing twice', async () => {
  const { db, id, teacher, me } = await setup()
  try {
    const user = { id, role: 'student' } as never
    await db.query('delete from ascension_progress where student_id=$1', [id])
    assert.equal((await peekProgress(db, id, 1))!.unspent, 0); assert.equal((await db.query('select 1 from ascension_progress where student_id=$1', [id])).length, 0, 'looking creates nothing')
    await db.tx(q => awardXp(q, { studentId: id, delta: 300, actorId: teacher, requestId: uuid() }))
    const lvl = (await me()).level, p = await db.tx(q => ownProgress(q, user)); assert.equal(p.unspent, 3 * (lvl - 1)); assert.equal((await peekProgress(db, id, lvl))!.unspent, p.unspent)
    const all = { str: p.unspent, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }
    const r = await Promise.allSettled([1, 2, 3].map(() => db.tx(q => allocateOwn(q, user, all, p.version, uuid()))))
    assert.equal(r.filter(x => x.status === 'fulfilled').length, 1)
    const [e] = await db.query<{ id: string }>('select id::text from xp_events where student_id=$1 order by created_at desc, id desc limit 1', [id])
    await db.tx(q => undoXp(q, e.id, teacher)); assert.ok((await me()).level < lvl)
    let now = (await peekProgress(db, id, (await me()).level))!; assert.equal(now.allocated.str, p.unspent); assert.equal(now.unspent, 0)
    await db.tx(q => awardXp(q, { studentId: id, delta: 300, actorId: teacher, requestId: uuid() }))
    now = (await peekProgress(db, id, (await me()).level))!; assert.equal(now.unspent, 0, 'the same level pays once')
  } finally { await db.close() }
})
