// Sprint 13 · student management, orientation and account safety. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent } from './helpers.ts'
import { studentDirectory, transferStudents, setStudentsActive, studentHistory } from '../src/lib/intake/students.ts'
import { chooseTag, finishOnboarding, isSafeTag, onboardingState, tagOptions, TAG_ADJECTIVES, TAG_NOUNS } from '../src/lib/intake/onboarding.ts'
import { passwordLoginAllowed, demoModeEnabled } from '../src/lib/access-policy.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import type { Db } from '../src/lib/db.ts'

async function staff(db: Db, classroomId: string) {
  const [c] = await db.query<{ teacher_id: string }>('select teacher_id from classrooms where id=$1', [classroomId])
  const [o] = await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values('teacher',$1,'Other') returning id`, ['sm-other-' + Math.random().toString(36).slice(2, 8)])
  const [oc] = await db.query<{ id: string }>(`insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('Other class','8th','X9','8th',$1) returning id`, [o.id])
  const [t2] = await db.query<{ id: string }>(`select id from classrooms where teacher_id=$1 and id<>$2 limit 1`, [c.teacher_id, classroomId])
  return { teacher: { id: c.teacher_id, role: 'teacher' } as SessionUser, other: { id: o.id, role: 'teacher' } as SessionUser, otherClass: oc.id, secondClass: t2?.id }
}

test('management: directory is scoped and searchable; other teachers see nothing', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const { teacher, other } = await staff(db, s.classroom_id)
    const [me] = await db.query<{ crawler_name: string }>('select crawler_name from students where user_id=$1', [s.user_id])
    const found = await studentDirectory(db, teacher, { search: me.crawler_name.toLowerCase() })
    assert.equal(found.length, 1); assert.equal(found[0].user_id, s.user_id)
    assert.equal((await studentDirectory(db, other, { search: me.crawler_name })).length, 0)
    assert.ok((await studentDirectory(db, other, {})).every(r => r.classroom === 'Other class'))
    await assert.rejects(() => studentDirectory(db, { id: s.user_id, role: 'student' } as SessionUser, {}), /Staff/)
  } finally { await db.close() }
})

test('management: unauthorized enrollment changes are refused', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const { teacher, other, otherClass } = await staff(db, s.classroom_id)
    await assert.rejects(() => db.tx(q => transferStudents(q, other, [s.user_id], otherClass)), /access/)
    await assert.rejects(() => db.tx(q => transferStudents(q, teacher, [s.user_id], otherClass)), /access/)
    await assert.rejects(() => db.tx(q => setStudentsActive(q, other, [s.user_id], false)), /access/)
    await assert.rejects(() => db.tx(q => studentHistory(q, other, s.user_id)), /access/)
    const [row] = await db.query<{ classroom_id: string }>('select classroom_id from students where user_id=$1', [s.user_id])
    assert.equal(row.classroom_id, s.classroom_id)
  } finally { await db.close() }
})

test('management: deactivate keeps records, ends sessions, needs typed confirmation in bulk; restore reopens enrollment', async () => {
  const db = await freshDb()
  try {
    const a = await newStudent(db), b = await newStudent(db)
    const { teacher } = await staff(db, a.classroom_id)
    await db.query(`insert into xp_events(student_id, delta, resulting_xp, category, reason, actor_id) values ($1, 10, 10, 'manual', 'fictional', $2)`, [a.user_id, teacher.id])
    await db.query(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')`, ['x'.repeat(64), a.user_id])
    const before = await db.query<{ n: number }>('select (select count(*) from xp_events where student_id=$1)::int + (select count(*) from inventory where student_id=$1)::int as n', [a.user_id])
    await assert.rejects(() => db.tx(q => setStudentsActive(q, teacher, [a.user_id, b.user_id], false, 'yes')), /DEACTIVATE 2/)
    const r = await db.tx(q => setStudentsActive(q, teacher, [a.user_id, b.user_id], false, 'deactivate 2'))
    assert.equal(r.changed, 2)
    assert.equal((await db.query('select 1 from sessions where user_id=$1', [a.user_id])).length, 0)
    assert.equal((await db.query('select 1 from students where user_id=$1', [a.user_id])).length, 1)
    const after = await db.query<{ n: number }>('select (select count(*) from xp_events where student_id=$1)::int + (select count(*) from inventory where student_id=$1)::int as n', [a.user_id])
    assert.equal(after[0].n, before[0].n)
    assert.equal((await studentDirectory(db, teacher, { status: 'inactive' })).filter(x => [a.user_id, b.user_id].includes(x.user_id)).length, 2)
    await db.tx(q => setStudentsActive(q, teacher, [a.user_id], true))
    const h = await studentHistory(db, teacher, a.user_id)
    assert.equal(h.enrollments[0].reason, 'returning'); assert.equal(h.enrollments[0].ended_at, null)
    assert.equal(h.enrollments[1].end_reason, 'deactivated')
  } finally { await db.close() }
})

test('management: transfer between the teacher\'s own classes records history', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const { teacher, secondClass } = await staff(db, s.classroom_id)
    const target = secondClass ?? (await db.query<{ id: string }>(`insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('Second','7th','Y8','7th',$1) returning id`, [teacher.id]))[0].id
    assert.equal((await db.tx(q => transferStudents(q, teacher, [s.user_id], target))).moved, 1)
    const h = await studentHistory(db, teacher, s.user_id)
    assert.equal(h.enrollments[0].reason, 'transfer')
  } finally { await db.close() }
})

test('orientation: checked names only, one change while pending, no impersonation', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const [other] = await db.query<{ crawler_name: string }>('select crawler_name from students where user_id<>$1 limit 1', [s.user_id])
    for (const t of await tagOptions(db)) assert.ok(isSafeTag(t) && /^[A-Za-z0-9_-]{3,20}$/.test(t), t)
    assert.ok(TAG_ADJECTIVES.every(a => TAG_NOUNS.every(n => `${a}${n}99`.length <= 20)))
    assert.equal(onboardingState({}), 'done'); assert.equal(onboardingState({ onboarding: 'pending' }), 'pending')
    // Not pending → refused.
    await assert.rejects(() => db.tx(q => chooseTag(q, s.user_id, 'BraveFalcon12')), /teacher/)
    await db.query(`update students set prefs = prefs || '{"onboarding":"pending"}'::jsonb where user_id=$1`, [s.user_id])
    await assert.rejects(() => db.tx(q => chooseTag(q, s.user_id, other.crawler_name)), /taken/) // classmate's name
    await assert.rejects(() => db.tx(q => chooseTag(q, s.user_id, 'Anything I want')), /no spaces/)
    await db.query(`update students set crawler_name='BoldOtter07' where user_id<>$1 and user_id=(select user_id from students where user_id<>$1 limit 1)`, [s.user_id])
    await assert.rejects(() => db.tx(q => chooseTag(q, s.user_id, 'boldotter07'.replace('boldotter', 'BoldOtter'))), /taken/)
    await db.tx(q => chooseTag(q, s.user_id, 'CalmComet42'))
    const [u] = await db.query<{ username: string; crawler_name: string }>('select u.username, s.crawler_name from app_users u join students s on s.user_id=u.id where u.id=$1', [s.user_id])
    assert.deepEqual([u.username, u.crawler_name], ['CalmComet42', 'CalmComet42'])
    await assert.rejects(() => db.tx(q => chooseTag(q, s.user_id, 'CalmComet43')), /teacher/) // only once
    await db.tx(q => finishOnboarding(q, s.user_id, 'skipped'))
    assert.equal(onboardingState((await db.query<{ prefs: unknown }>('select prefs from students where user_id=$1', [s.user_id]))[0].prefs), 'skipped')
  } finally { await db.close() }
})

test('S13-1: accounts created with demo mode off are real accounts that can sign in on a deployment', () => {
  const deployedNoDemo = { VERCEL: '1', DEMO_MODE: 'false' }
  const isDemo = demoModeEnabled(deployedNoDemo)
  assert.equal(isDemo, false)
  assert.equal(passwordLoginAllowed(isDemo, deployedNoDemo), true)
  // Before the fix accounts were always is_demo=true, which a deployment refuses.
  assert.equal(passwordLoginAllowed(true, deployedNoDemo), false)
})
