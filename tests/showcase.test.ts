import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent } from './helpers.ts'
import { submitShowcase, moderateShowcase, editShowcase, publicShowcase, safeLink, teacherShowcase } from '../src/lib/recognition/showcase.ts'
import { setRecognitionSettings, hallFor } from '../src/lib/recognition/hall.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('safeLink: https on allowlisted hosts only', () => {
  assert.equal(safeLink('https://scratch.mit.edu/projects/1#x'), 'https://scratch.mit.edu/projects/1')
  assert.equal(safeLink('https://someone.github.io/game/'), 'https://someone.github.io/game/')
  assert.equal(safeLink(''), null)
  for (const bad of ['http://scratch.mit.edu/x', 'javascript:alert(1)', 'https://evil.example.com', 'https://user:pw@github.com/x', 'https://scratch.mit.edu.evil.com', 'data:text/html,hi'])
    assert.throws(() => safeLink(bad), undefined, bad)
})

test('showcase: nothing publishes without teacher approval; moderation is scoped and audited', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const s2 = await newStudent(db)
    const [c] = await db.query('select * from classrooms where id=$1', [s.classroom_id])
    const teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser
    const [o] = await db.query("insert into app_users(role,username,display_name) values('teacher','sc-other','O') returning id")
    const stranger = { id: o.id, role: 'teacher' } as SessionUser
    const student = { id: s.user_id, role: 'student' } as SessionUser
    await assert.rejects(() => db.tx(q => submitShowcase(q, student, { title: 'Maze Game' })), /closed/)
    await db.tx(q => setRecognitionSettings(q, teacher, c.id, { showcase_enabled: true, hall_enabled: true }))
    await assert.rejects(() => db.tx(q => submitShowcase(q, student, { title: 'Bad', projectUrl: 'https://evil.example.com' })), /approved school site/)
    const { id } = await db.tx(q => submitShowcase(q, student, { title: 'Maze Game', lesson: 'Loops', projectUrl: 'https://scratch.mit.edu/projects/123' }))
    assert.equal((await publicShowcase(db, c.id)).entries.length, 0, 'submitted work is not public')
    await assert.rejects(() => db.tx(q => moderateShowcase(q, student, id, 'approved')), /Staff/)
    await assert.rejects(() => db.tx(q => moderateShowcase(q, stranger, id, 'approved')), /access/)
    await assert.rejects(() => teacherShowcase(db, stranger, c.id))
    await db.tx(q => moderateShowcase(q, teacher, id, 'approved', 'Great loop structure!'))
    const pub = await publicShowcase(db, c.id)
    assert.equal(pub.entries.length, 1)
    assert.doesNotMatch(JSON.stringify(pub), /Test Student|real_name/)
    const [other] = await db.query('select id from classrooms where id<>$1 limit 1', [c.id])
    assert.equal((await publicShowcase(db, other.id)).entries.length, 0, 'other classrooms never see it')
    await db.tx(q => moderateShowcase(q, teacher, id, 'featured'))
    assert.equal((await hallFor(db, c.id)).showcase.length, 1)
    await db.tx(q => editShowcase(q, teacher, id, { title: 'Maze Game Deluxe' }))
    await assert.rejects(() => db.tx(q => editShowcase(q, teacher, id, { projectUrl: 'http://scratch.mit.edu/x' })))
    await db.tx(q => moderateShowcase(q, teacher, id, 'removed'))
    assert.equal((await publicShowcase(db, c.id)).entries.length, 0)
    assert.equal((await hallFor(db, c.id)).showcase.length, 0)
    // Spam guard: three waiting entries max.
    const st2 = { id: s2.user_id, role: 'student' } as SessionUser
    for (let i = 0; i < 3; i++) await db.tx(q => submitShowcase(q, st2, { title: 'Entry ' + i }))
    await assert.rejects(() => db.tx(q => submitShowcase(q, st2, { title: 'Entry 4' })), /3 entries/)
    const [a] = await db.query("select count(*)::int as n from audit_log where action like 'showcase.%'")
    assert.equal(a.n, 8)
  } finally { await db.close() }
})
