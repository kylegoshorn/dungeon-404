// A two-hour delay announced after the day was confirmed: unopened Bell Work moves, everything else keeps its times.
import test from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { setSchoolDay, moveUnopenedSession } from '../src/lib/bell-work/school-day.ts'
import { defaultSchedule, sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const iso = (d: unknown) => new Date(d as string).toISOString()
async function world() {
  const db = await freshDb()
  const [c] = await db.query("select id, teacher_id from classrooms where campaign_grade='8th' and period='1' limit 1")
  const [season] = await db.query("select id from seasons where status='active'")
  const students = (await db.query('select user_id from students where classroom_id=$1 order by user_id limit 2', [c.id])).map(r => r.user_id)
  const teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser, day = '2035-01-08' // a Monday far ahead: nothing has opened
  const w = sessionWindow(defaultSchedule('8th', '1'), day)
  const [s] = await db.query('insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,$5,$6,$7,$8) returning id', [c.id, season.id, day, '{"body":{"bellWork":"Fictional?"}}', w.opensAt, w.deadline, w.closesAt, teacher.id])
  const own = new Date(w.deadline.getTime() + 600000)
  await db.query('insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) values($1,$2,$3,$4,$6),($1,$5,$3,$7,$6)', [s.id, students[0], c.id, w.deadline, students[1], w.closesAt, own])
  const times = async () => ({ session: (await db.query('select opens_at,deadline,closes_at from bell_sessions where id=$1', [s.id])).map(r => [iso(r.opens_at), iso(r.deadline), iso(r.closes_at)])[0], roster: Object.fromEntries((await db.query('select student_id,deadline from bell_roster where session_id=$1', [s.id])).map(r => [r.student_id, iso(r.deadline)])) })
  return { db, c, teacher, day, w, s, students, own, times }
}

test('prepared but unopened Bell Work moves to the delay bells and back; a student’s own approved time stays', async () => {
  const { db, c, teacher, day, w, students, own, times } = await world()
  try {
    const before = await times()
    const [r] = await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'delay'))
    assert.deepEqual([r.applied, r.existingSession, r.moved], [true, true, true])
    const after = await times()
    assert.deepEqual(after.session, ['2035-01-08T15:25:00.000Z', '2035-01-08T15:43:00.000Z', '2035-01-08T16:10:00.000Z'])
    assert.equal(after.roster[students[0]], '2035-01-08T15:43:00.000Z'); assert.equal(after.roster[students[1]], own.toISOString())
    assert.equal((await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'delay')))[0].moved, false, 'the same choice again changes nothing')
    // No school: the unopened work is taken back whole, and returns with the same approved time (day-closure.test.ts has the details).
    const [off] = await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'none')); assert.deepEqual([off.moved, off.takenBack?.approved, off.existingSession], [false, 0, false])
    assert.equal((await db.query('select 1 from bell_roster')).length, 0)
    const [back] = await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'normal')); assert.equal(back.reopened?.restored, true); assert.equal((await times()).roster[students[1]], own.toISOString()); assert.deepEqual((await times()).session, before.session); assert.equal(iso(w.deadline), before.roster[students[0]])
  } finally { await db.close() }
})

test('Bell Work with an answer, or already open, never moves', async () => {
  const { db, c, teacher, day, s, students, times, w } = await world()
  try {
    await db.query("insert into bell_responses(session_id,student_id,original_response,response,submitted_at,deadline,status) values($1,$2,'a','a',now(),$3,'on time')", [s.id, students[0], w.deadline])
    const before = await times(); assert.equal((await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'delay')))[0].moved, false); assert.deepEqual(await times(), before)
    await db.query('delete from bell_responses where session_id=$1', [s.id]); await db.query("update bell_sessions set opens_at=now()-interval '1 minute' where id=$1", [s.id])
    const open = await times(); const cfg = { ...defaultSchedule('8th', '1')!, overrides: { [day]: 'delay' } }
    assert.equal(await db.tx(q => moveUnopenedSession(q, teacher, c.id, cfg, day)), false); assert.deepEqual(await times(), open)
  } finally { await db.close() }
})

test('marking attendance at the same moment as the move: both succeed', async t => {
  if (!process.env.TEST_DATABASE_URL) return t.skip('needs two PostgreSQL connections')
  const { db, c, teacher, day, s, students, times } = await world()
  try {
    // The attendance mark holds the student's row while the move already holds the day.
    let held!: () => void, go!: () => void
    const holding = new Promise<void>(r => { held = r }), release = new Promise<void>(r => { go = r })
    const mark = db.tx(async q => { await q.query('select 1 from bell_roster where session_id=$1 and student_id=$2 for update', [s.id, students[0]]); held(); await release; return attendanceAction(q, teacher, { sessionId: s.id, ids: [students[0]], kind: 'attendance', value: 'absent' }) })
    await holding
    const move = db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'delay')); await new Promise(r => setTimeout(r, 500)); go()
    const both = await Promise.allSettled([mark, move])
    assert.deepEqual(both.map(x => x.status === 'fulfilled' ? 'ok' : String(x.reason)), ['ok', 'ok'])
    assert.equal((await times()).session[1], '2035-01-08T15:43:00.000Z')
    assert.equal((await db.query('select status from bell_attendance where session_id=$1', [s.id]))[0].status, 'absent')
  } finally { await db.close() }
})
