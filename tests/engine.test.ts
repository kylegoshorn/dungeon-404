import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '../src/lib/db.ts'
import { freshDb, studentAt, newStudent, uuid } from './helpers.ts'
import { awardXp, undoXp, xpRevision, setKeycard, openBox, craft, chooseIdentity, equip, contributeToEvent, completeEvent, GameError } from '../src/lib/game/engine.ts'
import { levelFromXp, DEFAULT_CONFIG } from '../src/lib/game/config.ts'
import { BOXES } from '../src/lib/content/world.ts'

let db: Db
before(async () => { db = await freshDb() })
after(async () => { await db.close() })

const xpOf = async (id: string) => (await db.query<{ xp: number; level: number }>('select xp, level from students where user_id = $1', [id]))[0]
const boxCount = async (id: string) => (await db.query<{ n: number }>('select count(*)::int as n from loot_boxes where student_id = $1', [id]))[0].n

test('level thresholds match the OASIS rules', () => {
  const t = DEFAULT_CONFIG.levelThresholds
  assert.deepEqual(t, [0, 45, 90, 135, 180, 225, 275, 325, 375, 425, 475, 525, 590, 655, 720, 785, 850, 930, 1010, 1090])
  assert.equal(levelFromXp(0, t), 1); assert.equal(levelFromXp(44, t), 1); assert.equal(levelFromXp(45, t), 2)
  assert.equal(levelFromXp(1089, t), 19); assert.equal(levelFromXp(1090, t), 20); assert.equal(levelFromXp(5000, t), 20)
})

test('published drop rates sum to 100% for every box', () => {
  for (const b of BOXES) assert.equal(Math.round(Object.values(b.odds).reduce((a, n) => a + n, 0) * 100) / 100, 100, b.id)
})

test('XP awards are idempotent by request id (double taps never double-award)', async () => {
  const s = await newStudent(db)
  const req = uuid()
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 10, reason: 'test', actorId: null, requestId: req }))
  const dup = await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 10, reason: 'test', actorId: null, requestId: req }))
  assert.equal(dup.duplicate, true)
  assert.equal((await xpOf(s.user_id)).xp, 10)
})

test('level-ups grant exactly one box per level, even after undo and re-award', async () => {
  const s = await studentAt(db, 95) // level 3
  const before = await boxCount(s.user_id)
  const r = await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 90, actorId: null, requestId: uuid() })) // 185 → level 5
  assert.equal(r.level, 5)
  const afterUp = await boxCount(s.user_id)
  assert.equal(afterUp - before, 3, 'levels 4 and 5 + level-5 milestone')
  const [ev] = await db.query<{ id: string }>('select id::text from xp_events where student_id = $1 order by xp_events.id desc limit 1', [s.user_id])
  await db.tx(q => undoXp(q, ev.id, s.user_id))
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 90, actorId: null, requestId: uuid() }))
  assert.equal(await boxCount(s.user_id), afterUp, 'no duplicate level boxes')
})

test('undo creates a correction entry and cannot be applied twice', async () => {
  const s = await newStudent(db)
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 7, actorId: null, requestId: uuid() }))
  const [ev] = await db.query<{ id: string }>('select id::text from xp_events where student_id = $1 order by xp_events.id desc limit 1', [s.user_id])
  await db.tx(q => undoXp(q, ev.id, s.user_id))
  assert.equal((await xpOf(s.user_id)).xp, 0)
  await assert.rejects(db.tx(q => undoXp(q, ev.id, s.user_id)), GameError)
  const [{ n }] = await db.query<{ n: number }>('select count(*)::int as n from xp_events where reverses_id = $1::bigint', [ev.id])
  assert.equal(n, 1)
})

test('XP undo rejects a stale revision even when newer awards return to the same balance',async()=>{
 const s=await newStudent(db),requestId=uuid()
 await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:5,actorId:null,requestId}))
 const [event]=await db.query<{id:string}>('select id::text from xp_events where request_id=$1',[requestId])
 const old=await xpRevision(db,s.user_id)
 await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:3,actorId:null}))
 await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:-3,actorId:null}))
 assert.equal((await xpOf(s.user_id)).xp,old.xp)
 await assert.rejects(()=>db.tx(q=>undoXp(q,event.id,s.user_id,old)),/XP changed in another tab/)
 assert.equal((await xpOf(s.user_id)).xp,old.xp)
 const current=await xpRevision(db,s.user_id)
 await db.tx(q=>undoXp(q,event.id,s.user_id,current))
 assert.equal((await xpOf(s.user_id)).xp,0)
})

test('concurrent XP award and guarded undo serialize without losing a newer award',async()=>{
 const s=await newStudent(db),requestId=uuid()
 await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:5,actorId:null,requestId}))
 const [event]=await db.query<{id:string}>('select id::text from xp_events where request_id=$1',[requestId])
 const version=await xpRevision(db,s.user_id)
 const [undo,award]=await Promise.allSettled([db.tx(q=>undoXp(q,event.id,s.user_id,version)),db.tx(q=>awardXp(q,{studentId:s.user_id,delta:3,actorId:null}))])
 assert.equal(award.status,'fulfilled')
 assert.equal((await xpOf(s.user_id)).xp,undo.status==='fulfilled'?3:8)
 if(undo.status==='rejected')assert.match(String(undo.reason),/XP changed in another tab/)
})

test('XP never goes below zero and out-of-range amounts are rejected', async () => {
  const s = await newStudent(db)
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 3, actorId: null }))
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: -50, actorId: null }))
  assert.equal((await xpOf(s.user_id)).xp, 0)
  await assert.rejects(db.tx(q => awardXp(q, { studentId: s.user_id, delta: 501, actorId: null })), GameError)
  await assert.rejects(db.tx(q => awardXp(q, { studentId: s.user_id, delta: 0, actorId: null })), GameError)
})

test('keycard bonus XP is granted once, even if removed and re-awarded', async () => {
  const [s] = await db.query<{ user_id: string; xp: number }>('select user_id, xp from students where not copper_key and xp between 100 and 300 limit 1')
  const [teacher] = await db.query<{ id: string }>(`select id from app_users where role = 'teacher' limit 1`)
  await db.tx(q => setKeycard(q, s.user_id, 'copper', true, teacher.id))
  const once = (await xpOf(s.user_id)).xp
  assert.equal(once, s.xp + 100)
  await db.tx(q => setKeycard(q, s.user_id, 'copper', false, teacher.id))
  await db.tx(q => setKeycard(q, s.user_id, 'copper', true, teacher.id))
  assert.equal((await xpOf(s.user_id)).xp, once)
})

test('a box opens exactly once and only for its owner', async () => {
  const [box] = await db.query<{ id: string; student_id: string }>('select id, student_id from loot_boxes where opened_at is null limit 1')
  const [other] = await db.query<{ user_id: string }>('select user_id from students where user_id <> $1 limit 1', [box.student_id])
  await assert.rejects(db.tx(q => openBox(q, other.user_id, box.id)), (e: GameError) => e.status === 404)
  const first = await db.tx(q => openBox(q, box.student_id, box.id))
  const [beforeRetry] = await db.query<{ announcements: number; salvage: number }>(`select (select count(*)::int from announcements where student_id = $1) as announcements, salvage from students where user_id = $1`, [box.student_id])
  const again = await db.tx(q => openBox(q, box.student_id, box.id))
  const [afterRetry] = await db.query<{ announcements: number; salvage: number }>(`select (select count(*)::int from announcements where student_id = $1) as announcements, salvage from students where user_id = $1`, [box.student_id])
  assert.equal(again.alreadyOpened, true)
  assert.equal(again.item?.id, first.item?.id)
  assert.deepEqual(afterRetry, beforeRetry, 'retry neither grants salvage nor creates another announcement')
  const [inv] = await db.query<{ n: number }>('select count(*)::int as n from inventory where student_id = $1 and content_id = $2', [box.student_id, first.item!.id])
  assert.equal(inv.n, 1)
})

test('crafting needs enough salvage and deducts it atomically', async () => {
  const s = await newStudent(db)
  const [item] = await db.query<{ id: string }>(`select id from content where kind = 'item' and rarity = 'common' and status = 'published' and id not in (select content_id from inventory where student_id = $1) limit 1`, [s.user_id])
  await db.query('update students set salvage = 5 where user_id = $1', [s.user_id])
  await assert.rejects(db.tx(q => craft(q, s.user_id, item.id)), GameError)
  await db.query('update students set salvage = 25 where user_id = $1', [s.user_id])
  await db.tx(q => craft(q, s.user_id, item.id))
  const [row] = await db.query<{ salvage: number }>('select salvage from students where user_id = $1', [s.user_id])
  assert.equal(row.salvage, 5)
  await assert.rejects(db.tx(q => craft(q, s.user_id, item.id)), GameError, 'cannot craft something already owned')
})

test('every race opens at level 1 and stays for the quarter; classes open at level 3', async () => {
  const s = await newStudent(db)
  const [later] = await db.query<{ id: string }>(`select id from content where kind = 'race' and data->'unlock'->>'type' = 'level' limit 1`)
  await db.tx(q => chooseIdentity(q, s.user_id, { raceId: later.id })) // every race is open at level 1, whatever its catalog entry says
  await assert.rejects(db.tx(q => chooseIdentity(q, s.user_id, { raceId: 'race-slime' })), GameError, 'a confirmed race stays for the quarter')
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 89, actorId: null })) // level 2
  await assert.rejects(db.tx(q => chooseIdentity(q, s.user_id, { classId: 'class-wifi-wizard' })), GameError, 'class unlocks at level 3')
  await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 1, actorId: null })) // level 3
  await db.tx(q => chooseIdentity(q, s.user_id, { classId: 'class-wifi-wizard' }))
})

test('students cannot equip collectibles they do not own', async () => {
  const s = await newStudent(db)
  const [item] = await db.query<{ id: string; slot: string }>(`select id, slot from content where kind = 'item' and id not in (select content_id from inventory where student_id = $1) limit 1`, [s.user_id])
  await assert.rejects(db.tx(q => equip(q, s.user_id, item.slot as never, item.id)), GameError)
})

test('event contributions only count students in the event classes; rewards are given once', async () => {
  const [ev] = await db.query<{ id: string; classroom_ids: string[] }>(`select id, classroom_ids from classroom_events where status = 'active' limit 1`)
  const inside = await db.query<{ user_id: string }>('select user_id from students where classroom_id = $1 limit 3', [ev.classroom_ids[0]])
  const [outside] = await db.query<{ user_id: string }>('select user_id from students where not (classroom_id = any($1::uuid[])) limit 1', [ev.classroom_ids])
  const [teacher] = await db.query<{ id: string }>(`select id from app_users where role = 'teacher' limit 1`)
  const r = await db.tx(q => contributeToEvent(q, ev.id, [...inside.map(s => s.user_id), outside.user_id], 1, teacher.id))
  assert.equal(r.counted, 3)
  const first = await db.tx(q => completeEvent(q, ev.id, teacher.id))
  const second = await db.tx(q => completeEvent(q, ev.id, teacher.id))
  assert.ok(first.rewarded >= 3)
  assert.equal(second.rewarded, 0)
})
