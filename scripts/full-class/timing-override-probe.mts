/** The exact sequence of the independent P1 finding, against a disposable PostgreSQL 17 (TEST_DATABASE_URL) and fictional data.
 *  Exit code 1 when an approved individual time is overwritten.
 *    TEST_DATABASE_URL=postgres://…@localhost:…/postgres node --experimental-strip-types scripts/full-class/timing-override-probe.mts */
import { freshDb } from '../../tests/helpers.ts'
import { openBell } from '../../src/lib/bell-work/server.ts'
import { attendanceAction } from '../../src/lib/bell-work/attendance.ts'
import { setSchoolDay } from '../../src/lib/bell-work/school-day.ts'
import type { SessionUser } from '../../src/lib/auth.ts'

if (!process.env.TEST_DATABASE_URL) throw Error('Set TEST_DATABASE_URL to a disposable local PostgreSQL 17')
const db = await freshDb(), day = '2035-01-08' // a Monday far ahead, so Bell Work has not opened
const [{ v }] = await db.query("select current_setting('server_version') as v"); console.log('PostgreSQL', v)
const [c] = await db.query("select id, teacher_id from classrooms where campaign_grade='8th' and period='1' limit 1"), teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser
await db.query("update seasons set ends_on='2035-12-31' where status='active'")
const body = JSON.stringify({ title: 'Fictional', body: { bellWork: 'Fictional question?' } })
await db.query("insert into classroom_lessons(classroom_id,mode,draft,published_source) values($1,'manual',$2::jsonb,$2::jsonb) on conflict(classroom_id) do update set published_source=excluded.published_source, template_id=null", [c.id, body])
const s = await db.tx(q => openBell(q, teacher, c.id, day))
const [approved, ordinary] = (await db.query('select student_id from bell_roster where session_id=$1 order by student_id limit 2', [s.id])).map(r => r.student_id)
const show = async (step: string) => {
  const t = (x: unknown) => new Date(x as string).toLocaleTimeString('en-US', { timeZone: 'America/Indiana/Indianapolis', hour: 'numeric', minute: '2-digit' })
  const row = async (id: string) => { const [r] = await db.query('select deadline,closes_at,exception_note from bell_roster where session_id=$1 and student_id=$2', [s.id, id]); return `${t(r.deadline)} / ${t(r.closes_at)}${r.exception_note ? ` “${r.exception_note}”` : ''}` }
  const out = { step, class: (await db.query('select deadline,closes_at from bell_sessions where id=$1', [s.id])).map(r => `${t(r.deadline)} / ${t(r.closes_at)}`)[0], approved: await row(approved), ordinary: await row(ordinary) }
  console.log(JSON.stringify(out)); return out
}
await show('1. prepared on the standard schedule')
await db.tx(q => attendanceAction(q, teacher, { sessionId: s.id, ids: [approved], kind: 'timing', note: 'Fictional approved time', deadline: '2035-01-08T10:43:00-05:00', closesAt: '2035-01-08T11:10:00-05:00' }))
const before = await show('2. individual time approved')
await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'delay')); await show('3. two-hour delay')
await db.tx(q => setSchoolDay(q, teacher, [c.id], day, 'normal')); const after = await show('4. standard schedule again')
await db.close()
const kept = after.approved === before.approved, moved = after.ordinary === after.class
console.log(kept && moved ? 'PASS: the approved time is still in force; the ordinary student follows the class' : `FAIL: ${kept ? '' : 'the approved time was overwritten. '}${moved ? '' : 'the ordinary student does not follow the class.'}`)
process.exit(kept && moved ? 0 : 1)
