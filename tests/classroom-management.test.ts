// Classroom experience Phase B: teacher classroom management, six-class template, quarterly transition authority and
// the teacher/administrator permission boundary. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import type { Db } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { createClassroom, createFromTemplate, classroomList, updateClassroom, setClassroomActive, SIX_CLASS_TEMPLATE } from '../src/lib/classroom/manage.ts'
import { setRegistrationOpen, enrollmentOverview } from '../src/lib/enrollment/registration.ts'
import { quarterAuthority } from '../src/lib/season/authority.ts'

let k = 0
async function staff(db: Db) {
  const tag = `${Date.now() % 100000}c${++k}`
  const mk = async (role: string, name: string) => (await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ($1,$2,$2) returning id`, [role, name]))[0].id
  const as = (id: string, role: string) => ({ id, role, username: role, displayName: role, isDemo: false }) as SessionUser
  return { teacher: as(await mk('teacher', `cm-t-${tag}`), 'teacher'), other: as(await mk('teacher', `cm-o-${tag}`), 'teacher'), admin: as(await mk('admin', `cm-a-${tag}`), 'admin') }
}
const errOf = (p: Promise<unknown>) => p.then(() => 'ok', e => (e as Error).message)

test('six-class template: defaults, idempotent, configurable, own classes only', async () => {
  const db = await freshDb(); const s = await staff(db)
  assert.deepEqual(SIX_CLASS_TEMPLATE.map(t => `${t.grade.slice(0, 1)}.${t.period}`), ['8.1', '8.2', '7.3', '7.4', '6.5', '6.6'])
  const first = await db.tx(q => createFromTemplate(q, s.teacher, SIX_CLASS_TEMPLATE))
  assert.deepEqual(first.created.map(c => c.name), ['8.1', '8.2', '7.3', '7.4', '6.5', '6.6'])
  const again = await db.tx(q => createFromTemplate(q, s.teacher, SIX_CLASS_TEMPLATE))
  assert.deepEqual([again.created.length, again.skipped.length], [0, 6], 'a second run creates nothing')
  const custom = await db.tx(q => createFromTemplate(q, s.teacher, [{ grade: '7th', period: '8', name: 'Robotics 7' }]))
  assert.deepEqual(custom.created.map(c => c.name), ['Robotics 7'])
  const mine = await db.tx(q => classroomList(q, s.teacher))
  assert.equal(mine.length, 7)
  assert.ok(mine.every(c => c.active && !c.isOpen && c.students === 0), 'new classes start empty with registration locked')
  assert.equal((await db.tx(q => classroomList(q, s.other))).length, 0, 'another teacher sees none of them')
  // Registration rows are created locked the first time the enrollment workspace looks at a class.
  assert.ok((await db.tx(q => enrollmentOverview(q, s.teacher))).every(c => !c.isOpen))
  // The other teacher can use the same grade/period: rosters are separate per teacher.
  assert.equal((await db.tx(q => createFromTemplate(q, s.other, SIX_CLASS_TEMPLATE))).created.length, 6)
})

test('class creation rules: own classes, duplicate periods, validation; administrators may create for a teacher', async () => {
  const db = await freshDb(); const s = await staff(db)
  const c = await db.tx(q => createClassroom(q, s.teacher, { grade: '8th', period: '1', teacherId: s.other.id }))
  const [row] = await db.query<{ teacher_id: string; name: string; campaign_grade: string }>('select teacher_id, name, campaign_grade from classrooms where id = $1', [c.id])
  assert.deepEqual(row, { teacher_id: s.teacher.id, name: '8.1', campaign_grade: '8th' }, 'a teacher cannot create a class for someone else')
  assert.match(await errOf(db.tx(q => createClassroom(q, s.teacher, { grade: '8th', period: '1' }))), /already have an active 8th grade class for period 1/)
  assert.match(await errOf(db.tx(q => createClassroom(q, s.teacher, { grade: '9th', period: '1' }))), /6th, 7th or 8th/)
  assert.match(await errOf(db.tx(q => createClassroom(q, s.teacher, { grade: '7th', period: '1; drop' }))), /Period/)
  const forOther = await db.tx(q => createClassroom(q, s.admin, { grade: '6th', period: '5', teacherId: s.other.id }))
  assert.equal((await db.query<{ teacher_id: string }>('select teacher_id from classrooms where id = $1', [forOther.id]))[0].teacher_id, s.other.id)
  const student = { id: s.other.id, role: 'student' } as SessionUser
  assert.match(await errOf(db.tx(q => createClassroom(q, student, { grade: '6th', period: '2' }))), /Staff only/)
})

test('rename, period change, archive and restore: own classes only, nothing deleted, registration locked on archive', async () => {
  const db = await freshDb(); const s = await staff(db)
  const { created } = await db.tx(q => createFromTemplate(q, s.teacher, SIX_CLASS_TEMPLATE))
  const [a, b] = created
  await db.tx(q => updateClassroom(q, s.teacher, a.id, { name: '8.1 · Code Caverns' }))
  assert.match(await errOf(db.tx(q => updateClassroom(q, s.teacher, a.id, { period: '2' }))), /already uses period 2/)
  assert.match(await errOf(db.tx(q => updateClassroom(q, s.other, a.id, { name: 'Mine now' }))), /Class not found/)
  assert.match(await errOf(db.tx(q => setClassroomActive(q, s.other, a.id, false))), /Class not found/)
  await db.tx(q => enrollmentOverview(q, s.teacher))
  await db.tx(q => setRegistrationOpen(q, s.teacher, b.id, true, 30))
  await db.tx(q => setClassroomActive(q, s.teacher, b.id, false))
  const [reg] = await db.query<{ is_open: boolean }>('select is_open from classroom_registration where classroom_id = $1', [b.id])
  assert.equal(reg.is_open, false, 'archiving locks registration')
  assert.match(await errOf(db.tx(q => setRegistrationOpen(q, s.teacher, b.id, true, 30))), /archived/i)
  // A new 8.2 can take the period; restoring the old one is then refused until a period changes.
  await db.tx(q => createClassroom(q, s.teacher, { grade: '8th', period: '2' }))
  assert.match(await errOf(db.tx(q => setClassroomActive(q, s.teacher, b.id, true))), /already uses period 2/)
  await db.tx(q => updateClassroom(q, s.teacher, b.id, { period: '9' }))
  await db.tx(q => setClassroomActive(q, s.teacher, b.id, true))
  assert.equal((await db.query('select 1 from classrooms where id = $1', [b.id])).length, 1, 'nothing was deleted')
  const audits = (await db.query<{ action: string }>(`select action from audit_log where actor_id = $1 order by id`, [s.teacher.id])).map(r => r.action)
  for (const a of ['classroom.create', 'classroom.update', 'classroom.archive', 'classroom.restore']) assert.ok(audits.includes(a), a)
})

test('quarterly transition authority: administrators always; a teacher only when no other teacher has active classes', async () => {
  const db = await freshDb(); const s = await staff(db)
  // Seed data may contain demo classes owned by the demo teacher; make this test's school a one-teacher school first.
  await db.query('update classrooms set active = false')
  await db.tx(q => createFromTemplate(q, s.teacher, SIX_CLASS_TEMPLATE))
  assert.equal(await db.tx(q => quarterAuthority(q, s.teacher)), 'sole-teacher')
  assert.equal(await db.tx(q => quarterAuthority(q, s.admin)), 'admin')
  const c = await db.tx(q => createClassroom(q, s.other, { grade: '7th', period: '3' }))
  assert.match(await errOf(db.tx(q => quarterAuthority(q, s.teacher))), /Another teacher has active classes/)
  await db.tx(q => setClassroomActive(q, s.other, c.id, false))
  assert.equal(await db.tx(q => quarterAuthority(q, s.teacher)), 'sole-teacher', 'archived classes of others do not count')
  assert.match(await errOf(db.tx(q => quarterAuthority(q, { id: s.teacher.id, role: 'student' } as SessionUser))), /Staff only/)
})

test('permission boundary: administrator-only areas stay administrator-only for teachers', async () => {
  const db = await freshDb()
  try {
    const { teacher, other, admin } = await staff(db)
    const { previewStudentDeletion, deleteStudentRecords } = await import('../src/lib/retention.ts')
    const { lockedNetworks, clearNetworkLockout, recoverTeacher, prepareTeacherRecovery } = await import('../src/lib/security/accounts.ts')
    // Permanent deletion and the retention ledger.
    assert.match(await errOf(db.tx(q => previewStudentDeletion(q, teacher, ['000000']))), /Only an administrator/)
    assert.match(await errOf(db.tx(q => deleteStudentRecords(q, teacher, { codes: ['000000'], confirm: 'x', backup: null, target: 'local' }))), /Only an administrator/)
    // Staff and network security recovery.
    assert.match(await errOf(db.tx(q => lockedNetworks(q, teacher))), /Administrator/)
    assert.match(await errOf(db.tx(q => clearNetworkLockout(q, teacher, { ip: '127.0.0.1', reason: 'test' } as never))), /Administrator/)
    const prepared = await prepareTeacherRecovery()
    assert.match(await errOf(db.tx(q => recoverTeacher(q, teacher, other.id, 'test', prepared))), /Administrator/)
    // The administrator passes the same gates (no rows to act on is fine).
    assert.deepEqual(await db.tx(q => lockedNetworks(q, admin)), [])
  } finally { await db.close() }
})

test('permission boundary: game settings, demo reset and administrator class creation keep their admin gate', async () => {
  // Server actions read the session, so the gate is checked in source: each of these actions must keep { admin: true }.
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../src/app/actions/teacher.ts', import.meta.url), 'utf8')
  for (const name of ['saveConfigAction', 'resetDemoAction', 'createClassroomAction']) {
    const start = src.indexOf(`export async function ${name}(`)
    assert.ok(start >= 0, `${name} exists`)
    const next = src.indexOf('\nexport async function ', start + 1)
    assert.match(src.slice(start, next < 0 ? undefined : next), /\{ admin: true \}/, `${name} stays administrator-only`)
  }
  // startSeason no longer carries a blanket admin flag; quarterAuthority (tested above) decides.
  const season = src.slice(src.indexOf('export async function createSeasonAction('))
  assert.match(season.slice(0, season.indexOf('\nexport async function ', 1)), /startSeason/)
  const rollover = readFileSync(new URL('../src/lib/season/rollover.ts', import.meta.url), 'utf8')
  assert.match(rollover, /quarterAuthority\(q, user\)/)
})
