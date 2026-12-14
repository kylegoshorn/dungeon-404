import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent, uuid } from './helpers.ts'
import { grantAwards } from '../src/lib/recognition/awards.ts'
import { hallFor, setRecognitionSettings, setRecognitionPrefs, recognitionSettings, trophyShelf } from '../src/lib/recognition/hall.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('Hall of Legends: closed by default, teacher-only switch, gamer tags only, privacy gates', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const s2 = await newStudent(db)
    const [c] = await db.query('select * from classrooms where id=$1', [s.classroom_id])
    const teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser
    const [o] = await db.query("insert into app_users(role,username,display_name) values('teacher','hall-other','O') returning id")
    const stranger = { id: o.id, role: 'teacher' } as SessionUser
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'creativity', title: 'Sprite Sorcerer', detail: 'Private detail text', requestId: uuid() }))
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s2.user_id], category: 'improvement', title: 'Comeback Crawler', requestId: uuid() }))
    assert.equal((await recognitionSettings(db, s.classroom_id)).hall_enabled, false)
    assert.equal((await hallFor(db, s.classroom_id)).awards.length, 0)
    await assert.rejects(() => db.tx(q => setRecognitionSettings(q, stranger, s.classroom_id, { hall_enabled: true })), /access/)
    await assert.rejects(() => db.tx(q => setRecognitionSettings(q, { id: s.user_id, role: 'student' } as SessionUser, s.classroom_id, { hall_enabled: true })), /Staff/)
    await db.tx(q => setRecognitionSettings(q, teacher, s.classroom_id, { hall_enabled: true }))
    const hall = await hallFor(db, s.classroom_id)
    assert.deepEqual(hall.awards.map(a => a.title), ['Sprite Sorcerer'], 'private improvement award stays out')
    const json = JSON.stringify(hall)
    assert.doesNotMatch(json, /Test Student|Private detail text|real_name|xp_bonus/)
    assert.match(json, new RegExp(s.user_id ? (await db.query('select crawler_name from students where user_id=$1', [s.user_id]))[0].crawler_name : 'x'))
    // Another classroom never sees this hall.
    const [other] = await db.query('select id from classrooms where id<>$1 limit 1', [s.classroom_id])
    assert.equal((await hallFor(db, other.id)).awards.length, 0)
    // Student opt-out; a student may only change their own prefs.
    await assert.rejects(() => db.tx(q => setRecognitionPrefs(q, { id: s2.user_id, role: 'student' } as SessionUser, s.user_id, { hide_from_hall: true })), /Not allowed/)
    await db.tx(q => setRecognitionPrefs(q, { id: s.user_id, role: 'student' } as SessionUser, s.user_id, { hide_from_hall: true }))
    assert.equal((await hallFor(db, s.classroom_id)).awards.length, 0)
    // The private shelf still lists the student's own awards, including private categories.
    assert.equal((await trophyShelf(db, s2.user_id)).awards[0].title, 'Comeback Crawler')
    const [a] = await db.query("select count(*)::int as n from audit_log where action in ('recognition.settings','recognition.prefs')")
    assert.equal(a.n, 2)
  } finally { await db.close() }
})

test('Hall of Legends: academic and classified achievements never appear publicly', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const [c] = await db.query('select * from classrooms where id=$1', [s.classroom_id])
    await db.query('insert into recognition_settings(classroom_id, hall_enabled) values ($1,true)', [c.id])
    await db.query(`insert into content(id,kind,name,rarity,data,status) values
      ('ach-test-acad','achievement','Academic Thing','legendary','{"category":"Academic improvement"}','published'),
      ('ach-test-class','achievement','Secret Thing','legendary','{"classified":true}','published'),
      ('ach-test-open','achievement','Boss Breaker','legendary','{"category":"Combat"}','published')`)
    for (const id of ['ach-test-acad', 'ach-test-class', 'ach-test-open']) await db.query('insert into achievements_earned(student_id, achievement_id) values ($1,$2)', [s.user_id, id])
    const hall = await hallFor(db, c.id)
    const [{ crawler_name }] = await db.query('select crawler_name from students where user_id=$1', [s.user_id])
    assert.deepEqual(hall.accomplishments.filter(a => a.tag === crawler_name).map(a => a.name), ['Boss Breaker'])
  } finally { await db.close() }
})
