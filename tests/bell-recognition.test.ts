// Convergence G: Bell Work recognition (fictional data only).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bellWeek, openWindow, closeWindow, submit } from './helpers-bell.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { approveDaily, approveWeek, addFlag, resolveFlag } from '../src/lib/grading/ledger.ts'
import { BELL_ACHIEVEMENTS, bellRecognition, ensureBellAchievements } from '../src/lib/bell-work/recognition.ts'
import { revokeAchievement } from '../src/lib/game/engine.ts'

const config = { dailyPoints: 2, weeklyMax: null, late: { mode: 'percent of daily', value: 50 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional rubric.', levels: [] }
const IDS = BELL_ACHIEVEMENTS.map(a => a.id)
const earned = async (db: { query: (s: string, p?: unknown[]) => Promise<Record<string, unknown>[]> }, id: string) =>
  (await db.query('select achievement_id from achievements_earned where student_id=$1 and achievement_id = any($2) order by 1', [id, IDS])).map(r => r.achievement_id)
const publish = (db: { query: (s: string, p?: unknown[]) => Promise<unknown> }) => db.query("update content set status='published', published_at=now() where id = any($1)", [IDS])

test('definitions: six original achievements, in review, no XP and no reward item', async () => {
  const { db } = await bellWeek({ days: ['2026-12-14'] })
  try {
    const rows = await db.query('select id, status, data from content where id = any($1) order by sort_order', [IDS])
    assert.equal(rows.length, 6)
    for (const r of rows) { assert.equal(r.status, 'review'); assert.equal(r.data.reward, null); assert.equal(r.data.xp, 0); assert.equal(r.data.category, 'Assignment completion'); assert.equal(r.data.trigger.type, 'bell-work') }
    assert.deepEqual(new Set(BELL_ACHIEVEMENTS.map(a => a.key)).size, 6)
    // Idempotent, and never re-opens content an administrator retired.
    await db.query("update content set status='retired' where id='ach-bell-full-week'")
    await db.tx(q => ensureBellAchievements(q))
    assert.equal((await db.query("select status from content where id='ach-bell-full-week'"))[0].status, 'retired')
    assert.equal((await db.query('select count(*)::int as n from content where id = any($1)', [IDS]))[0].n, 6)
  } finally { await db.close() }
})

test('awards only from approved credit, privately, without XP; flags hold; zero points and unpublished never count', async () => {
  const { db, teacher, sessions, students, cls, season } = await bellWeek()
  try {
    const [a, b, c] = students
    const p = await savePolicy(db, teacher, { name: 'Fictional', config })
    for (const s of sessions) { await openWindow(db, s); await submit(db, s, a, `Fictional answer for ${s.slice(0, 4)}`); await submit(db, s, b, 'idk'); await submit(db, s, c, 'Fictional answer'); await closeWindow(db, s) }
    // Still in review: approval awards nothing.
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: a, policyId: p.id, points: 2 }))
    assert.deepEqual(await earned(db, a), [])
    await publish(db)
    // Seed an unrelated award explicitly: Bell Work assertions must not count other achievements.
    await db.query("insert into announcements(student_id,kind,headline,body,expression,payload,is_public) values ($1,'achievement','Fictional unrelated award','Fixture','amused',$2::jsonb,false)", [a, JSON.stringify({ achievementId: 'ach-unrelated-fixture' })])
    const xpBefore = (await db.query('select count(*)::int as n from xp_events'))[0].n
    const invBefore = (await db.query('select count(*)::int as n from inventory where student_id=$1', [a]))[0].n
    // Zero points is not meaningful credit.
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: b, policyId: p.id, points: 0 }))
    assert.deepEqual(await earned(db, b), [])
    // An unresolved review flag holds the response until the teacher resolves it.
    const f = await db.tx(q => addFlag(q, teacher, { sessionId: sessions[0], studentId: c, category: 'possible outside assistance', explanation: 'Fictional' }))
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: c, policyId: p.id, points: 2 }))
    assert.deepEqual(await earned(db, c), [])
    await db.tx(q => resolveFlag(q, teacher, f.id))
    assert.deepEqual(await earned(db, c), ['ach-bell-first-signal'])
    // Student A: credit approved before publishing is counted at the next approval.
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[1], studentId: a, policyId: p.id, points: 2 }))
    assert.deepEqual(await earned(db, a), ['ach-bell-first-signal'])
    // Full week: every required activity completed and the week approved.
    await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: p.id, points: 6 }))
    assert.deepEqual(await earned(db, a), ['ach-bell-first-signal', 'ach-bell-full-week'])
    // Private only: announcement to the student, no public celebration, no XP, no item.
    const ann = await db.query("select is_public, student_id from announcements where kind='achievement' and student_id=$1 and payload->>'achievementId'=any($2)", [a, IDS])
    assert.equal(ann.length, 2); assert.ok(ann.every(x => x.is_public === false))
    assert.equal((await db.query("select count(*)::int as n from announcements where kind='celebration' and body like '%Signal%'"))[0].n, 0)
    assert.equal((await db.query('select count(*)::int as n from xp_events'))[0].n, xpBefore)
    assert.equal((await db.query('select count(*)::int as n from inventory where student_id=$1', [a]))[0].n, invBefore)
    // Re-approval does not duplicate; a teacher revocation is respected.
    await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: a, policyId: p.id, points: 1 }))
    assert.equal((await earned(db, a)).length, 2)
    assert.equal((await db.query("select count(*)::int n from announcements where kind='achievement' and student_id=$1 and payload->>'achievementId'=any($2)", [a, IDS]))[0].n, 2, 'reapproval sends no duplicate Bell Work announcement')
    await db.tx(q => revokeAchievement(q, a, 'ach-bell-full-week', teacher.id))
    await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: p.id, points: 5 }))
    assert.deepEqual(await earned(db, a), ['ach-bell-first-signal'])
  } finally { await db.close() }
})

test('a week with missing work is not complete; worlds and quarters need every week', async () => {
  const { db, teacher, sessions, students, cls, season } = await bellWeek({ days: ['2026-12-14', '2026-12-15'] })
  try {
    const [a, b] = students
    const p = await savePolicy(db, teacher, { name: 'Fictional', config })
    await publish(db)
    await openWindow(db, sessions[0]); await submit(db, sessions[0], b, 'Fictional answer'); await closeWindow(db, sessions[0]); await closeWindow(db, sessions[1])
    await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: b, policyId: p.id, points: 1 }))
    assert.ok(!(await bellRecognition(db, b)).has('full-week')) // 1/2* is not complete
    await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: a, policyId: p.id, points: 0 }))
    assert.ok(!(await bellRecognition(db, a)).has('full-week')) // 0/2** neither
    // World 2 = weeks 4–6; quarter = weeks 1–9 (approved complete weeks, inserted directly for brevity).
    const add = (w: number) => db.query("insert into bell_week_grades(classroom_id,season_id,week,student_id,policy_id,points,max_points,completion,approved_by) values ($1,$2,$3,$4,$5,4,4,'2/2',$6) on conflict do nothing", [cls.id, season, w, a, p.id, teacher.id])
    for (const w of [4, 6]) await add(w)
    assert.ok(!(await bellRecognition(db, a)).has('world-complete'))
    await db.query("delete from bell_week_grades where week=5 and student_id=$1", [a]); await add(5)
    const got = await bellRecognition(db, a)
    assert.ok(got.has('world-complete')); assert.ok(!got.has('quarter-complete'))
    for (const w of [1, 2, 3, 7, 8, 9]) await add(w)
    assert.ok((await bellRecognition(db, a)).has('quarter-complete'))
  } finally { await db.close() }
})

test('makeup recovery requires an absence or technical problem; a skipped day with a makeup is not rewarded', async () => {
  const { db, teacher, sessions, students } = await bellWeek({ days: ['2026-12-14'] })
  try {
    const [a, b] = students
    const p = await savePolicy(db, teacher, { name: 'Fictional', config })
    await publish(db)
    await openWindow(db, sessions[0], false)
    await db.tx(q => attendanceAction(q, teacher, { sessionId: sessions[0], ids: [a], kind: 'attendance', value: 'absent' }))
    const deadline = new Date(Date.now() + 3600e3).toISOString(), closesAt = new Date(Date.now() + 7200e3).toISOString()
    await db.tx(q => attendanceAction(q, teacher, { sessionId: sessions[0], ids: [a, b], kind: 'makeup', note: 'Fictional makeup window', deadline, closesAt }))
    await submit(db, sessions[0], a, 'Fictional makeup answer'); await submit(db, sessions[0], b, 'Fictional makeup answer')
    const st = await db.query('select status from bell_responses where session_id=$1 order by student_id', [sessions[0]])
    assert.ok(st.every(r => r.status === 'makeup submitted'))
    for (const s of [a, b]) await db.tx(q => approveDaily(q, teacher, { sessionId: sessions[0], studentId: s, policyId: p.id, points: 2 }))
    assert.ok((await earned(db, a)).includes('ach-bell-makeup-recovery'))
    assert.ok(!(await earned(db, b)).includes('ach-bell-makeup-recovery'))
    assert.ok((await earned(db, b)).includes('ach-bell-first-signal'))
  } finally { await db.close() }
})
