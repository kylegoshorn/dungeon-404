import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { DEFAULT_CONFIG, normalizeConfig } from '../src/lib/game/config.ts'
import { awardXp, chooseIdentity, getConfig } from '../src/lib/game/engine.ts'
import { checkCrawlerName, nameSkeleton } from '../src/lib/intake/crawler-name.ts'
import { chooseTag, moderateCrawlerName, tagOptions } from '../src/lib/intake/onboarding.ts'
import { todaysLesson } from '../src/lib/classroom/today.ts'
import type { Db } from '../src/lib/db.ts'

const levels = (raw: unknown) => { const c = normalizeConfig(raw); return [c.raceUnlockLevel, c.classUnlockLevel] }
test('race opens at level 1 and class at level 3, also in a database that stored the former defaults', () => {
  assert.deepEqual([DEFAULT_CONFIG.raceUnlockLevel, DEFAULT_CONFIG.classUnlockLevel], [1, 3])
  assert.deepEqual(levels({}), [1, 3])
  assert.deepEqual(levels({ raceUnlockLevel: 3, classUnlockLevel: 5 }), [1, 3], 'former defaults follow the new policy')
  assert.deepEqual(levels({ raceUnlockLevel: 4, classUnlockLevel: 7 }), [1, 7], 'a race is open at level 1 whatever was stored; a class level an administrator chose is kept')
  assert.deepEqual(levels({ raceUnlockLevel: 3, classUnlockLevel: 5, unlockPolicy: 2 }), [1, 5], 'saved again after the change: kept')
  assert.deepEqual(levels({ ...normalizeConfig({ raceUnlockLevel: 3, classUnlockLevel: 5 }), raceUnlockLevel: 3 }), [1, 3], 'what the settings page saves is kept')
})

async function newcomer(db: Db) {
  const [s] = await db.query<{ user_id: string; classroom_id: string }>("select user_id, classroom_id from students order by crawler_name limit 1")
  await db.query("update students set xp=0, level=1, race_id=null, class_id=null, identity_changed_at=null, prefs='{\"onboarding\":\"pending\"}'::jsonb where user_id=$1", [s.user_id])
  return s
}
test('level 1 chooses a race with no cooldown; class waits for level 3; the race is then locked for the quarter', async () => {
  const db = await freshDb()
  try {
    await db.query("update settings set config = config - 'unlockPolicy' || '{\"raceUnlockLevel\":3,\"classUnlockLevel\":5}'::jsonb") // as production stored it
    const s = await newcomer(db), choose = (c: object) => db.tx(q => chooseIdentity(q, s.user_id, c))
    const starters = await db.query<{ id: string }>("select id from content where kind='race' and data->'unlock'->>'type'='starter' order by id limit 2")
    const [rare] = await db.query<{ id: string }>("select id from content where kind='race' and data->'unlock'->>'type'='level' order by (data->'unlock'->>'level')::int limit 1")
    const [klass] = await db.query<{ id: string }>("select id from content where kind='class' and data->>'unlockLevel' is null order by id limit 1"), [topClass] = await db.query<{ id: string }>("select id from content where kind='class' and data->>'unlockLevel' is not null order by id limit 1")
    await assert.rejects(choose({ classId: klass.id }), /not unlocked/)
    // Even inside a cooldown started by something else, a FIRST race is never blocked.
    await db.query('update students set identity_changed_at=now() where user_id=$1', [s.user_id])
    assert.deepEqual(await choose({ raceId: rare.id }), { changed: true }, 'a former level-19 race is open at level 1')
    await assert.rejects(choose({ raceId: starters[1].id }), /locked for/, 'a confirmed race stays for the quarter')
    const cfg = await getConfig(db), at = async () => (await db.query('select level from students where user_id=$1', [s.user_id]))[0].level
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: cfg.levelThresholds[2] - 1, actorId: null })); assert.equal(await at(), 2)
    await assert.rejects(choose({ classId: klass.id }), /not unlocked/)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 1, actorId: null })); assert.equal(await at(), 3)
    assert.equal((await db.query("select 1 from announcements where student_id=$1 and kind='class-unlock'", [s.user_id])).length, 1, 'announced on reaching level 3')
    await assert.rejects(choose({ classId: topClass.id }), /not unlocked/, 'a class with its own level requirement keeps it')
    assert.deepEqual(await choose({ classId: klass.id }), { changed: true })
    const earned = (await db.query('select achievement_id from achievements_earned where student_id=$1', [s.user_id])).map(r => r.achievement_id)
    assert.ok(['identity-crisis-resolved', 'gainfully-employed'].every(a => earned.some(e => String(e).endsWith(a))))
  } finally { await db.close() }
})

test('typed crawler names: format, private information, staff names and inappropriate words', () => {
  const own = { first: 'Jordan', initial: 'Q' }, ok = (n: string) => checkCrawlerName(n, own).ok
  for (const n of ['ByteWizard', 'Classy_Fox', 'GrapeSoda', 'NightOwl77', 'CocktailNo', 'Hallway-Hero', 'PixelAssassin', 'Skillful', 'Moonlit_Mage', 'Kung-Fu-Panda', 'DieselTruck', 'Butterscotch', 'Snapdragon']) assert.ok(ok(n), `${n}: ${JSON.stringify(checkCrawlerName(n, own))}`)
  for (const n of ['ab', 'a'.repeat(21), 'two words', '9lives', 'Bad__Name', 'Trailing_', 'Name@x', 'Zoë', '<b>x</b>', 'Fox2014', 'Fox317555', 'a1b2']) assert.equal(ok(n), false, n)
  for (const n of ['Jordan', 'jordanq', 'JordanQ7', 'xX_Jordan_Xx', 'J0rdan', 'TheJordan', 'jordanthegreat']) assert.equal(ok(n), false, n)
  for (const n of ['MrSmith', 'Teacher1', 'TheTeacher', 'H-A-L-L', 'HALL', 'Admin', 'Dungeon404', 'Principal-X']) assert.equal(ok(n), false, n)
  for (const n of ['Sh1tHead', 's_h_i_t', 'FUCKER', 'fuuuck', 'BigAss', 'a_s_s', 'A55', 'KillerBee', 'P0rnStar', 'xXsexyXx', 'nazi99']) assert.equal(ok(n), false, n)
  // Physical acceptance, December 2026: BigBootyJudy was accepted. Case, separators, digits and run-together words are all covered.
  for (const n of ['BigBootyJudy', 'bigbootyjudy', 'B1g_B00ty', 'BIG-BOOTY', 'bbooootyy', 'sexybeast', 's1utty', 'azzhole', 'phvck', 'KissMyFeet', 'Fox69', 'Frog6_9', 'Cat_420', 'IHateYou', 'I_Will_Kill_You', 'murderer1', 'BigButt', 'suck-my-toes']) assert.equal(ok(n), false, n)
  for (const n of ['realadmin', 'Adm1n', 'Teach3r', 'sysAdmin', 'Moderator_7', 'HallMonitor', 'Mr_Fox', 'PrincipalFrog', 'System404']) assert.equal(ok(n), false, n)
  for (const n of ['BadmintonPro', 'NinjaAssassin', 'SaltWater', 'Torpedo', 'ThornyBush', 'WhiteHat', 'Breastplate', 'PeacockKing', 'Cockatoo', 'MidnightWolf', 'GameMaster', 'SirLancelot', 'Savage_Fox', 'Bass_Player', 'ButterKnife', 'TitanFall', 'Analyst', 'Amethyst', 'Prometheus', 'Heroine', 'Flamethrower', 'Something', 'Horsemen', 'PartyParrot', 'JazzHands', 'Fox68']) assert.ok(ok(n), `${n}: ${JSON.stringify(checkCrawlerName(n, own))}`)
  assert.equal(nameSkeleton('Swift_Fox1'), nameSkeleton('sw1ftf0xl'))
})

test('a typed name is saved once; look-alikes, classmates and staff are refused; a teacher can correct it', async () => {
  const db = await freshDb()
  try {
    const s = await newcomer(db), pick = (n: string) => db.tx(q => chooseTag(q, s.user_id, n))
    const [mate] = await db.query<{ user_id: string }>('select user_id from students where user_id<>$1 and classroom_id=$2 limit 1', [s.user_id, s.classroom_id])
    await db.query("update app_users set username='SilverOtter1' where id=$1", [mate.user_id])
    await db.query("update students set crawler_name='SilverOtter1', real_name='Marlow T.' where user_id=$1", [mate.user_id])
    await db.query("update app_users set display_name='Mr. Fictionalson' where role='teacher'")
    await assert.rejects(pick('silverotter1'), /taken/); await assert.rejects(pick('Silver-0tterl'), /too much like/)
    await assert.rejects(pick('MarlowT'), /real name/); await assert.rejects(pick('Fictionalson'), /staff/)
    assert.deepEqual(await pick('  Rune_Runner7 '), { tag: 'Rune_Runner7' })
    await assert.rejects(pick('SecondTry'), /teacher/)
    const read = async () => (await db.query('select u.username, u.display_name, s.crawler_name, s.real_name, s.prefs from students s join app_users u on u.id=s.user_id where s.user_id=$1', [s.user_id]))[0]
    const before = await read(); assert.deepEqual([before.username, before.display_name, before.crawler_name], ['Rune_Runner7', 'Rune_Runner7', 'Rune_Runner7'])
    const [teacher] = await db.query<{ id: string }>("select id from app_users where role='teacher' limit 1")
    await assert.rejects(db.tx(q => moderateCrawlerName(q, teacher.id, s.user_id, { name: 'SilverOtter1' })), /taken/)
    await assert.rejects(db.tx(q => moderateCrawlerName(q, teacher.id, s.user_id, { name: 'BigBootyJudy' })), /not allowed/, 'the same rules for a name the teacher types')
    const { name } = await db.tx(q => moderateCrawlerName(q, teacher.id, s.user_id, { again: true }))
    const after = await read(); assert.equal(after.crawler_name, name); assert.equal(after.username, name); assert.equal(after.real_name, before.real_name, 'the private name never changes')
    assert.deepEqual(await pick('Calm_Harbor'), { tag: 'Calm_Harbor' }, 'allowed to choose once more')
    assert.deepEqual(await db.tx(q => moderateCrawlerName(q, teacher.id, s.user_id, { name: 'Quiet_Harbor' })), { name: 'Quiet_Harbor' })
    const log = await db.query("select metadata from audit_log where action='student.tag_moderate' and entity_id=$1 order by id", [s.user_id])
    assert.deepEqual(log.map(l => [l.metadata.to, l.metadata.again]), [[name, true], ['Quiet_Harbor', false]])
    for (const t of await tagOptions(db)) assert.ok(checkCrawlerName(t).ok, 'generated names pass the same rules: ' + t)
  } finally { await db.close() }
})

test('Today shows only the public lesson published today for the student’s own class', async () => {
  const db = await freshDb()
  try {
    const s = await newcomer(db)
    const [teacher] = await db.query<{ id: string }>("select id from app_users where role='teacher' limit 1")
    const now = new Date()
    await db.query(`insert into classroom_lessons(classroom_id, mode, draft, published, published_at) values ($1,'manual','{}'::jsonb,$2::jsonb,$3) on conflict (classroom_id) do update set published=excluded.published, published_at=excluded.published_at`, [s.classroom_id, JSON.stringify({ title: 'Mazes', objectives: 'Goal', agenda: '1. A\n2. B', bellWork: 'SECRET UNTIL OPEN', expectedAnswer: 'NEVER' }), now.toISOString()])
    const l = await todaysLesson(db, s.user_id, now)
    assert.deepEqual(l, { title: 'Mazes', sections: [{ title: 'Learning goal', lines: ['Goal'], numbered: false }, { title: 'Plan', lines: ['A', 'B'], numbered: true }] })
    assert.equal(await todaysLesson(db, s.user_id, new Date(now.getTime() + 2 * 86400000)), null, 'yesterday’s lesson is not today’s')
    assert.equal(await todaysLesson(db, teacher.id, now), null)
  } finally { await db.close() }
})
