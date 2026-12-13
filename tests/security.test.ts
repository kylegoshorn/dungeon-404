import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '../src/lib/db.ts'
import { freshDb, uuid } from './helpers.ts'
import { assertStudents, assertClassroom, assertGrade, staffClassrooms } from '../src/lib/access.ts'
import { helpSummary, recordHelp, undoHelp } from '../src/lib/game/help.ts'
import { cleanContent, STUDIO_KINDS, StudioError } from '../src/lib/studio/schema.ts'
import { generate } from '../src/lib/studio/generator.ts'
import { GameError } from '../src/lib/game/engine.ts'

let db: Db
let teacher: { id: string; role: 'teacher'; username: string; displayName: string; isDemo: boolean }
let other: typeof teacher
let admin: { id: string; role: 'admin'; username: string; displayName: string; isDemo: boolean }
let otherClass: string

before(async () => {
  db = await freshDb()
  const [t] = await db.query<{ id: string }>(`select id from app_users where username = 'demo.teacher'`)
  const [a] = await db.query<{ id: string }>(`select id from app_users where username = 'demo.overseer'`)
  teacher = { id: t.id, role: 'teacher', username: 'demo.teacher', displayName: 'T', isDemo: true }
  admin = { id: a.id, role: 'admin', username: 'demo.overseer', displayName: 'A', isDemo: true }
  const [o] = await db.query<{ id: string }>(`insert into app_users(role, username, display_name) values ('teacher','other.teacher','Other') returning id`)
  other = { id: o.id, role: 'teacher', username: 'other.teacher', displayName: 'O', isDemo: true }
  const [c] = await db.query<{ id: string }>(`insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Other 6th','6th','7','6th',$1) returning id`, [o.id])
  otherClass = c.id
})
after(async () => { await db.close() })

test('demo seed: 3 classes x 25 fictional students and the full content library', async () => {
  const [{ n }] = await db.query<{ n: number }>('select count(*)::int as n from students')
  assert.equal(n, 75)
  const counts = Object.fromEntries((await db.query<{ kind: string; n: number }>('select kind, count(*)::int as n from content group by kind')).map(r => [r.kind, r.n]))
  assert.equal(counts.race, 30); assert.equal(counts.class, 30); assert.equal(counts.item, 100); assert.equal(counts.companion, 20)
  assert.equal(counts.title, 30); assert.equal(counts.frame, 15); assert.ok(counts.achievement >= 50); assert.equal(counts.floor, 9)
  const [{ real }] = await db.query<{ real: number }>('select count(*)::int as real from app_users where not is_demo')
  assert.equal(real, 0)
})

test('a teacher can only act on students in their own classes', async () => {
  const mine = await db.query<{ user_id: string }>(`select s.user_id from students s join classrooms c on c.id = s.classroom_id where c.teacher_id = $1 limit 2`, [teacher.id])
  assert.deepEqual(await assertStudents(db, teacher, mine.map(m => m.user_id)), mine.map(m => m.user_id))
  await assert.rejects(assertStudents(db, other, mine.map(m => m.user_id)), (e: GameError) => e.status === 403)
  await assert.rejects(assertStudents(db, teacher, [mine[0].user_id, 'not-a-uuid']), GameError)
  await assert.rejects(assertStudents(db, teacher, [mine[0].user_id, uuid()]), GameError, 'unknown ids are refused')
  assert.equal((await assertStudents(db, admin, mine.map(m => m.user_id))).length, 2, 'admin sees all')
})

test('classroom and campaign scoping', async () => {
  await assert.rejects(assertClassroom(db, teacher, otherClass), (e: GameError) => e.status === 403)
  await assertClassroom(db, other, otherClass)
  await assertClassroom(db, admin, otherClass)
  await assert.rejects(assertGrade(db, other, '8th'), GameError)
  await assertGrade(db, other, '6th')
  assert.equal((await staffClassrooms(db, other)).length, 1)
  assert.equal((await staffClassrooms(db, teacher)).length, 3)
})

test('project help math: 3 free, then 1 point each; exemptions and overrides', () => {
  assert.deepEqual(helpSummary(3, 0, 3, 1, null, false).deduction, 0)
  assert.equal(helpSummary(5, 0, 3, 1, null, false).deduction, 2)
  assert.equal(helpSummary(5, 2, 3, 1, null, false).deduction, 0, 'exempt helps do not count')
  assert.equal(helpSummary(5, 0, 3, 1, 0, false).deduction, 0, 'override wins')
  assert.equal(helpSummary(9, 0, 3, 1, null, true).deduction, 0, 'exempt-all')
  assert.equal(helpSummary(4, 0, 3, 1, null, false).freeLeft, 0)
})

test('help records are idempotent, project-only and undoable', async () => {
  const [s] = await db.query<{ user_id: string; campaign_grade: string }>(`select s.user_id, c.campaign_grade from students s join classrooms c on c.id = s.classroom_id where c.teacher_id = $1 limit 1`, [teacher.id])
  const [proj] = await db.query<{ id: string }>(`select id from objectives where grade = $1 and category = 'Project' limit 1`, [s.campaign_grade])
  const [quiz] = await db.query<{ id: string }>(`select id from objectives where grade = $1 and category <> 'Project' limit 1`, [s.campaign_grade])
  const req = uuid()
  const a = await db.tx(q => recordHelp(q, s.user_id, proj.id, teacher.id, req))
  const b = await db.tx(q => recordHelp(q, s.user_id, proj.id, teacher.id, req))
  assert.equal(b.duplicate, true); assert.equal(a.id, b.id)
  await assert.rejects(db.tx(q => recordHelp(q, s.user_id, quiz.id, teacher.id, uuid())), GameError)
  await db.tx(q => undoHelp(q, a.id, teacher.id))
  await assert.rejects(db.tx(q => undoHelp(q, a.id, teacher.id)), GameError)
})

test('Content Studio validation strips markup and only allows known art', () => {
  const c = cleanContent({ kind: 'item', name: '<script>alert(1)</script>Hat', rarity: 'ultra', slot: 'pants', description: '<img onerror=x>', data: { glyph: '"><svg onload=1>', color: 'red;}', effect: 'x' } })
  assert.ok(!/[<>]/.test(c.name + c.description))
  assert.equal(c.rarity, 'common'); assert.equal(c.slot, 'accessory')
  assert.equal(c.data.glyph, 'sparkle'); assert.equal(c.data.color, '#8b5cf6')
  assert.throws(() => cleanContent({ kind: 'student', name: 'x' }), StudioError)
  assert.throws(() => cleanContent({ kind: 'item', name: '' }), StudioError)
})

test('the template generator always produces valid content for every type', () => {
  for (const kind of STUDIO_KINDS) for (let i = 0; i < 40; i++) {
    const g = generate(kind, 'space <b>robots</b>')
    const c = cleanContent(g)
    assert.equal(c.kind, kind)
    assert.ok(c.name.length >= 2 && !/[<>]/.test(c.name))
  }
})

test('RLS is enabled on every application table', async () => {
  const rows = await db.query<{ tablename: string; rowsecurity: boolean }>(`select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations'`)
  assert.ok(rows.length >= 20)
  for (const r of rows) assert.equal(r.rowsecurity, true, r.tablename)
})
