// Dungeon 404 · realistic FICTIONAL classroom history for the Phase 2 activation rehearsal.
// Runs against a LOCAL database in the Sprint 17 state (the 13 migrations after Phase 1), using the app's own
// functions, so the records look exactly like a real classroom week would leave them:
//   a published lesson with a Bell Work question · an on-time, a late and a revised response · attendance ·
//   approved daily grades · an approved weekly grade · XP history · a classroom transfer (enrollment history).
//   FIXTURE_DATABASE_URL=postgres://postgres@127.0.0.1:55517/standin node --experimental-strip-types scripts/activation-fixture.ts
import { openDb } from '../src/lib/db.ts'
import { saveLesson, saveDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { publishWithBell, submitBell } from '../src/lib/bell-work/server.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { approveDaily, approveWeek, weeklyLedger } from '../src/lib/grading/ledger.ts'
import { awardXp } from '../src/lib/game/engine.ts'
import { transferStudents } from '../src/lib/intake/students.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const url = process.env.FIXTURE_DATABASE_URL
if (!url || !/^postgres(ql)?:\/\/[^@]*@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error('Set FIXTURE_DATABASE_URL to a LOCAL database (127.0.0.1 or localhost). Hosted databases are refused.')
  process.exit(1)
}
const fail = (m: string) => { throw new Error(m) }
const db = await openDb({ url })
try {
  const migs = (await db.query<{ n: number }>('select count(*)::int as n from schema_migrations'))[0].n
  if (migs !== 13) fail(`expected the 13-migration Sprint 17 state, found ${migs}`)

  const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
  const [other] = await db.query("select id from classrooms where id <> $1 order by campaign_grade desc, period limit 1", [cls.id])
  const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
  const [season] = await db.query("select starts_on::text as s from seasons where status='active'")
  const day = season.s > '2026-12-14' ? season.s : '2026-12-14'

  // 1. Published lesson with a Bell Work question (the display and the Bell Work come from one snapshot).
  const l = lessonInput.parse({ grade: '8th', course: 'Computing Foundations', week: 5, lessonNumber: 21, instructionalDay: 1,
    title: 'Fictional rehearsal: debugging a loop', body: { bellWork: 'What is one clue that a loop never ends?', objectives: 'Trace a loop to find why it never stops.', successCriteria: 'I can point to the line that never changes.' } })
  const t = await saveLesson(db, teacher, l)
  const d = await db.tx(q => saveDisplay(q, teacher, cls.id, 'automatic', l, t.id, 0))
  const { sessionId } = await db.tx(q => publishWithBell(q, teacher, cls.id, d.version, day))

  // Open the window now so responses can be submitted in real time.
  await db.query("update bell_sessions set opens_at=now()-interval '2 hours', deadline=now()+interval '1 hour', closes_at=now()+interval '2 hours' where id=$1", [sessionId])
  await db.query("update bell_roster set deadline=now()+interval '1 hour', closes_at=now()+interval '2 hours' where session_id=$1", [sessionId])
  const roster = (await db.query('select student_id from bell_roster where session_id=$1 order by student_id', [sessionId])).map(r => r.student_id as string)
  if (roster.length < 6) fail('classroom roster too small for the fixture')
  const [onTime, reviser, late, absent, tardy, mover] = roster
  const student = (id: string) => ({ id, role: 'student' } as SessionUser)

  // 2. On-time response, and a response revised once (both before the deadline).
  await db.tx(q => submitBell(q, student(onTime), sessionId, 'Fictional answer: the counter never changes.', 0))
  await db.tx(q => submitBell(q, student(reviser), sessionId, 'Fictional first draft.', 0))
  await db.tx(q => submitBell(q, student(reviser), sessionId, 'Fictional revision: the condition stays true forever.', 1))
  // 3. Late response: the deadline passes, the class is still in session.
  await db.query("update bell_sessions set deadline=now()-interval '1 minute' where id=$1", [sessionId])
  await db.query("update bell_roster set deadline=now()-interval '1 minute' where session_id=$1", [sessionId])
  await db.tx(q => submitBell(q, student(late), sessionId, 'Fictional late answer: it keeps printing.', 0))
  // 4. Attendance.
  await db.tx(q => attendanceAction(q, teacher, { sessionId, ids: [absent], kind: 'attendance', value: 'absent' }))
  await db.tx(q => attendanceAction(q, teacher, { sessionId, ids: [tardy], kind: 'attendance', value: 'late arrival' }))
  await db.tx(q => attendanceAction(q, teacher, { sessionId, ids: [onTime, reviser, late], kind: 'attendance', value: 'present' }))
  // Class ends: the activity closes.
  await db.query("update bell_sessions set closes_at=now()-interval '1 second' where id=$1", [sessionId])
  await db.query("update bell_roster set closes_at=now()-interval '1 second' where session_id=$1", [sessionId])

  // 5. Approved daily grades and one approved weekly grade.
  const p = await savePolicy(db, teacher, { name: 'Fictional rehearsal policy', config: { dailyPoints: 2, weeklyMax: null, late: { mode: 'full credit', value: 0 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional rubric', levels: [] } })
  for (const [id, pts] of [[onTime, 2], [reviser, 2], [late, 1]] as const) await db.tx(q => approveDaily(q, teacher, { sessionId, studentId: id, policyId: p.id, points: pts }))
  const [g] = await weeklyLedger(db, teacher, { classroomIds: [cls.id], studentId: onTime })
  if (!g) fail('no weekly ledger entry for the on-time student')
  await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: g.seasonId, week: g.week, studentId: onTime, policyId: p.id, points: 2 }))

  // 6. XP history (an award and a correction) and 7. a classroom transfer (enrollment history).
  await db.tx(q => awardXp(q, { studentId: onTime, delta: 25, reason: 'Fictional rehearsal award', category: 'participation', actorId: teacher.id }))
  await db.tx(q => awardXp(q, { studentId: late, delta: -5, reason: 'Fictional rehearsal correction', category: 'correction', actorId: teacher.id }))
  await db.tx(q => transferStudents(q, teacher, [mover], other.id))

  const n = async (sql: string, args: unknown[] = []) => (await db.query<{ n: number }>(sql, args))[0].n
  const summary = {
    publishedLesson: await n("select count(*)::int as n from classroom_lessons where classroom_id=$1 and published is not null", [cls.id]),
    bellSession: await n('select count(*)::int as n from bell_sessions where id=$1', [sessionId]),
    onTime: await n("select count(*)::int as n from bell_responses where session_id=$1 and status='on time'", [sessionId]),
    late: await n("select count(*)::int as n from bell_responses where session_id=$1 and status='late'", [sessionId]),
    revised: await n('select count(*)::int as n from bell_responses where session_id=$1 and revision > 0', [sessionId]),
    revisions: await n('select count(*)::int as n from bell_response_revisions r join bell_responses b on b.id=r.response_id where b.session_id=$1', [sessionId]),
    attendance: await n('select count(*)::int as n from bell_attendance where session_id=$1', [sessionId]),
    dailyGrades: await n('select count(*)::int as n from bell_evaluations where session_id=$1', [sessionId]),
    weeklyGrades: await n('select count(*)::int as n from bell_week_grades where classroom_id=$1', [cls.id]),
    xpEvents: await n("select count(*)::int as n from xp_events where reason like 'Fictional rehearsal%'"),
    transfers: await n('select count(*)::int as n from enrollment_history where student_id=$1', [mover]),
  }
  for (const [k, v] of Object.entries(summary)) if (!(v > 0)) fail(`fixture produced no ${k}`)
  console.log('Fictional classroom fixture:', Object.entries(summary).map(([k, v]) => `${k}=${v}`).join(' '))
} finally { await db.close() }
