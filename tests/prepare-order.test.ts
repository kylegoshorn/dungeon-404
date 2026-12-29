// Preparing Bell Work while a schedule change is being saved. Every way to prepare it (Bell Work page, lesson page, quick display,
// pacing page, grade publish, Morning Setup) against every way to change a school day, in both orders. Whichever is second must
// wait for the first and use what it saved. Fictional data. The database clock is a stand-in set to 6:00 on the school day.
// With one connection (PGlite) the same pairs run one after the other; with PostgreSQL the second one really waits.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import { openDb, type Db, type Queryable } from '../src/lib/db.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan, pacingOp, publishEntry } from '../src/lib/curriculum/pacing.ts'
import { gradeDisplay, lockGradeDay, publishGradeLesson } from '../src/lib/curriculum/grade-display.ts'
import { editQuarterCalendar } from '../src/lib/curriculum/quarter-calendar.ts'
import { planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { saveCalendarRecord } from '../src/lib/season/calendar-write.ts'
import { generateWeeks } from '../src/lib/season/calendar.ts'
import { saveDisplay, publishDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { openBell, publishLesson, publishQuickBell, saveSchedule } from '../src/lib/bell-work/server.ts'
import { classSchedule, setSchoolDay, type DayKind } from '../src/lib/bell-work/school-day.ts'
import { defaultSchedule, scheduleInput, type Schedule } from '../src/lib/bell-work/schedule.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const real = Boolean(process.env.TEST_DATABASE_URL), two = { skip: real ? false : 'needs two PostgreSQL connections' }
const DAY = '2027-01-07', WEDNESDAY = '2027-01-06' // DAY is a Thursday: automatic means the standard bell
const TIMES = { // opening (bell − 15), on-time deadline (bell + 3) and closing, for Period 1 and Period 2
  standard: ['09:00 09:18 10:00', '09:50 10:08 10:50'], wednesday: ['09:40 09:58 10:30', '10:20 10:38 11:10'],
  delay: ['10:25 10:43 11:10', '11:00 11:18 11:45'], assembly: ['13:15 13:33 14:00', '13:15 13:33 14:00'], edited: ['09:05 09:23 10:00', '09:05 09:23 10:00'],
}
type Bell = keyof typeof TIMES | null // null: no instruction that day
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r }); return { open, wait } }
const TABLES = ['curriculum_quarters', 'pacing_plans', 'pacing_entries']

async function world() {
  let db: Db = await freshDb()
  await db.query('create schema testclock'); await db.query('create table testclock.shift(ms float8 not null)'); await db.query('insert into testclock.shift values (0)')
  await db.query("create function testclock.clock_timestamp() returns timestamptz language sql volatile as $$ select pg_catalog.clock_timestamp() + (select ms from testclock.shift) * interval '1 ms' $$")
  const url = (db as { url?: string }).url
  if (url) { await db.query(`alter database ${new URL(url).pathname.slice(1)} set search_path = testclock, pg_catalog, public`); await db.close(); db = await openDb({ url }) } else await db.query('set search_path = testclock, pg_catalog, public')
  const [t] = await db.query("select id from app_users where username='demo.teacher'"), teacher = { id: t.id, role: 'teacher' } as SessionUser
  const [c1] = await db.query("select id, name, campaign_grade, period from classrooms where campaign_grade='8th' and period='1'")
  const [c2] = await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values('8th Grade · Period 2','8th','2','8th',$1) returning id, name, campaign_grade, period", [teacher.id])
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const { quarterId } = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  await db.query("update seasons set starts_on='2027-01-04', ends_on='2027-04-30' where status='active'")
  for (const c of [c1.id, c2.id]) await db.tx(q => createPlan(q, teacher, c, quarterId))
  await db.query('create schema snap'); for (const x of TABLES) await db.query(`create table snap.${x} as select * from public.${x}`)
  const [season] = await db.query("select id, name, starts_on::text as start, ends_on::text as end from seasons where status='active'")
  const classes = [c1.id as string, c2.id as string]
  let day = DAY
  /** Back to an unprepared school morning on the default bell times. */
  const reset = async (on = DAY) => {
    day = on; mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: Date.parse(`${on}T06:00:00-05:00`) })
    await db.query("update testclock.shift set ms = extract(epoch from ($1::timestamptz - pg_catalog.clock_timestamp())) * 1000", [`${on}T06:00:00-05:00`])
    for (const x of ['bell_day_closures', 'pacing_entries', 'pacing_plans', 'bell_roster', 'bell_sessions', 'classroom_lessons', 'classroom_schedules', 'season_calendars', 'academic_calendar_exceptions']) await db.query(`delete from ${x}`)
    await db.query('update curriculum_quarters q set starts_on=s.starts_on, ends_on=s.ends_on, days_off=s.days_off from snap.curriculum_quarters s where s.id=q.id')
    for (const x of ['pacing_plans', 'pacing_entries']) await db.query(`insert into ${x} select * from snap.${x}`)
    // One schedule type of its own, as a teacher could have added it.
    for (const c of [c1, c2]) { const s = defaultSchedule('8th', c.period)!; await db.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3)', [c.id, JSON.stringify({ ...s, types: { ...s.types, assembly: { start: '13:30', end: '14:00' } } }), teacher.id]) }
  }
  const schedule = async (c: string) => await classSchedule(db, { id: c, name: '', campaign_grade: '8th', period: null }) as Schedule
  const sessions = async () => (await db.query(`select classroom_id, to_char(opens_at at time zone 'America/Indiana/Indianapolis','HH24:MI') || ' ' || to_char(deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') || ' ' || to_char(closes_at at time zone 'America/Indiana/Indianapolis','HH24:MI') as times,
    (select count(*)::int from bell_roster r where r.session_id=s.id and (r.deadline, r.closes_at) is distinct from (s.deadline, s.closes_at)) as odd from bell_sessions s where instructional_date=$1`, [day]))
    .reduce((m, r) => { assert.equal(r.odd, 0, 'every student row has the class times'); return { ...m, [r.classroom_id]: r.times } }, {} as Record<string, string>)
  const traces = async () => JSON.stringify([await db.query('select classroom_id, published_at from classroom_lessons order by classroom_id'), await db.query('select id from pacing_entries where published_at is not null or bell_session_id is not null')])
  const settings = async () => JSON.stringify([await db.query('select classroom_id, config from classroom_schedules order by classroom_id'), await db.query('select grade, config from season_calendars order by grade'), await db.query('select id, days_off from curriculum_quarters order by id'), await db.query('select day::text, kind from academic_calendar_exceptions where removed_at is null')])
  return { db, teacher, classes, quarterId, season, reset, schedule, sessions, traces, settings, get day() { return day } }
}
type World = Awaited<ReturnType<typeof world>>
type Work = (q: Queryable) => Promise<unknown>

const lesson = (question: string) => lessonInput.parse({ grade: '8th', course: 'Computer Science', week: 1, lessonNumber: 1, instructionalDay: 1, title: 'Fictional lesson', body: { bellWork: question, openingMode: 'written-required' } })
const quick = { title: 'Fictional lesson', objectives: '', successCriteria: '', opening: 'Fictional question?', agenda: '', assessments: '', announcements: '', resources: '', standards: '' }
/** Every way to prepare Bell Work. `ready` does what the teacher did earlier; the returned work is the button. `periods` it prepares. */
const ROUTES: { route: string; periods: 1 | 2; needsPlan?: true; ready: (w: World) => Promise<Work> }[] = [
  { route: 'Bell Work page: Open', periods: 1, ready: async w => {
    const d = await w.db.tx(q => saveDisplay(q, w.teacher, w.classes[0], 'manual', lesson('Q?'), null, 0)); await w.db.tx(q => publishDisplay(q, w.teacher, w.classes[0], d.version))
    return q => openBell(q, w.teacher, w.classes[0], w.day) } },
  { route: 'Lesson page: Publish Display + Bell Work', periods: 1, ready: async w => {
    const d = await w.db.tx(q => saveDisplay(q, w.teacher, w.classes[0], 'manual', lesson('Q?'), null, 0)); return q => publishLesson(q, w.teacher, w.classes[0], d.version, w.day) } },
  { route: 'Customize Display: save and open Bell Work', periods: 2, ready: async w => q => publishQuickBell(q, w.teacher, [...w.classes].sort().reverse().map(classroomId => ({ classroomId, version: 0 })), quick) },
  { route: 'Pacing page: publish the planned lesson', periods: 1, needsPlan: true, ready: async w => {
    const [e] = await w.db.query('select e.id, i.curriculum_key from pacing_entries e join curriculum_items i on i.id=e.item_id join snap.pacing_entries s on s.id=e.id where e.classroom_id=$1 and s.planned_date=$2', [w.classes[0], w.day])
    const l = lesson('Q?'), d = await w.db.tx(q => saveDisplay(q, w.teacher, w.classes[0], 'manual', { ...l, body: { ...l.body, curriculumKey: e.curriculum_key } }, null, 0)); return q => publishEntry(q, w.teacher, w.classes[0], e.id, d.version, w.day) } },
  { route: 'Grade display: publish to students', periods: 2, ready: async w => { const id = await itemFor(w); return q => publishGradeLesson(q, w.teacher, id.id, [...w.classes].sort().reverse(), w.day) } },
  { route: 'Morning Setup: confirm the grade', periods: 2, ready: async w => { const it = await itemFor(w); return q => lockGradeDay(q, w.teacher, { grade: '8th', date: w.day, itemId: it.id, version: it.version, custom: null }) } },
]
const itemFor = async (w: World) => { const [i] = await w.db.query('select i.id, i.version from curriculum_items i join snap.pacing_entries s on s.item_id=i.id where s.classroom_id=$1 and s.planned_date=$2', [w.classes[0], w.day]); return i as { id: string; version: number } }

/** Every way to change a school day. `from` is saved before, `to` is what the day becomes. `prepared` says what the change does with Bell Work that
 *  was prepared first: it moves it, keeps it (other bell times in the schedule editor), puts it away until the day opens again (order of
 *  December 29, 2026: a closure may take back Bell Work that has not opened), or is refused as a whole and must be previewed again. */
type Change = { change: string; on?: string; from?: Bell; to: Bell; prepared: 'moves' | 'keeps' | 'put away' | 'refused'; noPlan?: true; base?: (w: World) => Promise<unknown>; ready: (w: World) => Promise<Work> }
const today = (kind: DayKind) => async (w: World): Promise<Work> => q => setSchoolDay(q, w.teacher, w.classes, w.day, kind)
const first = (ready: (w: World) => Promise<Work>) => async (w: World) => w.db.tx(await ready(w))
const editor = (edit: (s: Schedule, day: string) => unknown) => async (w: World): Promise<Work> => { const was = await Promise.all(w.classes.map(w.schedule)); return async q => { for (const [i, c] of w.classes.entries()) await saveSchedule(q, w.teacher, c, scheduleInput.parse(edit(was[i], w.day)), was[i]) } }
const calendar = (kind: string | null, customType?: string) => async (w: World): Promise<Work> => {
  const input = { changes: [{ day: w.day, kind, customType, label: '' }] } as never, p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, input, false)); return q => planAcademicCalendar(q, w.teacher, input, true, p.token) }
const season = (holidays: (day: string) => string[]) => async (w: World): Promise<Work> => {
  const [was] = await w.db.query("select config from season_calendars where grade='8th'"), { name, start, end } = w.season
  const next = { ...(was?.config ?? { weeks: generateWeeks('2027-01-05', []), paused: false, pausedAt: null, override: null, floorOverrides: {}, bossOverrides: {} }), holidays: holidays(w.day) }
  return q => saveCalendarRecord(q, w.teacher, '8th', next, undefined, { calendar: was?.config ?? null, info: { name, start, end } }) }
const quarter = (off: (day: string) => string[]) => async (w: World): Promise<Work> => {
  const input = { id: w.quarterId, start: QUARTER.start, end: QUARTER.end, daysOff: [...QUARTER.daysOff, ...off(w.day)] }, p = await w.db.tx(q => editQuarterCalendar(q, w.teacher, { ...input, apply: false })); return q => editQuarterCalendar(q, w.teacher, { ...input, apply: true, token: p.token }) }
const CHANGES: Change[] = [
  { change: 'two-hour delay', to: 'delay', prepared: 'moves', ready: today('delay') },
  { change: 'Wednesday late start', to: 'wednesday', prepared: 'moves', ready: today('wednesday') },
  { change: 'back to normal from a delay', from: 'delay', to: 'standard', prepared: 'moves', base: first(today('delay')), ready: today('normal') },
  { change: 'back to automatic from a delay', from: 'delay', to: 'standard', prepared: 'moves', base: first(today('delay')), ready: today('automatic') },
  { change: 'back to automatic on a Wednesday', on: WEDNESDAY, from: 'standard', to: 'wednesday', prepared: 'moves', base: first(today('normal')), ready: today('automatic') },
  { change: 'no school', to: null, prepared: 'put away', ready: today('none') },
  { change: 'reopened as automatic', from: null, to: 'standard', prepared: 'moves', base: first(today('none')), ready: today('automatic') },
  { change: 'reopened with a delay', from: null, to: 'delay', prepared: 'moves', base: first(today('none')), ready: today('delay') },
  { change: 'missed school day', to: null, prepared: 'put away', ready: async w => {
    const plans = await w.db.query('select classroom_id, version from pacing_plans'), was = await Promise.all(w.classes.map(async id => ({ id, config: await w.schedule(id) })))
    return async q => { for (const id of [...w.classes].sort()) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [id]); for (const id of [...w.classes].sort()) await pacingOp(q, w.teacher, id, { op: 'closure', date: w.day }, { apply: true, version: plans.find(p => p.classroom_id === id)!.version }); await setSchoolDay(q, w.teacher, w.classes, w.day, 'none', was) } } },
  { change: 'schedule editor: other bell times', to: 'edited', prepared: 'keeps', ready: editor(s => ({ ...s, types: { ...s.types, standard: { start: '09:20', end: '10:00' } } })) },
  { change: 'schedule editor: a holiday', to: null, prepared: 'put away', ready: editor((s, day) => ({ ...s, holidays: [day] })) },
  { change: 'schedule editor: holiday removed', from: null, to: 'standard', prepared: 'keeps', base: first(editor((s, day) => ({ ...s, holidays: [day] }))), ready: editor(s => ({ ...s, holidays: [] })) },
  { change: 'calendar: two-hour delay', to: 'delay', prepared: 'moves', ready: calendar('two-hour-delay') },
  { change: 'calendar: own bell schedule', to: 'assembly', prepared: 'moves', ready: calendar('custom', 'assembly') },
  { change: 'calendar: snow day', to: null, prepared: 'refused', ready: calendar('weather-closure') },
  { change: 'calendar: snow day, classes without a pacing plan', noPlan: true, to: null, prepared: 'refused', ready: calendar('weather-closure') },
  { change: 'calendar: snow day removed', from: null, to: 'standard', prepared: 'moves', base: first(calendar('weather-closure')), ready: calendar(null) },
  { change: 'calendar: snow day becomes a delay', from: null, to: 'delay', prepared: 'moves', base: first(calendar('weather-closure')), ready: calendar('two-hour-delay') },
  { change: 'season calendar: a holiday', to: null, prepared: 'refused', base: first(season(() => [])), ready: season(day => [day]) },
  { change: 'season calendar: holiday removed', from: null, to: 'standard', prepared: 'moves', base: first(season(day => [day])), ready: season(() => []) },
  { change: 'quarter calendar: a day off', to: null, prepared: 'refused', ready: quarter(day => [day]) },
  { change: 'quarter calendar: day off removed', from: null, to: 'standard', prepared: 'moves', base: first(quarter(day => [day])), ready: quarter(() => []) },
]
const CLOSED = /[Nn]o instruction scheduled|This entry is planned for/
const settled = (p: Promise<unknown>) => { const s = { done: false }; p.then(() => { s.done = true }, () => { s.done = true }); return s }
const pause = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Runs `a` in one transaction and keeps it unsaved while `b` starts. `b` must wait until `a` is saved (or undone). */
async function inOrder(w: World, a: Work, b: Work, undo = false) {
  if (!real) { if (!undo) await w.db.tx(a); return Promise.allSettled([w.db.tx(b)]).then(r => r[0]) }
  const did = gate(), go = gate(), firstOne = w.db.tx(async q => { await a(q); did.open(); await go.wait; if (undo) throw Error('undone') }); const failed = firstOne.catch(e => { did.open(); return e as Error })
  await did.wait; const second = w.db.tx(b), s = settled(second)
  try {
    for (let i = 0; !s.done; i++) { const [r] = await w.db.query("select count(*)::int as n from pg_stat_activity where datname=current_database() and wait_event_type='Lock'"); if (r.n) break; assert.ok(i < 400, 'never waited'); await pause(5) }
    await pause(10); assert.equal(s.done, false, 'the second one must wait for the first, not decide on what it replaces')
  } finally { go.open(); await failed; await Promise.allSettled([second]) }
  if (!undo) await firstOne
  return Promise.allSettled([second]).then(r => r[0])
}
const start = async (w: World, c: Change) => { await w.reset(c.on); if (c.noPlan) for (const x of ['pacing_entries', 'pacing_plans']) await w.db.query(`delete from ${x}`); await c.base?.(w) }
const expect = (w: World, periods: 1 | 2, bell: Bell) => bell ? Object.fromEntries(w.classes.slice(0, periods).map((c, i) => [c, TIMES[bell][i]])) : {}
const why = (r: PromiseSettledResult<unknown>) => r.status === 'rejected' ? String(r.reason?.message ?? r.reason) : 'saved'

for (const r of ROUTES) {
  const pairs = CHANGES.filter(c => !(c.noPlan && r.needsPlan))
  test(`${r.route}: a schedule change is being saved first`, async t => {
    const w = await world()
    try {
      for (const c of pairs) await t.test(c.change, async () => {
        await start(w, c); const prepare = await r.ready(w), change = await c.ready(w), before = await w.traces()
        const result = await inOrder(w, change, prepare)
        if (c.to) { assert.equal(why(result), 'saved'); assert.deepEqual(await w.sessions(), expect(w, r.periods, c.to)) }
        else { assert.match(why(result), CLOSED); assert.deepEqual(await w.sessions(), {}); assert.equal(await w.traces(), before, 'a refused preparation publishes nothing') }
      })
    } finally { mock.timers.reset(); await w.db.close() }
  })
  test(`${r.route}: Bell Work is being prepared first`, async t => {
    const w = await world()
    try {
      for (const c of pairs) await t.test(c.change, async () => {
        const was: Bell = c.from === undefined ? 'standard' : c.from
        await start(w, c); const prepare = await r.ready(w), change = await c.ready(w), settings = await w.settings()
        if (!was) { // still closed: refused at once, and it works after the day was reopened
          const before = await w.traces(); await assert.rejects(w.db.tx(prepare), CLOSED); assert.deepEqual(await w.sessions(), {}); assert.equal(await w.traces(), before)
          await w.db.tx(change); assert.deepEqual(await w.sessions(), {}); await w.db.tx(prepare); assert.deepEqual(await w.sessions(), expect(w, r.periods, c.to)); return
        }
        const result = await inOrder(w, prepare, change)
        if (c.prepared === 'refused') { assert.match(why(result), /Bell Work|published or completed|changed/); assert.equal(await w.settings(), settings, 'the calendar and schedules are as before'); assert.deepEqual(await w.sessions(), expect(w, r.periods, was))
          if (/^calendar: snow day/.test(c.change)) { await w.db.tx(await c.ready(w)); assert.deepEqual(await w.sessions(), {}, 'previewed again, the closure takes it back') } }
        else if (c.prepared === 'put away') { // nothing is left on the closed day, and opening it again returns exactly what was prepared
          assert.equal(why(result), 'saved'); assert.notEqual(await w.settings(), settings); assert.deepEqual(await w.sessions(), {})
          await w.db.tx(await (/editor/.test(c.change) ? editor(s => ({ ...s, holidays: [] })) : today('automatic'))(w))
          // A missed day also moved the lesson plan: the class stays Off until it is opened where the plan moves back, the Academic Calendar.
          if (/missed/.test(c.change)) { assert.deepEqual(await w.sessions(), {}); await w.db.tx(await calendar(null)(w)) }
          assert.deepEqual(await w.sessions(), expect(w, r.periods, was))
        }
        else { assert.equal(why(result), 'saved'); assert.notEqual(await w.settings(), settings); assert.deepEqual(await w.sessions(), expect(w, r.periods, c.prepared === 'moves' ? c.to : was)) }
      })
    } finally { mock.timers.reset(); await w.db.close() }
  })
}

test('a schedule change that is undone leaves no trace in the Bell Work prepared meanwhile', two, async t => {
  const w = await world()
  try {
    for (const r of ROUTES) for (const kind of ['delay', 'none'] as const) await t.test(`${r.route}: ${kind}`, async () => {
      await w.reset(); const prepare = await r.ready(w)
      assert.equal(why(await inOrder(w, await today(kind)(w), prepare, true)), 'saved'); assert.deepEqual(await w.sessions(), expect(w, r.periods, 'standard'))
    })
  } finally { mock.timers.reset(); await w.db.close() }
})

test('while it waits for a class, preparing holds nothing another save needs: no deadlock', two, async t => {
  const w = await world(), lock = (q: Queryable, kind: string, c: string) => q.query("select pg_advisory_xact_lock(hashtextextended($1||$2,0))", [kind, c])
  try {
    for (const r of ROUTES) await t.test(r.route, async () => {
      await w.reset(); const prepare = await r.ready(w), sorted = [...w.classes].sort(), first = r.periods === 1 ? w.classes[0] : sorted[0]
      const has = gate(), go = gate(), other = w.db.tx(async q => { await lock(q, 'pacing:', first); has.open(); await go.wait; for (const kind of ['pacing:', 'lesson-display:', 'bell-roster:']) for (const c of sorted) await lock(q, kind, c) })
      other.catch(() => {}); await has.wait; const work = w.db.tx(prepare), s = settled(work)
      for (let i = 0; !s.done && i < 400; i++) { const [x] = await w.db.query("select count(*)::int as n from pg_stat_activity where datname=current_database() and wait_event_type='Lock'"); if (x.n) break; await pause(5) }
      go.open(); const both = await Promise.allSettled([other, work]); assert.deepEqual(both.map(why), ['saved', 'saved']); assert.deepEqual(await w.sessions(), expect(w, r.periods, 'standard'))
    })
  } finally { mock.timers.reset(); await w.db.close() }
})

test('everything at once: no deadlock, one session per period, and always the saved times', two, async () => {
  const w = await world()
  try {
    for (let round = 0; round < 12; round++) {
      await w.reset(); const work = [...await Promise.all(ROUTES.filter(r => !/^(Bell Work|Pacing|Lesson)/.test(r.route)).map(r => r.ready(w))), await today('delay')(w), await today('wednesday')(w), await calendar('two-hour-delay')(w), await season(() => [])(w)]
      const order = work.map((x, i) => ({ x, k: (i * 7 + round * 5) % work.length })).sort((a, b) => a.k - b.k).map(o => o.x)
      const results = await Promise.allSettled(order.map((x, i) => pause(i * (round % 4)).then(() => w.db.tx(x))))
      for (const r of results) assert.doesNotMatch(why(r), /deadlock/i)
      const day = w.day, got = await w.sessions(); assert.equal(Object.keys(got).length, 2)
      for (const [i, c] of w.classes.entries()) { const type = (await w.schedule(c)).overrides[day] as 'delay' | 'wednesday'; assert.equal(got[c], TIMES[type][i], `round ${round}: prepared times are the saved schedule`) }
    }
  } finally { mock.timers.reset(); await w.db.close() }
})
