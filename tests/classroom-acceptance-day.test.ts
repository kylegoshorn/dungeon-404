/**
 * Classroom Acceptance Regression Suite — Full School Day (DAY-01 through DAY-16)
 * Base commit: f627162 (branch: feature/classroom-acceptance-tests)
 *
 * Scope: Automated tests that can pass against the current f627162 implementation
 * using fictional data and local/PostgreSQL test helpers.
 * Upcoming-feature tests (e.g., DAY-17 partial-failure 3-grade lock) live in
 * `tests/classroom-acceptance-upcoming.test.ts`.
 */
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { openWindow, closeWindow } from './helpers-bell.ts'
import { defaultSchedule, sessionWindow, schoolInstant } from '../src/lib/bell-work/schedule.ts'
import { bellClock } from '../src/lib/bell-work/clock.ts'
import { saveLesson, saveDisplay, publishDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { openBell, submitBell } from '../src/lib/bell-work/server.ts'
import { attendanceAction, checkIn, finalizeRecap } from '../src/lib/bell-work/attendance.ts'
import { sharedProjectorSource } from '../src/lib/classroom/shared-projector.ts'
import { classProjectorBoard } from '../src/lib/recognition/leaderboards.ts'
import { setRecognitionPrefs } from '../src/lib/recognition/hall.ts'
import { DEFAULT_CONFIG } from '../src/lib/game/config.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('DAY-05 partial: schedule and clock arithmetic, not device synchronization', () => {
  const eighthP1 = defaultSchedule('8th', 1)!
  assert.ok(eighthP1, '8th Period 1 default schedule exists')

  // Standard Monday (2026-12-14, EST = UTC-5): bell 09:15 -> opens 09:00, due 09:18, closes 10:00
  const std = sessionWindow(eighthP1, '2026-12-14')
  assert.equal(std.opensAt.toISOString(), '2026-12-14T14:00:00.000Z')
  assert.equal(std.deadline.toISOString(), '2026-12-14T14:18:00.000Z')
  assert.equal(std.closesAt.toISOString(), '2026-12-14T15:00:00.000Z')

  // Wednesday Late Start (2026-12-16): bell 09:55 -> due 09:58
  const wed = sessionWindow(eighthP1, '2026-12-16')
  assert.equal(wed.deadline.toISOString(), '2026-12-16T14:58:00.000Z')

  // Two-Hour Delay override: bell 10:40 -> due 10:43
  const delay = sessionWindow({ ...eighthP1, overrides: { '2026-12-14': 'delay' } }, '2026-12-14')
  assert.equal(delay.deadline.toISOString(), '2026-12-14T15:43:00.000Z')

  // Server-authoritative countdown state transitions across 09:18 and 10:00 ET
  const openState = bellClock(schoolInstant('2026-12-14', '09:02').getTime(), std.deadline.getTime(), std.opensAt.getTime(), std.closesAt.getTime())
  assert.equal(openState.state, 'open')

  const lateState = bellClock(schoolInstant('2026-12-14', '09:19').getTime(), std.deadline.getTime(), std.opensAt.getTime(), std.closesAt.getTime())
  assert.equal(lateState.state, 'late')
  assert.match(lateState.detail, /Late answers accepted until/i)

  const closedState = bellClock(schoolInstant('2026-12-14', '10:01').getTime(), std.deadline.getTime(), std.opensAt.getTime(), std.closesAt.getTime())
  assert.equal(closedState.state, 'closed')
})

test('DAY-02 / DAY-06 / DAY-07 / DAY-08: Bell Work on-time (+5 XP), revision (0 extra XP), late (0 XP), and post-close rejection', async () => {
  const db = await freshDb()
  try {
    const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
    const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
    await db.query("update seasons set starts_on='2026-11-01',ends_on='2027-02-01' where status='active'")

    const lesson = lessonInput.parse({
      grade: '8th',
      course: 'CS',
      week: 1,
      lessonNumber: 1,
      instructionalDay: 11,
      title: 'Fictional Day 11 Lesson',
      body: { bellWork: 'Explain how a loop reduces repeated code.', gradingGuidance: 'PRIVATE rubric note' },
    })
    const tpl = await saveLesson(db, teacher, lesson)
    const disp = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', lesson, tpl.id, 0))
    await db.tx(q => publishDisplay(q, teacher, cls.id, disp.version))
    const session = await db.tx(q => openBell(q, teacher, cls.id, '2026-12-14'))

    const students = await db.query<{ user_id: string }>('select user_id from students where classroom_id=$1 order by user_id limit 3', [cls.id])
    const sOnTime = { id: students[0].user_id, role: 'student' } as SessionUser
    const sLate = { id: students[1].user_id, role: 'student' } as SessionUser
    const sMissing = { id: students[2].user_id, role: 'student' } as SessionUser
    const [onTimeBefore] = await db.query<{xp:number}>('select xp from students where user_id=$1', [sOnTime.id])
    const [lateBefore] = await db.query<{xp:number}>('select xp from students where user_id=$1', [sLate.id])
    const [{n: eventsBefore}] = await db.query<{n:number}>("select count(*)::int as n from xp_events where student_id=$1 and category='bell-work'", [sOnTime.id])

    // Open on-time window
    await openWindow(db, session.id)

    // DAY-06: On-time submission awards +5 XP once; revision awards 0 extra XP
    const first = await db.tx(q => submitBell(q, sOnTime, session.id, 'Loops repeat instructions cleanly.', 0))
    assert.equal(first.status, 'on time')
    assert.equal(first.xpAwarded, 5)

    const rev = await db.tx(q => submitBell(q, sOnTime, session.id, 'Loops repeat instructions without copy-pasting.', 1))
    assert.equal(rev.status, 'on time')
    assert.equal(rev.xpAwarded, 0)
    assert.equal(rev.original_response, 'Loops repeat instructions cleanly.')
    assert.equal(rev.revision, 2)
    const [onTimeAfter] = await db.query<{xp:number}>('select xp from students where user_id=$1', [sOnTime.id])
    const [{n: eventsAfter}] = await db.query<{n:number}>("select count(*)::int as n from xp_events where student_id=$1 and category='bell-work'", [sOnTime.id])
    assert.equal(onTimeAfter.xp, onTimeBefore.xp + 5, 'the persisted balance increases exactly once')
    assert.equal(eventsAfter, eventsBefore + 1, 'the revision creates no duplicate Bell Work reward event')

    // DAY-07: Cross cutoff into late window -> accepted, marked late, 0 XP
    await db.query("update bell_roster set deadline=now()-interval '2 minutes' where session_id=$1", [session.id])
    const late = await db.tx(q => submitBell(q, sLate, session.id, 'Submitted after the 3-minute bell.', 0))
    assert.equal(late.status, 'late')
    assert.equal(late.xpAwarded, 0)
    const [lateAfter] = await db.query<{xp:number}>('select xp from students where user_id=$1', [sLate.id])
    assert.equal(lateAfter.xp, lateBefore.xp, 'a late submission does not change persisted XP')

    // DAY-08: Close class window -> submission rejected; missing student is NOT auto-marked absent
    await closeWindow(db, session.id)
    await assert.rejects(() => db.tx(q => submitBell(q, sMissing, session.id, 'Too late after class.', 0)), /Submission window is closed/)
    const [att] = await db.query('select status from bell_attendance where session_id=$1 and student_id=$2', [session.id, sMissing.id])
    assert.equal(att, undefined, 'Missing Bell Work never auto-marks a student absent')
  } finally {
    await db.close()
  }
})

test('[partial behavior + static inspection] DAY-03 / DAY-14 / DAY-15: Shared projector switches across grades, CFU, Music, East Time, Timer with strict privacy', async () => {
  const base = { cfu: null, periods: ['p8-1', 'p8-2', 'p7-3'], timer: false, choice: { kind: 'lesson' as const, grade: '8th', scale: 1 }, grades: ['6th', '7th', '8th'] }
  assert.equal(sharedProjectorSource(base), '/display/lesson?clean=1&grade=8th&scale=1')
  assert.equal(sharedProjectorSource({ ...base, choice: { kind: 'lesson', grade: '7th', scale: 1 } }), '/display/lesson?clean=1&grade=7th&scale=1')
  assert.equal(sharedProjectorSource({ ...base, cfu: 'p8-1' }), '/display/checkpoint?c=p8-1&clean=1')
  assert.equal(sharedProjectorSource({ ...base, choice: { kind: 'music', scale: 1 } }), '/display/music')
  assert.equal(sharedProjectorSource({ ...base, timer: true }), '/display/timer?clean=1&room=1')

  // DAY-03: Projector board exposes crawler tags + level only and honors rankings opt-outs
  const db = await freshDb()
  try {
    const [cls] = await db.query('select * from classrooms limit 1')
    const [hidden, visible] = await db.query<{ user_id: string; crawler_name: string }>('select user_id, crawler_name from students where classroom_id=$1 limit 2', [cls.id])
    await db.query('update students set xp=900 where user_id=$1', [hidden.user_id])
    await db.query('update students set xp=850 where user_id=$1', [visible.user_id])
    await db.tx(q => setRecognitionPrefs(q, { id: hidden.user_id, role: 'student' } as SessionUser, hidden.user_id, { hide_from_boards: true }))

    const board = await classProjectorBoard(db, { id: cls.id, rankings_enabled: true })
    assert.ok(board.some(r => r.tag === visible.crawler_name))
    assert.ok(board.every(r => r.tag !== hidden.crawler_name))
    assert.ok(board.every(r => Object.keys(r).sort().join(',') === 'level,tag'))
    assert.deepEqual(await classProjectorBoard(db, { id: cls.id, rankings_enabled: false }), [])
  } finally {
    await db.close()
  }

  // DAY-14: Live Checkpoint renders after Bell Work on student Today page
  const crawlerPage = readFileSync(new URL('../src/app/crawler/page.tsx', import.meta.url), 'utf8')
  const bwIdx = crawlerPage.indexOf('<BellWork')
  const cfuIdx = crawlerPage.indexOf('<LiveCheckpoint')
  assert.ok(bwIdx > 0 && cfuIdx > bwIdx, 'LiveCheckpoint appears after BellWork on Today')
})

test('DAY-09 / DAY-10 / DAY-11 / DAY-12 / DAY-13 / DAY-16: Attendance, excused, tech flag, +5 min accommodation, check-in, 6th Typing & recap', async () => {
  const db = await freshDb()
  try {
    const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
    const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
    const [season] = await db.query("select id from seasons where status='active'")
    const [session] = await db.query(
      `insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by)
       values($1,$2,'2026-12-14','{"body":{"bellWork":"Fictional question"}}',now()-interval '20 minutes',now()-interval '2 minutes',now()+interval '30 minutes',$3) returning *`,
      [cls.id, season.id, teacher.id],
    )
    const roster = await db.query<{ user_id: string }>('select user_id from students where classroom_id=$1 order by user_id limit 5', [cls.id])
    const ids = roster.map(r => r.user_id)
    await db.query(
      `insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at)
       select $1,user_id,classroom_id,now()-interval '2 minutes',now()+interval '30 minutes' from students where classroom_id=$2`,
      [session.id, cls.id],
    )

    // DAY-09: Mark absent & excused without XP deduction
    const [xpBefore] = await db.query<{ xp: number }>('select xp from students where user_id=$1', [ids[0]])
    await db.tx(q => attendanceAction(q, teacher, { sessionId: session.id, ids: [ids[0]], kind: 'attendance', value: 'absent', note: 'Empty desk' }))
    await db.tx(q => attendanceAction(q, teacher, { sessionId: session.id, ids: [ids[0]], kind: 'disposition', value: 'excused', note: 'Excused absence' }))
    const [xpAfter] = await db.query<{ xp: number }>('select xp from students where user_id=$1', [ids[0]])
    assert.equal(xpAfter.xp, xpBefore.xp)

    // DAY-10: Late arrival with note preserved & clean Undo
    await db.tx(q => attendanceAction(q, teacher, { sessionId: session.id, ids: [ids[1]], kind: 'attendance', value: 'late arrival', note: 'Hall pass from math' }))
    await db.tx(q => attendanceAction(q, teacher, { sessionId: session.id, ids: [ids[1]], kind: 'attendance', value: 'unconfirmed', preserveNote: true }))
    const [undoneAtt] = await db.query<{ status: string; note: string }>('select status, note from bell_attendance where session_id=$1 and student_id=$2', [session.id, ids[1]])
    assert.equal(undoneAtt.status, 'unconfirmed')
    assert.equal(undoneAtt.note, 'Hall pass from math')

    // DAY-11: Technical problem flag stays separate from attendance
    await db.tx(q => attendanceAction(q, teacher, { sessionId: session.id, ids: [ids[2]], kind: 'technical', value: 'true' }))
    const [techRow] = await db.query<{ technical_problem: boolean }>('select technical_problem from bell_roster where session_id=$1 and student_id=$2', [session.id, ids[2]])
    assert.equal(techRow.technical_problem, true)

    // DAY-12: Individual +5 min timing accommodation records on-time while peer is late
    const extDeadline = new Date(Date.now() + 5 * 60_000).toISOString()
    const extClose = new Date(Date.now() + 30 * 60_000).toISOString()
    await db.tx(q => attendanceAction(q, teacher, { sessionId: session.id, ids: [ids[3]], kind: 'timing', note: 'Approved +5 min accommodation', deadline: extDeadline, closesAt: extClose }))
    const accRes = await db.tx(q => submitBell(q, { id: ids[3], role: 'student' } as SessionUser, session.id, 'Accommodated on-time answer', 0))
    assert.equal(accRes.status, 'on time')

    // DAY-13: Student check-in recorded without overwriting unconfirmed attendance
    await db.tx(q => checkIn(q, { id: ids[4], role: 'student' } as SessionUser, session.id, 'still working'))
    const [ci] = await db.query<{ reason: string }>('select reason from bell_checkins where session_id=$1 and student_id=$2', [session.id, ids[4]])
    assert.equal(ci.reason, 'still working')
    const [checkinAttendance] = await db.query('select status from bell_attendance where session_id=$1 and student_id=$2', [session.id, ids[4]])
    assert.equal(checkinAttendance, undefined, 'self-report does not create a teacher attendance decision')

    // DAY-16: 6th grade Typing.com policy & daily recap finalization
    assert.equal(defaultSchedule('6th', 5), null, 'No sixth-grade schedule is invented; configured schedules remain supported')
    assert.ok(DEFAULT_CONFIG.expectations.some(e => /Typing\.com.*three minutes/i.test(e)))
    await db.tx(q => finalizeRecap(q, teacher, session.id, true))
    const [recap] = await db.query<{ recap_finalized_at: string | null }>('select recap_finalized_at from bell_sessions where id=$1', [session.id])
    assert.ok(recap.recap_finalized_at)
  } finally {
    await db.close()
  }
})
