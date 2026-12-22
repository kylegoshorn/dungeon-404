// Phase I · Teacher rehearsal: a read-only preview of any date and class. Fictional data only.
import { test, before, after, mock } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Db } from '../src/lib/db.ts'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'
import { rehearse } from '../src/lib/rehearsal/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

let db: Db, teacher: SessionUser, eighth: string, sixth: string, seventh: string
before(async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-22T15:00:00Z') }) // teacher acceptance, before the quarter
  db = await freshDb()
  teacher = { id: (await db.query("select id from app_users where username='demo.teacher'"))[0].id, role: 'teacher' } as SessionUser
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  const classes = await db.query<{ id: string; campaign_grade: string }>('select id::text, campaign_grade from classrooms where teacher_id=$1', [teacher.id])
  for (const c of classes) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  eighth = classes.find(c => c.campaign_grade === '8th')!.id; sixth = classes.find(c => c.campaign_grade === '6th')!.id; seventh = classes.find(c => c.campaign_grade === '7th')!.id
})
after(async () => { mock.timers.reset(); await db.close() })

const TABLES = ['curriculum_quarters', 'pacing_entries', 'pacing_plans', 'students', 'xp_events', 'live_questions', 'bell_sessions', 'classroom_lessons', 'audit_log', 'grade_records']
async function fingerprint() {
  const out: Record<string, string> = {}
  for (const t of TABLES) {
    const [ok] = await db.query<{ ok: boolean }>('select to_regclass($1) is not null as ok', ['public.' + t])
    if (ok.ok) out[t] = (await db.query<{ h: string }>(`select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as h from ${t} x`))[0].h
  }
  return out
}

test('launch day in December: 8th standard Bell Work, day 1 lesson, quarter unchanged and nothing written', async () => {
  const before = await fingerprint()
  const r = await rehearse(db, teacher, { classroomId: eighth, date: '2027-01-05', xp: 0 })
  assert.equal(r.rehearsal, true)
  assert.equal(r.quarter?.starts_on, QUARTER.start); assert.equal(r.quarter?.contains, true)
  assert.equal(r.instructional, true); assert.equal(r.dayNumber, 1)
  assert.ok(r.bell.ok); const bell = r.bell as { type: string; bell: string }
  assert.equal(bell.type, 'standard')
  assert.equal(new Date(bell.bell).toISOString(), '2027-01-05T14:15:00.000Z') // 9:15 a.m. Indianapolis
  assert.ok(r.lesson, 'the planned day-1 lesson is shown')
  assert.deepEqual(await fingerprint(), before, 'quarter dates, pacing, students, XP, CFU, Bell Work, displays, audit and grades unchanged')
})

test('Wednesday, holidays, weekends, the Jan 4 workday and dates outside the quarter', async () => {
  const wed = await rehearse(db, teacher, { classroomId: eighth, date: '2027-01-06' })
  assert.equal((wed.bell as { type: string }).type, 'wednesday')
  const mlk = await rehearse(db, teacher, { classroomId: eighth, date: '2027-01-18' })
  assert.equal(mlk.holiday, true); assert.equal(mlk.instructional, false); assert.equal(mlk.bell.ok, false); assert.equal(mlk.lesson, null)
  const sat = await rehearse(db, teacher, { classroomId: eighth, date: '2027-01-09' })
  assert.equal(sat.instructional, false); assert.equal(sat.bell.ok, false)
  const workday = await rehearse(db, teacher, { classroomId: eighth, date: '2027-01-04' })
  assert.equal(workday.quarter?.contains, false); assert.equal(workday.instructional, false); assert.equal(workday.lesson, null)
  const p3 = await rehearse(db, teacher, { classroomId: seventh, date: '2027-01-05' })
  assert.equal(new Date((p3.bell as { bell: string }).bell).toISOString(), '2027-01-05T16:27:00.000Z') // 7th P3, 11:27
})

test('6th grade shows Typing.com, and the XP preview never awards XP', async () => {
  const xpBefore = await db.query('select user_id, xp, level from students order by user_id')
  const r = await rehearse(db, teacher, { classroomId: sixth, date: '2027-01-05', xp: 5000 })
  assert.equal(r.sixth, true)
  assert.ok(r.progression.level > 1); assert.equal(r.progression.raceUnlocked, r.progression.level >= r.progression.raceUnlockLevel)
  assert.deepEqual(await db.query('select user_id, xp, level from students order by user_id'), xpBefore)
})

test('authorization: students and other teachers cannot rehearse this class; bad dates refused', async () => {
  const [student] = await db.query<{ id: string }>("select user_id as id from students limit 1")
  await assert.rejects(() => rehearse(db, { id: student.id, role: 'student' } as SessionUser, { classroomId: eighth, date: '2027-01-05' }))
  const [other] = await db.query<{ id: string }>("insert into app_users(username, display_name, role, password_hash) values ('fictional.other.teacher', 'Fictional Other', 'teacher', 'x') returning id")
  await assert.rejects(() => rehearse(db, { id: other.id, role: 'teacher' } as SessionUser, { classroomId: eighth, date: '2027-01-05' }))
  await assert.rejects(() => rehearse(db, teacher, { classroomId: eighth, date: '2027-13-45' }), /valid date/)
})

test('the rehearsal transaction is read only (the database refuses writes) and the page has no actions', async () => {
  const src = readFileSync(new URL('../src/lib/rehearsal/server.ts', import.meta.url), 'utf8')
  assert.match(src, /set transaction read only/)
  assert.doesNotMatch(src, /\b(insert into|update \w+ set|delete from)\b/i)
  await assert.rejects(() => db.tx(async q => { await q.query('set transaction read only'); await q.query("update seasons set name = name") }), /read-only/)
  const page = readFileSync(new URL('../src/app/teacher/rehearsal/page.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /use server|actions\//, 'no server actions on the rehearsal page')
  assert.match(page, /REHEARSAL · nothing is saved/)
})
