import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent, uuid } from './helpers.ts'
import { grantAwards, correctAward, revokeAward, publishDueAwards, teacherAwards, myAwards, recognitionReady, weekOf } from '../src/lib/recognition/awards.ts'
import { RECOGNITION_LINES } from '../src/lib/recognition/hall-lines.ts'
import { setClassroomQuiet } from '../src/lib/classroom-presentation.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import type { Db } from '../src/lib/db.ts'

async function setup(db: Db) {
  const s = await newStudent(db)
  const [c] = await db.query('select * from classrooms where id=$1', [s.classroom_id])
  const teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser
  const [other] = await db.query("insert into app_users(role,username,display_name) values('teacher',$1,'Other') returning id", ['award-other-' + crypto.randomUUID().slice(0, 8)])
  return { s, c, teacher, stranger: { id: other.id, role: 'teacher' } as SessionUser }
}
const xpOf = async (db: Db, id: string) => (await db.query<{ xp: number }>('select xp from students where user_id=$1', [id]))[0].xp

test('weekly awards: authorization, classroom isolation and student denial', async () => {
  const db = await freshDb()
  try {
    assert.equal(await recognitionReady(db), true)
    const { s, teacher, stranger } = await setup(db)
    const input = { studentIds: [s.user_id], category: 'effort', requestId: uuid() }
    await assert.rejects(() => db.tx(q => grantAwards(q, stranger, input)), /access/)
    await assert.rejects(() => db.tx(q => grantAwards(q, { ...teacher, role: 'student' }, input)), /Staff/)
    const [r] = await db.tx(q => grantAwards(q, teacher, input))
    await assert.rejects(() => db.tx(q => revokeAward(q, stranger, r.awardId)), /access/)
    await assert.rejects(() => db.tx(q => correctAward(q, stranger, r.awardId, { title: 'Hacked' })), /access/)
    assert.equal(await teacherAwards(db, stranger, s.classroom_id).catch(() => 'denied'), 'denied')
  } finally { await db.close() }
})

test('weekly awards: XP bonus through the engine, duplicate prevention, multi-student, notification', async () => {
  const db = await freshDb()
  try {
    const { s, teacher } = await setup(db)
    const s2 = await newStudent(db)
    const before = await xpOf(db, s.user_id)
    const rid = uuid()
    const input = { studentIds: [s.user_id, s2.user_id], category: 'creativity', title: 'Pixel Picasso', detail: 'Designed an original sprite sheet.', xpBonus: 25, requestId: rid }
    const first = await db.tx(q => grantAwards(q, teacher, input))
    assert.equal(first.length, 2)
    assert.equal(await xpOf(db, s.user_id), before + 25)
    // Same submission again (double click / retry): no second award, no second XP.
    const again = await db.tx(q => grantAwards(q, teacher, input))
    assert.ok(again.every(r => r.duplicate))
    assert.equal(await xpOf(db, s.user_id), before + 25)
    // Same title, same week, new request: refused.
    await assert.rejects(() => db.tx(q => grantAwards(q, teacher, { ...input, requestId: uuid() })), /already has/)
    const [ev] = await db.query("select count(*)::int as n from xp_events where student_id=$1 and category='weekly-award'", [s.user_id])
    assert.equal(ev.n, 1)
    const notes = await db.query("select headline, body, is_public from announcements where student_id=$1 and kind='weekly-award'", [s.user_id])
    assert.equal(notes.length, 1)
    assert.match(notes[0].body, /Pixel Picasso/)
    assert.doesNotMatch(notes[0].body, /Test Student/)
    // Cap: the existing custom XP limit applies; the economy is unchanged.
    await assert.rejects(() => db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'effort', xpBonus: 101, requestId: uuid() })), /XP bonus/)
    const [a] = await db.query("select count(*)::int as n from audit_log where action='weekly_award.create'")
    assert.equal(a.n, 2)
    assert.equal((await myAwards(db, s.user_id))!.length, 1)
  } finally { await db.close() }
})

test('weekly awards: corrections and revocation reverse XP exactly once and keep audit history', async () => {
  const db = await freshDb()
  try {
    const { s, teacher } = await setup(db)
    const base = await xpOf(db, s.user_id)
    const [r] = await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'effort', xpBonus: 20, requestId: uuid() }))
    assert.equal(await xpOf(db, s.user_id), base + 20)
    await db.tx(q => correctAward(q, teacher, r.awardId, { title: 'Corrected Title', xpBonus: 10 }))
    assert.equal(await xpOf(db, s.user_id), base + 10)
    await db.tx(q => correctAward(q, teacher, r.awardId, { detail: 'Typo fixed' }))
    assert.equal(await xpOf(db, s.user_id), base + 10)
    await db.tx(q => revokeAward(q, teacher, r.awardId, 'Wrong crawler'))
    assert.equal(await xpOf(db, s.user_id), base)
    await assert.rejects(() => db.tx(q => revokeAward(q, teacher, r.awardId)), /already/)
    assert.equal(await xpOf(db, s.user_id), base)
    const [row] = await db.query('select status, title from weekly_awards where id=$1', [r.awardId])
    assert.deepEqual([row.status, row.title], ['revoked', 'Corrected Title'])
    const actions = (await db.query("select action from audit_log where entity_id=$1 order by id", [r.awardId])).map(x => x.action)
    assert.deepEqual(actions, ['weekly_award.create', 'weekly_award.correct', 'weekly_award.correct', 'weekly_award.revoke'])
    // A revoked title can be re-granted (the uniqueness rule ignores revoked rows).
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'effort', title: 'Corrected Title', requestId: uuid() }))
  } finally { await db.close() }
})

test('weekly awards: scheduled drafts publish once on their date', async () => {
  const db = await freshDb()
  try {
    const { s, teacher } = await setup(db)
    const base = await xpOf(db, s.user_id)
    const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
    const [r] = await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'collaboration', xpBonus: 5, publishOn: future, requestId: uuid() }))
    assert.equal(r.status, 'draft')
    assert.equal(await xpOf(db, s.user_id), base)
    assert.equal((await db.tx(q => publishDueAwards(q, teacher, s.classroom_id))).published, 0)
    const later = new Date(Date.now() + 4 * 86400000)
    assert.equal((await db.tx(q => publishDueAwards(q, teacher, s.classroom_id, later))).published, 1)
    assert.equal((await db.tx(q => publishDueAwards(q, teacher, s.classroom_id, later))).published, 0)
    assert.equal(await xpOf(db, s.user_id), base + 5)
    assert.match(weekOf(new Date('2026-12-17T15:00:00Z')), /2026-12-14/)
  } finally { await db.close() }
})

test('weekly awards: public celebration needs every gate; quiet mode and private categories stay private', async () => {
  const db = await freshDb()
  try {
    const { s, teacher } = await setup(db)
    await db.query('update classrooms set celebrations_enabled=true where id=$1', [s.classroom_id])
    const pub = async () => (await db.query("select count(*)::int as n from announcements where classroom_id=$1 and is_public and kind='weekly-award'", [s.classroom_id]))[0].n
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'effort', title: 'A1', requestId: uuid() }))
    assert.equal(await pub(), 0, 'Hall disabled by default: no public celebration')
    await db.query('insert into recognition_settings(classroom_id, hall_enabled) values ($1,true)', [s.classroom_id])
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'effort', title: 'A2', requestId: uuid() }))
    assert.equal(await pub(), 1)
    const [p] = await db.query("select body from announcements where classroom_id=$1 and is_public and kind='weekly-award'", [s.classroom_id])
    assert.doesNotMatch(p.body, /Test Student/)
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'improvement', title: 'A3', requestId: uuid() }))
    assert.equal(await pub(), 1, 'improvement is never public')
    await db.tx(q => setClassroomQuiet(q, teacher, s.classroom_id, true))
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'effort', title: 'A4', requestId: uuid() }))
    assert.equal(await pub(), 1, 'quiet mode suppresses public celebration')
    await db.tx(q => setClassroomQuiet(q, teacher, s.classroom_id, false))
    await db.query('insert into recognition_prefs(student_id, hide_from_hall) values ($1,true)', [s.user_id])
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'effort', title: 'A5', requestId: uuid() }))
    assert.equal(await pub(), 1, 'student hall opt-out respected')
    const [priv] = await db.query("select count(*)::int as n from announcements where student_id=$1 and kind='weekly-award'", [s.user_id])
    assert.equal(priv.n, 5, 'the student is always told privately')
  } finally { await db.close() }
})

test('H.A.L.L. recognition lines stay supportive and never include placeholders for private data', () => {
  assert.ok(RECOGNITION_LINES.length >= 12)
  for (const l of RECOGNITION_LINES) {
    assert.match(l.body, /\{crawler\}/)
    assert.doesNotMatch(l.body, /\{(?!crawler\})/)
    assert.doesNotMatch(l.body.toLowerCase(), /\b(grade|grades|stupid|dumb|smart|failing|absent|attendance|ugly|lazy)\b/)
    assert.ok(l.headline.length <= 140 && l.body.length <= 400)
  }
})
