// Every way a schedule change can alter prepared Bell Work: opening, on-time deadline and closing time, alone and combined, moved
// earlier or later, saved before the opening or while the save waits across it. Both writers: setSchoolDay (Today's schedule, School
// day) and the calendar, there together with a semester edit. Fictional data.
// The database clock is a stand-in, set by each scenario, so "the opening passes while the save waits" is exact and not a race.
// A normal save always moves opening and deadline together (15 minutes before the bell, 3 after). The other combinations need a
// session prepared with other times; they are written directly here, so no combination depends on that rule.
import test from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { openDb, type Db, type Queryable } from '../src/lib/db.ts'
import { setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { scheduleInput, sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

type Part = 'opening' | 'deadline' | 'closing'
type Times = Record<Part, string>
const NEW: Times = { opening: '10:25', deadline: '10:43', closing: '11:10' } // what the new schedule gives: bell 10:40 to 11:10
const OLD: Record<'later' | 'earlier', Times> = { later: { opening: '10:20', deadline: '10:38', closing: '11:00' }, earlier: { opening: '10:30', deadline: '10:48', closing: '11:20' } }
const SETS: Part[][] = [[], ['opening'], ['deadline'], ['closing'], ['opening', 'deadline'], ['opening', 'closing'], ['deadline', 'closing'], ['opening', 'deadline', 'closing']]
const MATRIX = SETS.flatMap(parts => (parts.length ? ['later', 'earlier'] as const : ['later'] as const).map(to => ({ parts, name: parts.length ? `${parts.join(' + ')} ${to}` : 'nothing changes', old: { ...NEW, ...Object.fromEntries(parts.map(p => [p, OLD[to][p]])) } as Times })))
const OWN = { deadline: '10:50', closing: '11:25' } // one student's individually approved times
const two = { skip: process.env.TEST_DATABASE_URL ? false : 'needs two PostgreSQL connections' }
const at = (day: string, t: string) => `${day}T${t}:00-05:00`, iso = (x: unknown) => new Date(x as string).toISOString()
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r }); return { open, wait } }

async function world() {
  let db: Db = await freshDb()
  await db.query('create schema testclock'); await db.query("create table testclock.shift(ms float8 not null)"); await db.query('insert into testclock.shift values (0)')
  await db.query("create function testclock.clock_timestamp() returns timestamptz language sql volatile as $$ select pg_catalog.clock_timestamp() + (select ms from testclock.shift) * interval '1 ms' $$")
  const url = (db as { url?: string }).url
  if (url) { await db.query(`alter database ${new URL(url).pathname.slice(1)} set search_path = testclock, pg_catalog, public`); await db.close(); db = await openDb({ url }) } else await db.query('set search_path = testclock, pg_catalog, public')
  const [season] = await db.query("select id from seasons where status='active'")
  const [c1] = await db.query("select id, name, teacher_id from classrooms where campaign_grade='8th' and period='1'"), teacher = { id: c1.teacher_id, role: 'teacher' } as SessionUser
  const [c2] = await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values('8th Grade · Period 2','8th','2','8th',$1) returning id, name", [teacher.id])
  const ids = (await db.query('select user_id from students order by user_id limit 4')).map(r => r.user_id as string), [answers, classmate, approved, held] = ids
  await db.query('update students set classroom_id=$1 where user_id=any($2::uuid[])', [c1.id, ids])
  /** Sets the database clock to `day` at `t`, plus seconds. It keeps running from there. */
  const clock = (day: string, t: string, plus = 0) => db.query("update testclock.shift set ms = extract(epoch from ($1::timestamptz + $2::float8 * interval '1 second' - pg_catalog.clock_timestamp())) * 1000", [at(day, t), plus])
  let n = 0
  /** One scenario: its own school day, prepared with the `old` times, one student with an approved time, a schedule whose new times are NEW. */
  const prepare = async (old: Times) => {
    const day = new Date(Date.UTC(2035, 0, 8 + 7 * Math.floor(n / 5) + n++ % 5)).toISOString().slice(0, 10)
    await clock(day, '08:00')
    const types = { standard: { start: '09:15', end: '10:00' }, wednesday: { start: '09:15', end: '10:00' }, delay: { start: '10:40', end: '11:10' }, special: { start: '10:40', end: '11:10' } }
    const config = scheduleInput.parse({ types, defaultType: 'standard', wednesdayType: 'wednesday' })
    for (const c of [c1, c2]) await db.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3) on conflict(classroom_id) do update set config=excluded.config', [c.id, JSON.stringify(config), teacher.id])
    const w = sessionWindow({ ...config, overrides: { [day]: 'delay' } }, day); assert.deepEqual([w.opensAt, w.deadline, w.closesAt].map(iso), [NEW.opening, NEW.deadline, NEW.closing].map(t => iso(at(day, t))))
    const [s] = await db.query('insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,$4::jsonb,$5,$6,$7,$8) returning id', [c1.id, season.id, day, '{"title":"Fictional","week":1,"body":{"bellWork":"Fictional?"}}', at(day, old.opening), at(day, old.deadline), at(day, old.closing), teacher.id]), id = s.id as string
    await db.query('insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,unnest($4::uuid[]),$5,$2,$3', [id, at(day, old.deadline), at(day, old.closing), ids, c1.id])
    await db.tx(q => attendanceAction(q, teacher, { sessionId: id, ids: [approved], kind: 'timing', note: 'Fictional', deadline: at(day, OWN.deadline), closesAt: at(day, OWN.closing) }))
    const [semester] = await db.query("insert into academic_semesters(owner_id,name,starts_on,ends_on) values($1,'Before','2035-01-01','2035-05-31') returning id", [teacher.id])
    /** Everything a refused or ineffective change must leave alone. */
    const state = async () => JSON.stringify([await db.query('select opens_at::text, deadline::text, closes_at::text from bell_sessions where id=$1', [id]), await db.query('select student_id, deadline::text, closes_at::text, disposition, exception_note from bell_roster where session_id=$1 order by student_id', [id]), await db.query("select count(*)::int from audit_log where entity_id=$1 and action='bell.reschedule'", [id])])
    const settings = async () => JSON.stringify([await db.query('select classroom_id, config from classroom_schedules order by classroom_id'), await db.query('select name from academic_semesters where id=$1', [semester.id]), await db.query('select kind from academic_calendar_exceptions where day=$1 and removed_at is null', [day])])
    const rows = async () => Object.fromEntries((await db.query('select student_id, deadline, closes_at from bell_roster where session_id=$1', [id])).map(r => [r.student_id, [iso(r.deadline), iso(r.closes_at)]]))
    const session = async () => { const [x] = await db.query('select opens_at, deadline, closes_at from bell_sessions where id=$1', [id]); return [iso(x.opens_at), iso(x.deadline), iso(x.closes_at)] }
    return { day, id, old, semester: semester.id as string, state, settings, rows, session, clock: (t: string, plus = 0) => clock(day, t, plus) }
  }
  const submitIn = (q: Queryable, s: string, student: string, text = 'Fictional answer', revision = 0) => submitBell(q, { id: student, role: 'student' } as SessionUser, s, text, revision)
  const submit = (s: string, student: string, text?: string, revision?: number) => db.tx(q => submitIn(q, s, student, text, revision))
  /** Holds a row in another transaction until the returned function is called. */
  const hold = async (sql: string, params: unknown[], then: (q: Queryable) => Promise<unknown> = async () => {}) => { const has = gate(), go = gate(); const done = db.tx(async q => { await q.query(sql, params); has.open(); await go.wait; return then(q) }); done.catch(() => {}); await has.wait; return () => { go.open(); return done } }
  /** Resolves once the save is really waiting for a lock. */
  const blocked = async () => { for (let i = 0; i < 400; i++) { const [r] = await db.query("select count(*)::int as n from pg_stat_activity where datname=current_database() and wait_event_type='Lock'"); if (r.n) return; await new Promise(x => setTimeout(x, 10)) } assert.fail('the save never had to wait') }
  /** The student who answered: one stored answer, one award, the original time and punctuality, and a revision that works. */
  const answeredOnce = async (s: string, student: string) => {
    const read = () => db.query('select b.original_response, b.revision, b.status, b.submitted_at::text, b.deadline::text, (b.deadline = r.deadline) as same from bell_responses b join bell_roster r using (session_id, student_id) where b.session_id=$1 and b.student_id=$2', [s, student])
    const awards = async () => (await db.query("select count(*)::int as n from xp_events e join bell_sessions b on b.id=$1 where e.student_id=$2 and e.category='bell-work'", [s, student]))[0].n
    const [r, ...more] = await read(), xp = await awards(); assert.equal(more.length, 0); assert.deepEqual([r.revision, r.status, r.same], [1, 'on time', true])
    await submit(s, student, 'Fictional revision', 1)
    assert.deepEqual((await read())[0], { ...r, revision: 2 }); assert.equal(await awards(), xp, 'a revision never adds XP')
  }
  return { db, teacher, c1, c2, answers, classmate, approved, held, prepare, submit, submitIn, hold, blocked, answeredOnce }
}
type World = Awaited<ReturnType<typeof world>>
type Day = Awaited<ReturnType<World['prepare']>>

/** `start` readies the save (the calendar needs its preview first); `last` is a row the save needs only after the class was moved. */
const PATHS: { path: string; start: (w: World, d: Day) => Promise<() => Promise<unknown>>; last: (w: World, d: Day) => [string, unknown[]] }[] = [
  { path: 'Today’s schedule and School day', start: async (w, d) => () => w.db.tx(q => setSchoolDay(q, w.teacher, [w.c1.id, w.c2.id], d.day, 'delay')), last: w => ['select 1 from classroom_schedules where classroom_id=$1 for update', [w.c2.id]] },
  { path: 'the calendar with a semester edit', start: async (w, d) => {
    const input = { changes: [{ day: d.day, kind: 'custom', customType: 'special', label: '' }], semesters: [{ id: d.semester, name: 'After', start: '2035-01-01', end: '2035-05-30' }] } as never
    const p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, input, false)); return () => w.db.tx(q => planAcademicCalendar(q, w.teacher, input, true, p.token))
  }, last: (_w, d) => ['select 1 from academic_semesters where id=$1 for update', [d.semester]] },
]
const each = (name: string, opts: { skip: string | boolean }, run: (w: World, d: Day, path: typeof PATHS[number], parts: Part[]) => Promise<void>) => {
  for (const p of PATHS) test(`${p.path}: ${name}`, opts, async t => {
    const w = await world()
    try { for (const m of MATRIX) await t.test(m.name, async () => run(w, await w.prepare(m.old), p, m.parts)) } finally { await w.db.close() }
  })
}

each('saved well before the opening, every change takes effect', { skip: false }, async (w, d, path, parts) => {
  const before = await d.state(); await (await path.start(w, d))()
  if (!parts.length) assert.equal(await d.state(), before, 'the same times: nothing is written')
  assert.deepEqual(await d.session(), [NEW.opening, NEW.deadline, NEW.closing].map(t => iso(at(d.day, t))))
  const rows = await d.rows(); for (const s of [w.answers, w.classmate, w.held]) assert.deepEqual(rows[s], [NEW.deadline, NEW.closing].map(t => iso(at(d.day, t))))
  assert.deepEqual(rows[w.approved], [OWN.deadline, OWN.closing].map(t => iso(at(d.day, t))), 'the approved times stay')
  await d.clock(NEW.opening, -1); await assert.rejects(w.submit(d.id, w.answers), /window is closed/)
  await d.clock(NEW.opening, 5); assert.equal((await w.submit(d.id, w.answers)).status, 'on time'); await w.answeredOnce(d.id, w.answers)
  await d.clock(OWN.deadline, -30); assert.equal((await w.submit(d.id, w.approved)).status, 'on time'); assert.equal((await w.submit(d.id, w.classmate)).status, 'late')
})

each('Bell Work that is already open and answered keeps everything', { skip: false }, async (w, d, path) => {
  const change = await path.start(w, d); await d.clock(d.old.opening, 5); await w.submit(d.id, w.answers); const before = await d.state()
  await change(); assert.equal(await d.state(), before); await w.answeredOnce(d.id, w.answers); assert.equal((await w.submit(d.id, w.classmate)).status, 'on time')
})

each('one second after the opening, without any answer, everything stays', { skip: false }, async (w, d, path) => {
  const change = await path.start(w, d); await d.clock(d.old.opening, 1); const before = await d.state()
  await change(); assert.equal(await d.state(), before); assert.equal((await w.submit(d.id, w.classmate)).status, 'on time')
})

each('an existing answer protects the times even while the clock says not open', { skip: false }, async (w, d, path) => {
  const change = await path.start(w, d); await d.clock(d.old.opening, 5); await w.submit(d.id, w.answers); await d.clock('08:00'); const before = await d.state()
  await change(); assert.equal(await d.state(), before); await d.clock(d.old.opening, 10); await w.answeredOnce(d.id, w.answers)
})

each('the opening passes while the save waits for a submission: nothing moves', two, async (w, d, path) => {
  const change = await path.start(w, d); await d.clock(d.old.opening, -60); const before = await d.state()
  const answer = await w.hold('select id from bell_sessions where id=$1 for share', [d.id], q => w.submitIn(q, d.id, w.answers))
  const saving = change(); saving.catch(() => {}); await w.blocked(); await d.clock(d.old.opening, 2)
  await answer(); await saving; assert.equal(await d.state(), before); await w.answeredOnce(d.id, w.answers)
  await d.clock(OWN.deadline, -30); assert.equal((await w.submit(d.id, w.approved)).status, 'on time')
})

each('the opening passes while the save waits for a student row: nothing moves', two, async (w, d, path) => {
  const change = await path.start(w, d); await d.clock(d.old.opening, -60); const before = await d.state()
  const release = await w.hold('select 1 from bell_roster where session_id=$1 and student_id=$2 for update', [d.id, w.held])
  const saving = change(); saving.catch(() => {}); await w.blocked(); await d.clock(d.old.opening, 2)
  const classmate = w.submit(d.id, w.classmate); classmate.catch(() => {}); await release(); await saving
  assert.equal((await classmate).status, 'on time'); assert.equal(await d.state(), before); await w.answeredOnce(d.id, w.classmate)
})

each('the opening passes after the class was moved but before the save ends: all of it is undone', two, async (w, d, path, parts) => {
  const change = await path.start(w, d); await d.clock(d.old.opening, -60); const before = await d.state(), settings = await d.settings()
  const release = await w.hold(...path.last(w, d))
  const saving = change(); saving.catch(() => {}); await w.blocked(); await d.clock(d.old.opening, 2)
  const classmate = w.submit(d.id, w.classmate); classmate.catch(() => {}); await release()
  if (parts.length) { await assert.rejects(saving, /Bell Work opened while saving\. Nothing changed/); assert.equal(await d.settings(), settings, 'schedules, exception and semester are as before') } else { await saving; assert.notEqual(await d.settings(), settings) }
  assert.equal(await d.state(), before); assert.equal((await classmate).status, 'on time'); await w.answeredOnce(d.id, w.classmate)
  if (parts.length) { await (await path.start(w, d))(); assert.equal(await d.state(), before, 'saving again works; open Bell Work stays'); assert.notEqual(await d.settings(), settings) }
})

each('the save waits, but ends before the opening: the change takes effect', two, async (w, d, path) => {
  const change = await path.start(w, d); await d.clock(d.old.opening, -600)
  const release = await w.hold('select 1 from bell_roster where session_id=$1 and student_id=$2 for update', [d.id, w.held])
  const saving = change(); saving.catch(() => {}); await w.blocked(); await d.clock(d.old.opening, -300); await release(); await saving
  assert.deepEqual(await d.session(), [NEW.opening, NEW.deadline, NEW.closing].map(t => iso(at(d.day, t)))); assert.deepEqual((await d.rows())[w.approved], [OWN.deadline, OWN.closing].map(t => iso(at(d.day, t))))
})

test('a semester-only save that waits across the opening does not touch Bell Work', two, async () => {
  const w = await world()
  try {
    const d = await w.prepare(OLD.later), input = { semesters: [{ id: d.semester, name: 'After', start: '2035-01-01', end: '2035-05-30' }] } as never
    const p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, input, false)); await d.clock(d.old.opening, -60); const before = await d.state()
    const release = await w.hold('select 1 from academic_semesters where id=$1 for update', [d.semester]), saving = w.db.tx(q => planAcademicCalendar(q, w.teacher, input, true, p.token)); saving.catch(() => {})
    await w.blocked(); await d.clock(d.old.opening, 2); assert.equal((await w.submit(d.id, w.answers)).status, 'on time'); await release(); await saving
    assert.equal(await d.state(), before); assert.match(await d.settings(), /After/); await w.answeredOnce(d.id, w.answers)
  } finally { await w.db.close() }
})
