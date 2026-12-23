/** Classroom acceptance fixtures on top of rehearsal-seed.ts: a published Bell Work day, seats (some students left
 *  unseated), Bell Work states and project help. Fictional data, local embedded database only. Run with the server stopped. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { openDb } from '../../src/lib/db.ts'
import { schoolDate } from '../../src/lib/season/calendar.ts'
import { saveLesson, saveDisplay, lessonInput } from '../../src/lib/classroom/lessons.ts'
import { publishWithBell, submitBell } from '../../src/lib/bell-work/server.ts'
import { recordHelp, campaignProjects } from '../../src/lib/game/help.ts'
import type { SessionUser } from '../../src/lib/auth.ts'
if (process.env.DATABASE_URL || process.env.VERCEL || !process.env.LOCAL_PGLITE_DIR || process.env.DEMO_MODE !== 'true') throw Error('Local fictional database only')
const db = await openDb(), day = schoolDate(new Date())
try {
  const [u] = await db.query("select id from app_users where username='demo.teacher'"), teacher = { id: u.id, role: 'teacher' } as SessionUser
  const out: Record<string, unknown> = { day, classes: {} }
  for (const c of await db.query("select id,name,campaign_grade,period from classrooms where teacher_id=$1 and active order by campaign_grade,period", [teacher.id])) {
    const roster = (await db.query('select s.user_id,s.crawler_name,s.real_name from students s join app_users a on a.id=s.user_id and a.active where s.classroom_id=$1 order by s.xp desc,s.real_name', [c.id]))
    ;(out.classes as Record<string, unknown>)[c.campaign_grade + ':' + c.period] = { id: c.id, name: c.name, students: roster.map(r => ({ id: r.user_id, crawler: r.crawler_name })) }
    const cells = Array(32).fill(null), seats = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    roster.slice(0, Math.max(1, roster.length - 2)).forEach((r, i) => { if (i < seats.length) cells[seats[i]] = r.user_id })
    await db.query('insert into seating_charts(classroom_id,row_count,col_count,cells) values($1,4,8,$2::jsonb) on conflict(classroom_id) do update set cells=excluded.cells,version=seating_charts.version+1', [c.id, JSON.stringify(cells)])
    const [project] = await campaignProjects(db, c.campaign_grade)
    if (project) for (const [i, r] of roster.entries()) for (let n = 0; n < [1, 0, 4, 3, 5, 2][i % 6]; n++) await db.tx(q => recordHelp(q, r.user_id, project.id, teacher.id, crypto.randomUUID()))
    if (c.campaign_grade === '6th') continue
    const l = lessonInput.parse({ grade: c.campaign_grade, course: 'Computing Foundations', week: 1, lessonNumber: 1, instructionalDay: 1, title: 'Welcome back, crawlers', body: { objectives: 'Explain what makes a clear set of instructions.', agenda: '1. Bell Work\n2. Paper maze challenge\n3. Exit ticket', bellWork: 'A robot follows your steps exactly. Write three steps that get it from the door to your seat, and name one thing that could go wrong.', expectedAnswer: 'Three ordered, exact steps and one realistic failure.', gradingGuidance: 'Credit clear effort.' } })
    const t = await saveLesson(db, teacher, l), [v] = await db.query('select version from classroom_lessons where classroom_id=$1', [c.id])
    const d = await db.tx(q => saveDisplay(q, teacher, c.id, 'automatic', l, t.id, v?.version ?? 0))
    const s = await db.tx(q => publishWithBell(q, teacher, c.id, d.version, day))
    if (c.campaign_grade !== '8th') continue
    const ids = roster.map(r => r.user_id as string), as = (id: string) => ({ id, role: 'student' }) as SessionUser
    const [real] = await db.query('select opens_at,deadline from bell_sessions where id=$1', [s.sessionId])
    if (new Date(real.opens_at) > new Date()) continue
    if (ids[2]) await db.tx(q => submitBell(q, as(ids[2]), s.sessionId, 'Walk straight, turn left, sit down. It could bump a chair.', 0))
    if (ids[3]) { await db.query("update bell_roster set deadline=now()-interval '1 minute' where session_id=$1 and student_id=$2", [s.sessionId, ids[3]]); await db.tx(q => submitBell(q, as(ids[3]), s.sessionId, 'Go to seat.', 0)); await db.query('update bell_roster set deadline=$3 where session_id=$1 and student_id=$2', [s.sessionId, ids[3], real.deadline]) }
    if (ids[4]) await db.query("update bell_roster set disposition='excused' where session_id=$1 and student_id=$2", [s.sessionId, ids[4]])
  }
  mkdirSync('qa-artifacts', { recursive: true }); writeFileSync('qa-artifacts/acceptance.json', JSON.stringify(out, null, 1))
  console.log('Acceptance fixtures ready', day)
} finally { await db.close() }
