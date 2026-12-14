import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent, uuid } from './helpers.ts'
import { recommendations, diversify, type Recommendation } from '../src/lib/recognition/recommend.ts'
import { grantAwards, dismissRecommendation } from '../src/lib/recognition/awards.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const rec = (kind: Recommendation['kind'], sid: string, strength: number): Recommendation =>
  ({ key: `${kind}:${sid}`, studentId: sid, tag: sid, name: sid, kind, label: '', evidence: '', category: 'custom', title: 't', sensitive: false, strength })

test('diversify: round-robin across evidence types, one per crawler, capped', () => {
  const c = [rec('progression', 'a', 9), rec('progression', 'b', 8), rec('progression', 'c', 7), rec('objective', 'a', 1), rec('collection', 'd', 1), rec('world', 'e', 1)]
  const out = diversify(c, 4)
  assert.equal(out.length, 4)
  assert.equal(new Set(out.map(o => o.studentId)).size, 4)
  assert.equal(new Set(out.map(o => o.kind)).size >= 3, true, 'not just the biggest XP gainers')
  assert.equal(out.filter(o => o.kind === 'progression').length, 1)
})

test('recommendations: evidence from verified records only, private improvement, never auto-granted, dismissals and isolation', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const s2 = await newStudent(db)
    const s3 = await newStudent(db)
    const [c] = await db.query('select * from classrooms where id=$1', [s.classroom_id])
    const teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser
    // s: teacher-verified objective this week.
    const [season] = await db.query("select id from seasons where status='active'")
    const [obj] = await db.query(`insert into objectives(season_id, grade, floor_number, title, category) values ($1,$2,1,'Loop Lab','Project') returning id`, [season.id, c.campaign_grade])
    await db.query(`insert into objective_progress(objective_id, student_id, status, verified_by) values ($1,$2,'complete',$3)`, [obj.id, s.user_id, teacher.id])
    // s2: unverified (self-reported style) progress must not count.
    const [obj2] = await db.query(`insert into objectives(season_id, grade, floor_number, title, category) values ($1,$2,1,'Unverified','Project') returning id`, [season.id, c.campaign_grade])
    await db.query(`insert into objective_progress(objective_id, student_id, status) values ($1,$2,'complete')`, [obj2.id, s2.user_id])
    // s3: personal best week after two active prior weeks.
    for (const [days, xp] of [[9, 10], [16, 15]] as const)
      await db.query(`insert into xp_events(student_id, delta, resulting_xp, category, created_at) values ($1,$2,$2,'classroom', now() - make_interval(days => $3))`, [s3.user_id, xp, days])
    await db.query(`insert into xp_events(student_id, delta, resulting_xp, category) values ($1,60,85,'classroom')`, [s3.user_id])
    const before = await db.query('select count(*)::int as n from weekly_awards')
    const recs = await recommendations(db, teacher, c.id, new Date(), 200)
    const mine = recs.filter(r => [s.user_id, s2.user_id, s3.user_id].includes(r.studentId))
    assert.ok(mine.some(r => r.studentId === s.user_id && r.kind === 'objective' && /Loop Lab/.test(r.evidence)))
    assert.ok(!mine.some(r => r.studentId === s2.user_id && r.kind === 'objective'), 'unverified progress ignored')
    const imp = mine.find(r => r.studentId === s3.user_id)
    assert.equal(imp?.kind, 'improvement')
    assert.equal(imp?.sensitive, true)
    assert.equal((await db.query('select count(*)::int as n from weekly_awards'))[0].n, before[0].n, 'nothing granted automatically')
    for (const r of recs) assert.doesNotMatch(r.evidence, /grade|missing|absent|attendance|help/i)
    // Dismiss hides it; granting an award this week removes the crawler from suggestions.
    await db.tx(q => dismissRecommendation(q, teacher, c.id, imp!.key))
    assert.ok(!(await recommendations(db, teacher, c.id, new Date(), 200)).some(r => r.key === imp!.key))
    await db.tx(q => grantAwards(q, teacher, { studentIds: [s.user_id], category: 'academic', requestId: uuid() }))
    assert.ok(!(await recommendations(db, teacher, c.id, new Date(), 200)).some(r => r.studentId === s.user_id))
    // Isolation and student denial.
    const [o] = await db.query("insert into app_users(role,username,display_name) values('teacher','rec-other','O') returning id")
    await assert.rejects(() => recommendations(db, { id: o.id, role: 'teacher' } as SessionUser, c.id))
    await assert.rejects(() => recommendations(db, { id: s.user_id, role: 'student' } as SessionUser, c.id))
  } finally { await db.close() }
})
